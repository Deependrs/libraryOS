-- LIBRARYOS INDIA — Configurable Library Demo Pass (Free / Paid) & Student Demo Bookings

ALTER TABLE branches
  ADD COLUMN IF NOT EXISTS demo_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS demo_is_free BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS demo_fee_paise BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS demo_duration_days INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS demo_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  booking_code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  mobile_e164 TEXT NOT NULL,
  email TEXT,
  preferred_date DATE NOT NULL,
  preferred_slot TEXT NOT NULL DEFAULT 'MORNING' CHECK (preferred_slot IN ('MORNING', 'AFTERNOON', 'EVENING', 'FULL_DAY')),
  is_free_snapshot BOOLEAN NOT NULL DEFAULT TRUE,
  fee_paise_snapshot BIGINT NOT NULL DEFAULT 0,
  duration_days_snapshot INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, booking_code)
);

CREATE INDEX IF NOT EXISTS idx_demo_bookings_org_branch
  ON demo_bookings (organization_id, branch_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON demo_bookings TO libraryos_app;

ALTER TABLE demo_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE demo_bookings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_demo_bookings ON demo_bookings;
CREATE POLICY tenant_isolation_demo_bookings ON demo_bookings
  USING (app_is_platform_admin() OR organization_id = app_current_org_id())
  WITH CHECK (app_is_platform_admin() OR organization_id = app_current_org_id());
