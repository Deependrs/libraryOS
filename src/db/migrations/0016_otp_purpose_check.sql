-- Allow MEMBER_REGISTRATION and EMAIL_LOGIN purposes in otp_verifications CHECK constraint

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
