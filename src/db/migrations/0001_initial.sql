-- LIBRARYOS INDIA — Initial Normalized Multi-Tenant Schema + Constraints + RLS

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Non-superuser application role (NOBYPASSRLS ensures PostgreSQL always enforces RLS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'libraryos_app') THEN
    CREATE ROLE libraryos_app LOGIN PASSWORD 'libraryos_app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

-- Session-local RLS helper functions
CREATE OR REPLACE FUNCTION app_current_org_id() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_org_id', true), '')::UUID;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION app_is_platform_admin() RETURNS BOOLEAN AS $$
  SELECT COALESCE(NULLIF(current_setting('app.is_platform_admin', true), ''), 'false')::BOOLEAN;
$$ LANGUAGE SQL STABLE;

-- 1. Platform & SaaS Subscription Tables
CREATE TABLE IF NOT EXISTS platform_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'PLATFORM_SUPPORT')),
  totp_secret_enc TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'PRIVATE_LIBRARY', 'READING_ROOM', 'STUDY_HALL',
    'EDUCATIONAL_LIBRARY', 'COACHING_LIBRARY', 'CHAIN'
  )),
  owner_name TEXT NOT NULL,
  owner_mobile_e164 TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  address_line TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code CHAR(6) NOT NULL,
  gstin VARCHAR(15),
  status TEXT NOT NULL DEFAULT 'TRIALING' CHECK (status IN ('TRIALING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED')),
  default_language TEXT NOT NULL DEFAULT 'en' CHECK (default_language IN ('en', 'hi')),
  trial_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  onboarding_step SMALLINT NOT NULL DEFAULT 1,
  onboarding_completed_at TIMESTAMPTZ,
  suspended_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organization_settings (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  currency TEXT NOT NULL DEFAULT 'INR',
  receipt_prefix TEXT NOT NULL DEFAULT 'LIB',
  receipt_next_seq BIGINT NOT NULL DEFAULT 1,
  student_code_prefix TEXT NOT NULL DEFAULT 'STU',
  student_next_seq BIGINT NOT NULL DEFAULT 1,
  default_grace_period_days INTEGER NOT NULL DEFAULT 3,
  privacy_policy_version TEXT NOT NULL DEFAULT 'v1.0',
  data_retention_months INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL CHECK (code IN ('FREE', 'STARTER', 'PROFESSIONAL', 'BUSINESS', 'ENTERPRISE')),
  version INTEGER NOT NULL DEFAULT 1,
  display_name TEXT NOT NULL,
  description TEXT,
  monthly_price_paise BIGINT NOT NULL CHECK (monthly_price_paise >= 0),
  annual_price_paise BIGINT NOT NULL CHECK (annual_price_paise >= 0),
  gst_rate_bps INTEGER NOT NULL DEFAULT 1800,
  trial_days INTEGER NOT NULL DEFAULT 0,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  is_active_for_new BOOLEAN NOT NULL DEFAULT TRUE,
  razorpay_monthly_plan_id TEXT,
  razorpay_annual_plan_id TEXT,
  created_by UUID REFERENCES platform_admins(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (code, version)
);

CREATE TABLE IF NOT EXISTS plan_features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  value_type TEXT NOT NULL CHECK (value_type IN ('INTEGER', 'BOOLEAN', 'STRING')),
  int_value INTEGER,
  bool_value BOOLEAN,
  text_value TEXT,
  UNIQUE (plan_id, feature_key)
);

CREATE TABLE IF NOT EXISTS organization_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('FREE', 'TRIAL', 'MONTHLY', 'ANNUAL', 'CUSTOM')),
  status TEXT NOT NULL CHECK (status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED')),
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  trial_ends_at TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  cancelled_at TIMESTAMPTZ,
  razorpay_subscription_id TEXT UNIQUE,
  razorpay_customer_id TEXT,
  custom_limits_json JSONB,
  is_current BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_org_current_sub
  ON organization_subscriptions (organization_id)
  WHERE is_current = TRUE;

CREATE TABLE IF NOT EXISTS subscription_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  subscription_id UUID NOT NULL REFERENCES organization_subscriptions(id),
  invoice_number TEXT NOT NULL UNIQUE,
  subtotal_paise BIGINT NOT NULL,
  gst_paise BIGINT NOT NULL,
  total_paise BIGINT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'ISSUED', 'PAID', 'FAILED', 'VOID', 'REFUNDED')),
  billing_period_start TIMESTAMPTZ NOT NULL,
  billing_period_end TIMESTAMPTZ NOT NULL,
  razorpay_invoice_id TEXT UNIQUE,
  due_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  invoice_id UUID NOT NULL REFERENCES subscription_invoices(id),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'CAPTURED', 'FAILED', 'REFUNDED')),
  gateway TEXT NOT NULL DEFAULT 'RAZORPAY',
  gateway_payment_id TEXT UNIQUE,
  gateway_order_id TEXT,
  failure_reason TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscription_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  subscription_id UUID NOT NULL REFERENCES organization_subscriptions(id),
  event_type TEXT NOT NULL,
  from_plan_id UUID REFERENCES subscription_plans(id),
  to_plan_id UUID REFERENCES subscription_plans(id),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  metric_key TEXT NOT NULL,
  period_key TEXT NOT NULL DEFAULT 'LIFETIME',
  current_count INTEGER NOT NULL DEFAULT 0 CHECK (current_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, metric_key, period_key)
);

