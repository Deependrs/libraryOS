-- 0013: Master SaaS Audit Hardening (P0/P1 DB, Financial, Seat Holds, OTP, Rate Limits & RLS)

-- 1. Fix payments.payment_method CHECK constraint to permit 'CASHFREE'
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_payment_method_check;
ALTER TABLE payments
  ADD CONSTRAINT payments_payment_method_check
  CHECK (payment_method IN ('CASH', 'UPI_MANUAL', 'BANK_TRANSFER', 'CARD_MANUAL', 'RAZORPAY', 'CASHFREE', 'OTHER_GATEWAY'));

-- 2. Allow 'STUDENT' actor_type in audit_logs
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_actor_type_check;
ALTER TABLE audit_logs
  ADD CONSTRAINT audit_logs_actor_type_check
  CHECK (actor_type IN ('TENANT_USER', 'PLATFORM_ADMIN', 'SYSTEM_JOB', 'WEBHOOK', 'STUDENT'));

-- 3. Persistent Checkout Orders for SaaS Subscriptions & Branch Registrations (anti-tampering & replay)
CREATE TABLE IF NOT EXISTS checkout_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('SUBSCRIPTION_UPGRADE', 'BRANCH_REGISTRATION')),
  plan_id UUID REFERENCES subscription_plans(id),
  billing_cycle TEXT,
  provider TEXT NOT NULL CHECK (provider IN ('RAZORPAY', 'DEV_CHECKOUT')),
  gateway_order_id TEXT NOT NULL UNIQUE,
  gateway_payment_id TEXT UNIQUE,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'CONSUMED', 'EXPIRED', 'FAILED')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_checkout_orders_org ON checkout_orders (organization_id, created_at DESC);

