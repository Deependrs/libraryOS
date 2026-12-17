export type OtpChannel = "email" | "mobile";

export type OtpPurpose =
  | "MEMBER_REGISTRATION"
  | "ORG_REGISTRATION"
  | "EMAIL_LOGIN"
  | "EMAIL_VERIFY"
  | "PASSWORD_RESET"
  | "MOBILE_LOGIN";

export interface OtpDispatchPayload {
  channel: OtpChannel;
  to: string;
  code: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
  organizationName?: string;
}

export interface OtpDeliveryProvider {
  readonly name: string;
  readonly channel: OtpChannel;
  sendOtp(payload: OtpDispatchPayload): Promise<void>;
}