CREATE TABLE IF NOT EXISTS trial_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  mobile_hmac TEXT NOT NULL,
  email_hmac TEXT NOT NULL,
  gstin_hmac TEXT,
  device_ip_hmac TEXT,
  trial_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  trial_ended_at TIMESTAMPTZ,
  outcome TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (outcome IN ('ACTIVE', 'CONVERTED', 'EXPIRED_TO_FREE'))
);
CREATE INDEX IF NOT EXISTS idx_trial_history_mobile ON trial_history (mobile_hmac);
CREATE INDEX IF NOT EXISTS idx_trial_history_email ON trial_history (email_hmac);
CREATE INDEX IF NOT EXISTS idx_trial_history_gstin ON trial_history (gstin_hmac) WHERE gstin_hmac IS NOT NULL;

CREATE TABLE IF NOT EXISTS billing_webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('RAZORPAY', 'META_WHATSAPP')),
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

-- 2. Library Branches & Access Control
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address_line TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code CHAR(6) NOT NULL,
  contact_mobile_e164 TEXT NOT NULL,
  opening_hours JSONB NOT NULL DEFAULT '{"mon_sun":{"open":"06:00","close":"23:00"}}'::jsonb,
  declared_capacity INTEGER NOT NULL DEFAULT 0,
  manager_user_id UUID,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code)
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile_e164 TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
  email_verified_at TIMESTAMPTZ,
  mobile_verified_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, email),
  UNIQUE (organization_id, mobile_e164)
);

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code IN ('ORG_OWNER', 'BRANCH_MANAGER', 'ACCOUNTANT', 'RECEPTIONIST', 'STAFF')),
  name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS user_roles (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, user_id, role_id)
);

CREATE TABLE IF NOT EXISTS user_branch_access (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  PRIMARY KEY (organization_id, user_id, branch_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('TENANT_USER', 'PLATFORM_ADMIN')),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  platform_admin_id UUID REFERENCES platform_admins(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose TEXT NOT NULL CHECK (purpose IN ('ORG_REGISTRATION', 'MOBILE_LOGIN', 'EMAIL_VERIFY', 'PASSWORD_RESET')),
  target_value TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_target_purpose ON otp_verifications (target_value, purpose, created_at DESC);

-- 3. Seats, Students, Memberships, Attendance
CREATE TABLE IF NOT EXISTS seat_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_reserved_type BOOLEAN NOT NULL DEFAULT TRUE,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  default_monthly_fee_paise BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, branch_id, name)
);

CREATE TABLE IF NOT EXISTS seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES seat_categories(id),
  seat_number TEXT NOT NULL,
  floor_zone TEXT DEFAULT 'Main Hall',
  grid_row INTEGER,
  grid_col INTEGER,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'OCCUPIED', 'BLOCKED', 'MAINTENANCE')),
  notes TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, branch_id, seat_number)
);
CREATE INDEX IF NOT EXISTS idx_seats_org_branch_status
  ON seats (organization_id, branch_id, status)
  WHERE is_archived = FALSE;

CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  student_code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  mobile_e164 TEXT NOT NULL,
  whatsapp_e164 TEXT,
  email TEXT,
  photo_object_key TEXT,
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'INACTIVE', 'ARCHIVED')),
  notes TEXT,
  anonymized_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, student_code)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_students_org_mobile_active
  ON students (organization_id, mobile_e164)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_students_org_branch_status
  ON students (organization_id, branch_id, status)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_students_search_name ON students (organization_id, full_name);

