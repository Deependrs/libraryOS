-- Email OTP verification for Member & Library Registration + modular channel metadata

ALTER TABLE otp_verifications
  ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'otp_verifications_channel_check'
  ) THEN
    ALTER TABLE otp_verifications
      ADD CONSTRAINT otp_verifications_channel_check CHECK (channel IN ('email', 'mobile'));
  END IF;

  ALTER TABLE otp_verifications DROP CONSTRAINT IF EXISTS otp_verifications_purpose_check;
  ALTER TABLE otp_verifications
    ADD CONSTRAINT otp_verifications_purpose_check CHECK (
      purpose IN (
        'MEMBER_REGISTRATION',
        'ORG_REGISTRATION',
        'EMAIL_LOGIN',
        'EMAIL_VERIFY',
        'PASSWORD_RESET',
        'MOBILE_LOGIN'
      )
    );
END $$;

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_students_org_email_active
  ON students (organization_id, lower(email))
  WHERE deleted_at IS NULL AND email IS NOT NULL;
