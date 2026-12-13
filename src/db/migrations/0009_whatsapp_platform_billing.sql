-- 0009_whatsapp_platform_billing.sql
-- Platform-Funded WhatsApp Billing, Tenant Usage Wallets, Versioned Rate Cards & Reconciliation

-- 1. Platform Provider Accounts (Meta Cloud Credit Line & Approved BSP)
CREATE TABLE IF NOT EXISTS whatsapp_provider_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_type TEXT NOT NULL CHECK (provider_type IN ('META_CLOUD', 'APPROVED_BSP')),
  provider_name TEXT NOT NULL,
  account_reference TEXT,
  business_manager_id TEXT,
  credit_line_id TEXT,
  api_base_url TEXT,
  credentials_enc TEXT,
  webhook_secret_enc TEXT,
  billing_currency TEXT NOT NULL DEFAULT 'INR',
  monthly_budget_micros BIGINT NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'UNCONFIGURED' CHECK (status IN ('UNCONFIGURED', 'ACTIVE', 'PAUSED')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_health_check_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Platform Singleton Controls (Kill Switch & Budget Thresholds)
CREATE TABLE IF NOT EXISTS whatsapp_platform_controls (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  global_paused BOOLEAN NOT NULL DEFAULT FALSE,
  pause_reason TEXT,
  monthly_platform_budget_micros BIGINT NOT NULL DEFAULT 5000000000, -- configurable budget cap
  budget_currency TEXT NOT NULL DEFAULT 'INR',
  alert_thresholds_pct INTEGER[] NOT NULL DEFAULT ARRAY[50, 80, 90, 100],
  updated_by UUID REFERENCES platform_admins(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO whatsapp_platform_controls (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 3. Extend existing whatsapp_accounts (tenant_whatsapp_accounts equivalent, 1:1 backward compatible)
ALTER TABLE whatsapp_accounts
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS provider_type TEXT NOT NULL DEFAULT 'META_CLOUD',
  ADD COLUMN IF NOT EXISTS provider_account_id UUID REFERENCES whatsapp_provider_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS onboarding_status TEXT NOT NULL DEFAULT 'CONNECTED',
  ADD COLUMN IF NOT EXISTS onboarding_state_token TEXT,
  ADD COLUMN IF NOT EXISTS verified_name TEXT,
  ADD COLUMN IF NOT EXISTS quality_rating TEXT,
  ADD COLUMN IF NOT EXISTS platform_billing_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS connected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;

ALTER TABLE whatsapp_templates
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'UTILITY',
  ADD COLUMN IF NOT EXISTS provider_template_id TEXT,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

ALTER TABLE whatsapp_messages
  ADD COLUMN IF NOT EXISTS message_category TEXT NOT NULL DEFAULT 'UTILITY',
  ADD COLUMN IF NOT EXISTS provider_type TEXT NOT NULL DEFAULT 'META_CLOUD',
  ADD COLUMN IF NOT EXISTS whatsapp_account_id UUID REFERENCES whatsapp_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recipient_country TEXT NOT NULL DEFAULT 'IN',
  ADD COLUMN IF NOT EXISTS credits_charged INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS wallet_ledger_id UUID,
  ADD COLUMN IF NOT EXISTS rate_card_id UUID,
  ADD COLUMN IF NOT EXISTS estimated_cost_micros BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS billing_status TEXT NOT NULL DEFAULT 'UNBILLED',
  ADD COLUMN IF NOT EXISTS provider_billable BOOLEAN,
  ADD COLUMN IF NOT EXISTS pricing_category TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE INDEX IF NOT EXISTS idx_wa_messages_org_created ON whatsapp_messages (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_messages_meta_id ON whatsapp_messages (meta_message_id);

-- 4. Configurable Plan Entitlements (Admin Editable)
CREATE TABLE IF NOT EXISTS whatsapp_plan_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code TEXT NOT NULL UNIQUE CHECK (plan_code IN ('FREE', 'STARTER', 'PROFESSIONAL', 'BUSINESS', 'ENTERPRISE')),
  monthly_credits INTEGER NOT NULL DEFAULT 0 CHECK (monthly_credits >= 0),
  trial_credits INTEGER NOT NULL DEFAULT 0 CHECK (trial_credits >= 0),
  daily_message_limit INTEGER CHECK (daily_message_limit IS NULL OR daily_message_limit >= 0),
  monthly_message_limit INTEGER CHECK (monthly_message_limit IS NULL OR monthly_message_limit >= 0),
  marketing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  max_marketing_messages INTEGER CHECK (max_marketing_messages IS NULL OR max_marketing_messages >= 0),
  max_connected_numbers INTEGER NOT NULL DEFAULT 1 CHECK (max_connected_numbers >= 0),
  max_branches_using_wa INTEGER NOT NULL DEFAULT 1 CHECK (max_branches_using_wa >= 0),
  overage_policy TEXT NOT NULL DEFAULT 'BLOCK' CHECK (overage_policy IN ('BLOCK', 'ALLOW_ADMIN_EXTENSION')),
  reset_policy TEXT NOT NULL DEFAULT 'MONTHLY_RESET' CHECK (reset_policy IN ('MONTHLY_RESET', 'CARRY_FORWARD_NONE')),
  credit_weights_json JSONB NOT NULL DEFAULT '{"UTILITY":1,"AUTHENTICATION":1,"SERVICE":1,"MARKETING":8}'::jsonb,
  updated_by UUID REFERENCES platform_admins(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed initial plan entitlements (Free=0, Starter=300, Pro=1000, Business=3000, Enterprise=customizable)
INSERT INTO whatsapp_plan_entitlements (
  plan_code, monthly_credits, trial_credits, daily_message_limit, monthly_message_limit,
  marketing_enabled, max_marketing_messages, max_connected_numbers, max_branches_using_wa, overage_policy
)
VALUES
  ('FREE', 0, 0, 0, 0, FALSE, 0, 0, 0, 'BLOCK'),
  ('STARTER', 300, 0, 100, 300, FALSE, 0, 1, 1, 'BLOCK'),
  ('PROFESSIONAL', 1000, 250, 250, 1000, TRUE, 100, 2, 2, 'ALLOW_ADMIN_EXTENSION'),
  ('BUSINESS', 3000, 250, 600, 3000, TRUE, 300, 5, 5, 'ALLOW_ADMIN_EXTENSION'),
  ('ENTERPRISE', 10000, 500, NULL, NULL, TRUE, NULL, 25, 50, 'ALLOW_ADMIN_EXTENSION')
ON CONFLICT (plan_code) DO NOTHING;

-- 5. Versioned Rate Cards (Never Hardcoded in App Logic)
CREATE TABLE IF NOT EXISTS whatsapp_rate_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_type TEXT NOT NULL CHECK (provider_type IN ('META_CLOUD', 'APPROVED_BSP')),
  recipient_country TEXT NOT NULL DEFAULT 'IN',
  currency TEXT NOT NULL DEFAULT 'INR',
  message_category TEXT NOT NULL CHECK (message_category IN ('UTILITY', 'AUTHENTICATION', 'SERVICE', 'MARKETING')),
  rate_micros BIGINT NOT NULL CHECK (rate_micros >= 0), -- 1,000,000 micros = 1.00 currency unit
  provider_markup_bps INTEGER NOT NULL DEFAULT 0 CHECK (provider_markup_bps >= 0),
  tax_treatment TEXT NOT NULL DEFAULT 'EXCLUSIVE_PER_INVOICE',
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_to TIMESTAMPTZ,
  source_reference TEXT NOT NULL,
  last_verified_at TIMESTAMPTZ,
  created_by UUID REFERENCES platform_admins(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_rate_lookup
  ON whatsapp_rate_cards (provider_type, recipient_country, message_category, effective_from DESC);

-- Seed initial configurable baseline rates (admin updates without deployment when Meta/BSP tariff changes)
INSERT INTO whatsapp_rate_cards (
  provider_type, recipient_country, currency, message_category, rate_micros,
  provider_markup_bps, tax_treatment, source_reference
)
SELECT v.provider_type, v.recipient_country, v.currency, v.message_category, v.rate_micros,
       0, 'EXCLUSIVE_PER_INVOICE', 'Initial baseline schedule — verify against Meta/BSP tariff'
FROM (VALUES
  ('META_CLOUD', 'IN', 'INR', 'UTILITY', 115000::BIGINT),
  ('META_CLOUD', 'IN', 'INR', 'AUTHENTICATION', 115000::BIGINT),
  ('META_CLOUD', 'IN', 'INR', 'SERVICE', 0::BIGINT),
  ('META_CLOUD', 'IN', 'INR', 'MARKETING', 784600::BIGINT),
  ('APPROVED_BSP', 'IN', 'INR', 'UTILITY', 135000::BIGINT),
  ('APPROVED_BSP', 'IN', 'INR', 'AUTHENTICATION', 135000::BIGINT),
  ('APPROVED_BSP', 'IN', 'INR', 'SERVICE', 0::BIGINT),
  ('APPROVED_BSP', 'IN', 'INR', 'MARKETING', 820000::BIGINT)
) AS v(provider_type, recipient_country, currency, message_category, rate_micros)
WHERE NOT EXISTS (SELECT 1 FROM whatsapp_rate_cards);

-- 6. Tenant Non-Cash Usage Wallets
CREATE TABLE IF NOT EXISTS tenant_whatsapp_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL, -- YYYY-MM (IST)
  monthly_allowance_credits INTEGER NOT NULL DEFAULT 0 CHECK (monthly_allowance_credits >= 0),
  bonus_credits INTEGER NOT NULL DEFAULT 0 CHECK (bonus_credits >= 0),
  used_credits INTEGER NOT NULL DEFAULT 0 CHECK (used_credits >= 0),
  remaining_credits INTEGER NOT NULL DEFAULT 0 CHECK (remaining_credits >= 0),
  marketing_used_count INTEGER NOT NULL DEFAULT 0 CHECK (marketing_used_count >= 0),
  daily_limit_override INTEGER CHECK (daily_limit_override IS NULL OR daily_limit_override >= 0),
  monthly_limit_override INTEGER CHECK (monthly_limit_override IS NULL OR monthly_limit_override >= 0),
  marketing_enabled_override BOOLEAN,
  temporary_extension_credits INTEGER NOT NULL DEFAULT 0 CHECK (temporary_extension_credits >= 0),
  temporary_extension_until TIMESTAMPTZ,
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  pause_reason TEXT,
  threshold_notified_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  cycle_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cycle_expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Immutable Wallet Transaction Ledger
CREATE TABLE IF NOT EXISTS whatsapp_wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES tenant_whatsapp_wallets(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (entry_type IN (
    'MONTHLY_ALLOCATION',
    'TRIAL_ALLOCATION',
    'PROMO_CREDIT',
    'ADMIN_ADJUSTMENT',
    'PLAN_UPGRADE_ADJUSTMENT',
    'PLAN_DOWNGRADE_ADJUSTMENT',
    'USAGE_DEBIT',
    'EXPIRY_RESET',
    'TEMP_EXTENSION'
  )),
  credits_delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  period_key TEXT NOT NULL,
  reference_id TEXT,
  idempotency_key TEXT NOT NULL,
  actor_type TEXT NOT NULL DEFAULT 'SYSTEM',
  actor_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_wa_ledger_org_created ON whatsapp_wallet_ledger (organization_id, created_at DESC);

-- 8. Deduplicated Webhook Message Events
CREATE TABLE IF NOT EXISTS whatsapp_message_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  whatsapp_message_id UUID REFERENCES whatsapp_messages(id) ON DELETE SET NULL,
  provider_type TEXT NOT NULL DEFAULT 'META_CLOUD',
  provider_event_id TEXT NOT NULL,
  meta_message_id TEXT,
  event_status TEXT NOT NULL,
  event_timestamp TIMESTAMPTZ,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  processing_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider_type, provider_event_id)
);

CREATE INDEX IF NOT EXISTS idx_wa_events_meta_msg ON whatsapp_message_events (meta_message_id, created_at DESC);

-- 9. Immutable Billable Usage Records (Strictly created ONLY after delivery/billable confirmation)
CREATE TABLE IF NOT EXISTS whatsapp_usage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  message_id UUID NOT NULL UNIQUE REFERENCES whatsapp_messages(id) ON DELETE RESTRICT,
  wallet_ledger_id UUID NOT NULL REFERENCES whatsapp_wallet_ledger(id) ON DELETE RESTRICT,
  rate_card_id UUID REFERENCES whatsapp_rate_cards(id) ON DELETE RESTRICT,
  period_key TEXT NOT NULL,
  provider_type TEXT NOT NULL,
  recipient_country TEXT NOT NULL DEFAULT 'IN',
  message_category TEXT NOT NULL CHECK (message_category IN ('UTILITY', 'AUTHENTICATION', 'SERVICE', 'MARKETING')),
  credits_debited INTEGER NOT NULL CHECK (credits_debited >= 0),
  estimated_cost_micros BIGINT NOT NULL CHECK (estimated_cost_micros >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  provider_billable BOOLEAN NOT NULL DEFAULT TRUE,
  pricing_category TEXT,
  billed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_usage_org_period ON whatsapp_usage_records (organization_id, period_key, message_category);

-- 10. Monthly Provider Invoices & Reconciliation
CREATE TABLE IF NOT EXISTS whatsapp_monthly_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_type TEXT NOT NULL CHECK (provider_type IN ('META_CLOUD', 'APPROVED_BSP')),
  period_key TEXT NOT NULL, -- YYYY-MM
  invoice_reference TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  provider_reported_billable_count INTEGER NOT NULL DEFAULT 0,
  provider_subtotal_micros BIGINT NOT NULL DEFAULT 0,
  provider_tax_micros BIGINT NOT NULL DEFAULT 0,
  provider_adjustment_micros BIGINT NOT NULL DEFAULT 0,
  provider_total_micros BIGINT NOT NULL DEFAULT 0,
  internal_delivered_count INTEGER NOT NULL DEFAULT 0,
  internal_estimated_micros BIGINT NOT NULL DEFAULT 0,
  discrepancy_count INTEGER NOT NULL DEFAULT 0,
  discrepancy_micros BIGINT NOT NULL DEFAULT 0,
  reconciliation_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (reconciliation_status IN ('DRAFT', 'IN_REVIEW', 'RECONCILED', 'DISCREPANCY_FLAGGED')),
  tax_notes TEXT,
  line_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  reconciled_by UUID REFERENCES platform_admins(id),
  reconciled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider_type, period_key, invoice_reference)
);

-- 11. Separate Provider Cost Accounting Entries
CREATE TABLE IF NOT EXISTS whatsapp_provider_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  usage_record_id UUID REFERENCES whatsapp_usage_records(id) ON DELETE RESTRICT,
  invoice_id UUID REFERENCES whatsapp_monthly_invoices(id) ON DELETE SET NULL,
  period_key TEXT NOT NULL,
  provider_type TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  estimated_cost_micros BIGINT NOT NULL DEFAULT 0,
  actual_cost_micros BIGINT,
  provider_fee_micros BIGINT NOT NULL DEFAULT 0,
  tax_micros BIGINT NOT NULL DEFAULT 0,
  adjustment_micros BIGINT NOT NULL DEFAULT 0,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_provider_costs_org_period ON whatsapp_provider_costs (organization_id, period_key);

-- 12. Tenant-Specific Consent & Opt-Out Audit Ledger
CREATE TABLE IF NOT EXISTS whatsapp_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  utility_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  consent_source TEXT NOT NULL DEFAULT 'REGISTRATION_FORM',
  consent_text_version TEXT NOT NULL DEFAULT 'v1.0',
  ip_address TEXT,
  captured_at TIMESTAMPTZ,
  opted_out_at TIMESTAMPTZ,
  opt_out_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, student_id)
);

-- 13. Dedicated Immutable WhatsApp Audit Logs
CREATE TABLE IF NOT EXISTS whatsapp_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL,
  actor_id UUID,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wa_audit_org_created ON whatsapp_audit_logs (organization_id, created_at DESC);

-- Immutability triggers for WhatsApp ledger, usage records, and audit logs
CREATE OR REPLACE FUNCTION prevent_whatsapp_ledger_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Immutable WhatsApp ledger record cannot be deleted from %', TG_TABLE_NAME;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Immutable WhatsApp ledger record cannot be updated in %', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_wa_wallet_ledger ON whatsapp_wallet_ledger;
CREATE TRIGGER trg_immutable_wa_wallet_ledger
  BEFORE UPDATE OR DELETE ON whatsapp_wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_whatsapp_ledger_mutation();

DROP TRIGGER IF EXISTS trg_immutable_wa_usage_records ON whatsapp_usage_records;
CREATE TRIGGER trg_immutable_wa_usage_records
  BEFORE UPDATE OR DELETE ON whatsapp_usage_records
  FOR EACH ROW EXECUTE FUNCTION prevent_whatsapp_ledger_mutation();

DROP TRIGGER IF EXISTS trg_immutable_wa_audit_logs ON whatsapp_audit_logs;
CREATE TRIGGER trg_immutable_wa_audit_logs
  BEFORE UPDATE OR DELETE ON whatsapp_audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_whatsapp_ledger_mutation();

-- Apply Mandatory Tenant RLS to all new tenant-scoped WhatsApp billing tables
DO $$
DECLARE
  tbl TEXT;
  wa_tenant_tables TEXT[] := ARRAY[
    'tenant_whatsapp_wallets',
    'whatsapp_wallet_ledger',
    'whatsapp_usage_records',
    'whatsapp_provider_costs',
    'whatsapp_consents'
  ];
BEGIN
  FOREACH tbl IN ARRAY wa_tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (app_is_platform_admin() OR organization_id = app_current_org_id()) WITH CHECK (app_is_platform_admin() OR organization_id = app_current_org_id())',
      tbl, tbl
    );
  END LOOP;
END
$$;
