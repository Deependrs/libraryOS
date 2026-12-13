-- LIBRARYOS INDIA — Visitor Enquiries, Monthly Payment Orders, Cash Collection & Gateway Fee Agreements

-- 1. Extend existing library_settings for configurable reminder schedule (3d, 0d, overdue 1d/3d/7d) & cash methods
ALTER TABLE library_settings
  ADD COLUMN IF NOT EXISTS cash_collection_methods JSONB NOT NULL DEFAULT '{"branchManager": true, "dropBox": true, "cashAcceptor": false}'::jsonb,
  ADD COLUMN IF NOT EXISTS drop_box_dual_verify BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS cash_request_expiry_hours INTEGER NOT NULL DEFAULT 48;

ALTER TABLE library_settings
  ALTER COLUMN reminder_offsets_days SET DEFAULT ARRAY[3, 0];

ALTER TABLE library_settings
  ALTER COLUMN post_expiry_reminder_days SET DEFAULT ARRAY[1, 3, 7];

-- 2. Extend payments table to reference orders/cash requests and store exact gateway fee/settlement breakdown
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS payment_order_id UUID,
  ADD COLUMN IF NOT EXISTS cash_payment_request_id UUID,
  ADD COLUMN IF NOT EXISTS gateway_name TEXT,
  ADD COLUMN IF NOT EXISTS gateway_fee_paise BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gateway_gst_paise BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_settlement_paise BIGINT NOT NULL DEFAULT 0;

-- 3. Enquiries & Followups
CREATE TABLE IF NOT EXISTS enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  mobile_e164 TEXT NOT NULL,
  email TEXT,
  preferred_timing TEXT NOT NULL DEFAULT 'Morning',
  preferred_shift TEXT NOT NULL DEFAULT 'FULL_TIME',
  seat_preference TEXT NOT NULL DEFAULT 'NON_RESERVED',
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  visit_time TEXT NOT NULL,
  membership_plan_id UUID REFERENCES membership_plans(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'JOINED', 'NOT_JOINED', 'ARCHIVED')),
  not_joined_reason TEXT,
  joined_student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enquiries_org_branch_status
  ON enquiries (organization_id, branch_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS enquiry_followups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  enquiry_id UUID NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  created_by UUID REFERENCES users(id),
  note TEXT NOT NULL,
  next_followup_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Configurable Merchant Payment Fee Agreements (no hardcoded charges)
CREATE TABLE IF NOT EXISTS payment_gateway_fee_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('RAZORPAY', 'CASHFREE', 'CASH')),
  payment_method TEXT NOT NULL DEFAULT 'ALL',
  gateway_pct_bps INTEGER NOT NULL DEFAULT 0 CHECK (gateway_pct_bps >= 0 AND gateway_pct_bps <= 10000),
  fixed_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (fixed_fee_paise >= 0),
  gst_pct_bps INTEGER NOT NULL DEFAULT 1800 CHECK (gst_pct_bps >= 0 AND gst_pct_bps <= 10000),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fee_configs_org_provider
  ON payment_gateway_fee_configs (organization_id, provider, is_active, effective_from DESC);

-- 5. Student Online Payment Orders (Razorpay / Cashfree)
CREATE TABLE IF NOT EXISTS payment_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  membership_id UUID REFERENCES memberships(id) ON DELETE SET NULL,
  membership_plan_id UUID REFERENCES membership_plans(id) ON DELETE SET NULL,
  seat_id UUID REFERENCES seats(id) ON DELETE SET NULL,
  selected_shift TEXT,
  promo_code TEXT,
  provider TEXT NOT NULL CHECK (provider IN ('RAZORPAY', 'CASHFREE')),
  payment_method_hint TEXT,
  gateway_order_id TEXT NOT NULL UNIQUE,
  gateway_payment_id TEXT,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  discount_paise BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'PENDING', 'PAID', 'FAILED', 'EXPIRED')),
  failure_reason TEXT,
  payment_id UUID REFERENCES payments(id),
  idempotency_key TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_org_student
  ON payment_orders (organization_id, student_id, created_at DESC);

-- 6. Student Gateway Webhook Events (Idempotent replay protection)
CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('RAZORPAY', 'CASHFREE')),
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  signature_valid BOOLEAN NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED')),
  error_message TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_event_id)
);

-- 7. Cash Payment Requests, Collections & Reconciliation (No full-time receptionist required)
CREATE TABLE IF NOT EXISTS cash_payment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  membership_id UUID REFERENCES memberships(id) ON DELETE SET NULL,
  seat_id UUID REFERENCES seats(id) ON DELETE SET NULL,
  payment_code TEXT NOT NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  collection_method TEXT NOT NULL CHECK (collection_method IN ('BRANCH_MANAGER', 'DROP_BOX', 'CASH_ACCEPTOR')),
  status TEXT NOT NULL DEFAULT 'CASH_PENDING' CHECK (
    status IN (
      'CASH_PENDING',
      'CASH_SUBMITTED',
      'CASH_UNDER_VERIFICATION',
      'CASH_SUCCESS',
      'CASH_REJECTED',
      'CASH_EXPIRED'
    )
  ),
  envelope_note TEXT,
  student_submitted_at TIMESTAMPTZ,
  counted_amount_paise BIGINT,
  collected_by UUID REFERENCES users(id),
  collected_at TIMESTAMPTZ,
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  payment_id UUID REFERENCES payments(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, payment_code)
);

CREATE INDEX IF NOT EXISTS idx_cash_requests_org_branch_status
  ON cash_payment_requests (organization_id, branch_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS cash_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  cash_payment_request_id UUID NOT NULL UNIQUE REFERENCES cash_payment_requests(id) ON DELETE RESTRICT,
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,
  actual_counted_paise BIGINT NOT NULL CHECK (actual_counted_paise > 0),
  collection_method TEXT NOT NULL,
  collected_by UUID NOT NULL REFERENCES users(id),
  verified_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cash_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  reconciliation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_paise BIGINT NOT NULL,
  counted_paise BIGINT NOT NULL,
  variance_paise BIGINT NOT NULL,
  reconciled_by UUID NOT NULL REFERENCES users(id),
  verified_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Grants & Forced RLS for all new tenant tables
GRANT SELECT, INSERT, UPDATE, DELETE ON
  enquiries, enquiry_followups, payment_gateway_fee_configs, payment_orders,
  cash_payment_requests, cash_collections, cash_reconciliations
TO libraryos_app;

GRANT SELECT, INSERT, UPDATE ON payment_webhook_events TO libraryos_app;

DO $$
DECLARE
  tbl TEXT;
  new_tenant_tables TEXT[] := ARRAY[
    'enquiries',
    'enquiry_followups',
    'payment_gateway_fee_configs',
    'payment_orders',
    'cash_payment_requests',
    'cash_collections',
    'cash_reconciliations'
  ];
BEGIN
  FOREACH tbl IN ARRAY new_tenant_tables LOOP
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