-- 4. Transactional Seat Holds for Public Registration & Checkout Concurrency
CREATE TABLE IF NOT EXISTS seat_holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  seat_id UUID NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  membership_id UUID REFERENCES memberships(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CONVERTED', 'RELEASED', 'EXPIRED')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_seat_hold
  ON seat_holds (seat_id)
  WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_seat_holds_org_branch ON seat_holds (organization_id, branch_id, status, expires_at);

-- 5. Single-use OTP proof tracking
ALTER TABLE otp_verifications ADD COLUMN IF NOT EXISTS proof_jti TEXT;
ALTER TABLE otp_verifications ADD COLUMN IF NOT EXISTS proof_consumed_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS uq_otp_proof_jti
  ON otp_verifications (proof_jti)
  WHERE proof_jti IS NOT NULL;

-- 6. PostgreSQL Rate-Limit Buckets (serverless-safe fallback when Redis is absent)
CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  reset_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_reset ON rate_limit_buckets (reset_at);

-- 7. Strengthen Financial & Audit Immutability Triggers
CREATE OR REPLACE FUNCTION prevent_financial_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Immutable financial record cannot be deleted from %', TG_TABLE_NAME;
  END IF;
  IF TG_TABLE_NAME IN ('payment_transactions', 'payment_allocations', 'refunds', 'receipts', 'audit_logs') AND TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION '% ledger entries are strictly append-only', TG_TABLE_NAME;
  END IF;
  IF TG_TABLE_NAME = 'payments' AND TG_OP = 'UPDATE' THEN
    IF NEW.organization_id <> OLD.organization_id
       OR NEW.branch_id <> OLD.branch_id
       OR NEW.amount_paise <> OLD.amount_paise
       OR NEW.payment_method <> OLD.payment_method
       OR NEW.verification_source <> OLD.verification_source
       OR NEW.student_id <> OLD.student_id
       OR COALESCE(NEW.external_reference, '') <> COALESCE(OLD.external_reference, '')
       OR NEW.gateway_fee_paise <> OLD.gateway_fee_paise
       OR NEW.gateway_gst_paise <> OLD.gateway_gst_paise
       OR NEW.net_settlement_paise <> OLD.net_settlement_paise
       OR NEW.paid_at <> OLD.paid_at THEN
      RAISE EXCEPTION 'Core payment fields are immutable; issue a refund or reversal instead';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_receipts ON receipts;
CREATE TRIGGER trg_immutable_receipts
  BEFORE UPDATE OR DELETE ON receipts
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_mutation();

DROP TRIGGER IF EXISTS trg_immutable_payment_allocations ON payment_allocations;
CREATE TRIGGER trg_immutable_payment_allocations
  BEFORE UPDATE OR DELETE ON payment_allocations
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_mutation();

DROP TRIGGER IF EXISTS trg_immutable_refunds ON refunds;
CREATE TRIGGER trg_immutable_refunds
  BEFORE UPDATE OR DELETE ON refunds
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_mutation();

DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON audit_logs;
CREATE TRIGGER trg_immutable_audit_logs
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_mutation();

-- 8. Missing Unique/Check Constraints & Foreign Keys
CREATE UNIQUE INDEX IF NOT EXISTS uq_offers_org_promo_code
  ON library_offers (organization_id, promo_code)
  WHERE promo_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_wa_provider_default_per_type
  ON whatsapp_provider_accounts (provider_type)
  WHERE is_default = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_wa_messages_org_idempotency
  ON whatsapp_messages (organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_recon_org_branch_date
  ON cash_reconciliations (organization_id, branch_id, reconciliation_date);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_branches_manager_user') THEN
    ALTER TABLE branches
      ADD CONSTRAINT fk_branches_manager_user
      FOREIGN KEY (manager_user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_payments_payment_order') THEN
    ALTER TABLE payments
      ADD CONSTRAINT fk_payments_payment_order
      FOREIGN KEY (payment_order_id) REFERENCES payment_orders(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_payments_cash_request') THEN
    ALTER TABLE payments
      ADD CONSTRAINT fk_payments_cash_request
      FOREIGN KEY (cash_payment_request_id) REFERENCES cash_payment_requests(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_students_gender') THEN
    ALTER TABLE students
      ADD CONSTRAINT chk_students_gender
      CHECK (gender IS NULL OR gender IN ('BOY', 'GIRL'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_seats_occupant_gender') THEN
    ALTER TABLE seats
      ADD CONSTRAINT chk_seats_occupant_gender
      CHECK (occupant_gender IS NULL OR occupant_gender IN ('BOY', 'GIRL'));
  END IF;
END
$$;

-- 9. Align BUSINESS max_whatsapp_monthly feature quota (3000) with whatsapp_plan_entitlements
UPDATE plan_features pf
SET int_value = 3000
FROM subscription_plans sp
WHERE pf.plan_id = sp.id
  AND sp.code = 'BUSINESS'
  AND pf.feature_key = 'max_whatsapp_monthly'
  AND (pf.int_value IS NULL OR pf.int_value < 3000);

-- 10. Enable & Force RLS on checkout_orders, seat_holds, and the 7 remaining organization_id tables
DO $$
DECLARE
  tbl TEXT;
  nullable_org_tables TEXT[] := ARRAY[
    'trial_history',
    'sessions',
    'audit_logs',
    'background_jobs',
    'whatsapp_message_events',
    'whatsapp_audit_logs'
  ];
BEGIN
  -- Strict org-owned new tables
  FOREACH tbl IN ARRAY ARRAY['checkout_orders', 'seat_holds'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (app_is_platform_admin() OR organization_id = app_current_org_id()) WITH CHECK (app_is_platform_admin() OR organization_id = app_current_org_id())',
      tbl, tbl
    );
  END LOOP;

  -- Root organizations table (uses id instead of organization_id)
  ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
  ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS tenant_isolation_organizations ON organizations;
  CREATE POLICY tenant_isolation_organizations ON organizations
    USING (app_is_platform_admin() OR id = app_current_org_id())
    WITH CHECK (app_is_platform_admin() OR id = app_current_org_id());

  -- Nullable organization_id tables (require non-null match for tenant isolation)
  FOREACH tbl IN ARRAY nullable_org_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON %I USING (app_is_platform_admin() OR (organization_id IS NOT NULL AND organization_id = app_current_org_id())) WITH CHECK (app_is_platform_admin() OR (organization_id IS NOT NULL AND organization_id = app_current_org_id()))',
      tbl, tbl
    );
  END LOOP;
END
$$;

-- 11. Ensure explicit grants for 0009 + 0013 tables and restrict libraryos_app from mutating platform tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'libraryos_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON checkout_orders, seat_holds, rate_limit_buckets TO libraryos_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      whatsapp_provider_accounts, whatsapp_platform_controls, whatsapp_plan_entitlements,
      whatsapp_rate_cards, tenant_whatsapp_wallets, whatsapp_wallet_ledger,
      whatsapp_usage_records, whatsapp_message_events, whatsapp_provider_costs,
      whatsapp_monthly_invoices, whatsapp_consents, whatsapp_audit_logs
      TO libraryos_app;
    REVOKE INSERT, UPDATE, DELETE ON
      platform_admins, subscription_plans, plan_features, roles, permissions, role_permissions,
      whatsapp_provider_accounts, whatsapp_platform_controls, whatsapp_plan_entitlements, whatsapp_rate_cards
      FROM libraryos_app;
  END IF;
END
$$;