CREATE TABLE IF NOT EXISTS membership_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_type TEXT NOT NULL CHECK (duration_type IN (
    'DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'CUSTOM_DAYS', 'CUSTOM_DATES'
  )),
  duration_days INTEGER,
  fee_paise BIGINT NOT NULL CHECK (fee_paise >= 0),
  seat_category_id UUID REFERENCES seat_categories(id),
  grace_period_days INTEGER NOT NULL DEFAULT 3,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  student_id UUID NOT NULL REFERENCES students(id),
  membership_plan_id UUID REFERENCES membership_plans(id),
  plan_name_snapshot TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  base_fee_paise BIGINT NOT NULL CHECK (base_fee_paise >= 0),
  discount_paise BIGINT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  late_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (late_fee_paise >= 0),
  net_payable_paise BIGINT NOT NULL CHECK (net_payable_paise >= 0),
  amount_paid_paise BIGINT NOT NULL DEFAULT 0 CHECK (amount_paid_paise >= 0),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID', 'REFUNDED')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'CANCELLED', 'TRANSFERRED')),
  grace_until DATE,
  renewed_from_id UUID REFERENCES memberships(id),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_memberships_expiry ON memberships (organization_id, branch_id, end_date, status);
CREATE INDEX IF NOT EXISTS idx_memberships_student ON memberships (organization_id, student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS seat_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  seat_id UUID NOT NULL REFERENCES seats(id),
  student_id UUID NOT NULL REFERENCES students(id),
  membership_id UUID REFERENCES memberships(id),
  assignment_type TEXT NOT NULL CHECK (assignment_type IN ('RESERVED', 'NON_RESERVED')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ NOT NULL DEFAULT 'infinity',
  released_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'RELEASED', 'TRANSFERRED', 'EXPIRED')),
  assigned_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'excl_reserved_seat_overlap'
  ) THEN
    ALTER TABLE seat_assignments
      ADD CONSTRAINT excl_reserved_seat_overlap
      EXCLUDE USING gist (
        seat_id WITH =,
        tstzrange(starts_at, ends_at, '[)') WITH &&
      )
      WHERE (status = 'ACTIVE' AND assignment_type = 'RESERVED');
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_seat_active_non_reserved
  ON seat_assignments (seat_id)
  WHERE status = 'ACTIVE' AND assignment_type = 'NON_RESERVED';
CREATE INDEX IF NOT EXISTS idx_seat_assignments_student ON seat_assignments (organization_id, student_id, status);

CREATE TABLE IF NOT EXISTS attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  student_id UUID NOT NULL REFERENCES students(id),
  seat_id UUID REFERENCES seats(id),
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_at TIMESTAMPTZ,
  recorded_by UUID REFERENCES users(id),
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_attendance_org_branch_date ON attendance (organization_id, branch_id, check_in_at DESC);

-- 4. Immutable Financial Tables
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  student_id UUID NOT NULL REFERENCES students(id),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'UPI_MANUAL', 'BANK_TRANSFER', 'CARD_MANUAL', 'RAZORPAY', 'OTHER_GATEWAY')),
  verification_source TEXT NOT NULL CHECK (verification_source IN ('MANUAL_STAFF', 'GATEWAY_VERIFIED')),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED')),
  external_reference TEXT,
  idempotency_key TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recorded_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_payments_org_branch_date ON payments (organization_id, branch_id, paid_at DESC);

CREATE TABLE IF NOT EXISTS payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  payment_id UUID NOT NULL REFERENCES payments(id),
  membership_id UUID NOT NULL REFERENCES memberships(id),
  allocated_paise BIGINT NOT NULL CHECK (allocated_paise > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  payment_id UUID NOT NULL REFERENCES payments(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('CREDIT_COLLECTION', 'DEBIT_REFUND', 'GATEWAY_FEE')),
  signed_amount_paise BIGINT NOT NULL,
  gateway_name TEXT,
  gateway_event_id TEXT,
  raw_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  payment_id UUID NOT NULL REFERENCES payments(id),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  reason TEXT NOT NULL,
  gateway_refund_id TEXT,
  status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED')),
  approved_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id),
  receipt_number TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi')),
  snapshot_json JSONB NOT NULL,
  pdf_object_key TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, receipt_number)
);

-- Financial Immutability Triggers
CREATE OR REPLACE FUNCTION prevent_financial_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Immutable financial record cannot be deleted from %', TG_TABLE_NAME;
  END IF;
  IF TG_TABLE_NAME = 'payment_transactions' AND TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'payment_transactions ledger entries are append-only';
  END IF;
  IF TG_TABLE_NAME = 'payments' AND TG_OP = 'UPDATE' THEN
    IF NEW.amount_paise <> OLD.amount_paise
       OR NEW.payment_method <> OLD.payment_method
       OR NEW.verification_source <> OLD.verification_source
       OR NEW.student_id <> OLD.student_id THEN
      RAISE EXCEPTION 'Core payment fields are immutable; issue a refund or reversal instead';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_payments ON payments;
CREATE TRIGGER trg_immutable_payments
  BEFORE UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_mutation();

