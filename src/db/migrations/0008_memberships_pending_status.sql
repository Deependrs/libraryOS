ALTER TABLE memberships DROP CONSTRAINT IF EXISTS memberships_status_check;

ALTER TABLE memberships
  ADD CONSTRAINT memberships_status_check
  CHECK (status IN ('PENDING_PAYMENT', 'ACTIVE', 'EXPIRED', 'CANCELLED', 'TRANSFERRED'));
