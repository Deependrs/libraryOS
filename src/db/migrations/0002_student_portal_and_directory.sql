-- LIBRARYOS INDIA — Public Library Discovery, Student Self-Registration, Aadhaar/Photo Docs & Extension Requests

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS is_public_listed BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS terms_and_conditions TEXT NOT NULL DEFAULT E'1. Fees once paid are non-refundable.\n2. Membership validity dates are not extended automatically.\n3. Students may submit an extension request with a valid reason for owner approval.\n4. Maintain silence and discipline in the reading room.';

ALTER TABLE branches
  ADD COLUMN IF NOT EXISTS area_landmark TEXT,
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS aadhaar_last4 CHAR(4),
  ADD COLUMN IF NOT EXISTS aadhaar_doc_key TEXT,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS registration_source TEXT NOT NULL DEFAULT 'STAFF' CHECK (registration_source IN ('STAFF', 'SELF_STUDENT'));

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS student_id UUID REFERENCES students(id) ON DELETE CASCADE;

ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_actor_type_check;
ALTER TABLE sessions
  ADD CONSTRAINT sessions_actor_type_check CHECK (actor_type IN ('TENANT_USER', 'PLATFORM_ADMIN', 'STUDENT'));

CREATE TABLE IF NOT EXISTS student_extension_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  membership_id UUID NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (request_type IN ('MEMBERSHIP_EXTEND', 'RENEWAL_GRACE_EXTEND')),
  requested_days INTEGER CHECK (requested_days IS NULL OR requested_days > 0),
  requested_until_date DATE,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DENIED')),
  admin_note TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (requested_days IS NOT NULL OR requested_until_date IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_ext_req_org_status
  ON student_extension_requests (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ext_req_student
  ON student_extension_requests (organization_id, student_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON student_extension_requests TO libraryos_app;

ALTER TABLE student_extension_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_extension_requests FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_student_extension_requests ON student_extension_requests;
CREATE POLICY tenant_isolation_student_extension_requests ON student_extension_requests
  USING (app_is_platform_admin() OR organization_id = app_current_org_id())
  WITH CHECK (app_is_platform_admin() OR organization_id = app_current_org_id());