DROP TRIGGER IF EXISTS trg_immutable_payment_tx ON payment_transactions;
CREATE TRIGGER trg_immutable_payment_tx
  BEFORE UPDATE OR DELETE ON payment_transactions
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_mutation();

DROP TRIGGER IF EXISTS trg_immutable_receipts ON receipts;
CREATE TRIGGER trg_immutable_receipts
  BEFORE DELETE ON receipts
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_mutation();

-- 5. WhatsApp Automation, Support, Governance, Durable Queue
CREATE TABLE IF NOT EXISTS whatsapp_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('PLATFORM_MANAGED', 'BYO_WABA')),
  waba_id TEXT,
  phone_number_id TEXT NOT NULL,
  display_phone TEXT NOT NULL,
  access_token_enc TEXT,
  webhook_verify_token_hash TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PENDING', 'ACTIVE', 'DISCONNECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, phone_number_id)
);

CREATE TABLE IF NOT EXISTS whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_key TEXT NOT NULL,
  meta_template_name TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'hi')),
  body_preview TEXT NOT NULL,
  meta_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (meta_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  UNIQUE (organization_id, template_key, language)
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  whatsapp_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  consent_captured_at TIMESTAMPTZ,
  opted_out_at TIMESTAMPTZ,
  opt_out_reason TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
  PRIMARY KEY (organization_id, student_id)
);

CREATE TABLE IF NOT EXISTS notification_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  student_id UUID NOT NULL REFERENCES students(id),
  job_type TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'PROCESSING', 'DISPATCHED', 'SKIPPED_OPTOUT', 'SKIPPED_QUOTA', 'DEAD_LETTER')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id),
  student_id UUID NOT NULL REFERENCES students(id),
  notification_job_id UUID REFERENCES notification_jobs(id),
  template_key TEXT NOT NULL,
  language TEXT NOT NULL,
  recipient_e164 TEXT NOT NULL,
  meta_message_id TEXT UNIQUE,
  delivery_status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (delivery_status IN ('SUBMITTED', 'SENT', 'DELIVERED', 'READ', 'FAILED')),
  error_code TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS library_settings (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  allow_non_reserved_checkin BOOLEAN NOT NULL DEFAULT TRUE,
  auto_release_expired_reserved_days INTEGER NOT NULL DEFAULT 3,
  reminder_offsets_days INTEGER[] NOT NULL DEFAULT ARRAY[7, 3, 1, 0],
  post_expiry_reminder_days INTEGER[] NOT NULL DEFAULT ARRAY[3],
  PRIMARY KEY (organization_id, branch_id)
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  assigned_admin_id UUID REFERENCES platform_admins(id),
  subject TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('BILLING', 'TECHNICAL', 'WHATSAPP', 'DATA_PRIVACY', 'OTHER')),
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED')),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_audience TEXT NOT NULL DEFAULT 'ALL' CHECK (target_audience IN ('ALL', 'TRIALING', 'PAID', 'FREE')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES platform_admins(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('TENANT_USER', 'PLATFORM_ADMIN', 'SYSTEM_JOB', 'WEBHOOK')),
  actor_id UUID,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  ip_address TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_org_time ON audit_logs (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS data_privacy_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('ACCESS_EXPORT', 'CORRECTION', 'DELETION_ANONYMIZE')),
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'IN_REVIEW', 'COMPLETED', 'REJECTED')),
  requested_by UUID REFERENCES users(id),
  resolved_by UUID REFERENCES users(id),
  notes TEXT,
  export_object_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS background_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  queue_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'DEAD_LETTER')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  run_after TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bg_jobs_poll ON background_jobs (queue_name, status, run_after);

-- 6. Grants for libraryos_app (non-superuser, subject to RLS)
GRANT USAGE ON SCHEMA public TO libraryos_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO libraryos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO libraryos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO libraryos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO libraryos_app;

-- 7. Enable & Force PostgreSQL Row Level Security across all tenant-owned tables
DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'organization_settings',
    'organization_subscriptions',
    'subscription_invoices',
    'subscription_payments',
    'subscription_events',
    'usage_counters',
    'users',
    'user_roles',
    'user_branch_access',
    'branches',
    'seat_categories',
    'seats',
    'students',
    'membership_plans',
    'memberships',
    'seat_assignments',
    'attendance',
    'payments',
    'payment_allocations',
    'payment_transactions',
    'refunds',
    'receipts',
    'whatsapp_accounts',
    'whatsapp_templates',
    'notification_preferences',
    'notification_jobs',
    'whatsapp_messages',
    'library_settings',
    'support_tickets',
    'data_privacy_requests'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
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
