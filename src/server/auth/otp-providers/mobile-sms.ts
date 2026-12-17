import { AppError } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import type { OtpDeliveryProvider, OtpDispatchPayload } from "./types";

export function isMobileOtpEnabled(): boolean {
  return getEnv().ENABLE_MOBILE_OTP === "true";
}

export function assertMobileOtpEnabled(): void {
  if (!isMobileOtpEnabled()) {
    throw new AppError(
      "FEATURE_NOT_ENABLED",
      "Mobile number OTP verification is currently disabled. Please use Email OTP verification.",
      403
    );
  }
}

export const fast2SmsOtpProvider: OtpDeliveryProvider = {
  name: "fast2sms",
  channel: "mobile",
  async sendOtp(payload: OtpDispatchPayload): Promise<void> {
    assertMobileOtpEnabled();
    const env = getEnv();
    if (!env.FAST2SMS_API_KEY) {
      throw new AppError("GATEWAY_UNCONFIGURED", "FAST2SMS_API_KEY is not configured", 503);
    }
    const mobile10 = payload.to.replace(/^\+91/, "").replace(/\D/g, "").slice(-10);
    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: env.FAST2SMS_API_KEY,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        route: "otp",
        variables_values: payload.code,
        numbers: mobile10,
      }),
    });
    if (!res.ok) {
      throw new AppError("GATEWAY_ERROR", "Failed to dispatch SMS OTP via Fast2SMS", 502);
    }
  },
};

export const msg91SmsOtpProvider: OtpDeliveryProvider = {
  name: "msg91",
  channel: "mobile",
  async sendOtp(payload: OtpDispatchPayload): Promise<void> {
    assertMobileOtpEnabled();
    const env = getEnv();
    if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID) {
      throw new AppError("GATEWAY_UNCONFIGURED", "MSG91 OTP credentials are not configured", 503);
    }
    const mobile = payload.to.replace(/^\+/, "");
    const res = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: {
        authkey: env.MSG91_AUTH_KEY,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        template_id: env.MSG91_TEMPLATE_ID,
        mobile,
        otp: payload.code,
      }),
    });
    if (!res.ok) {
      throw new AppError("GATEWAY_ERROR", "Failed to dispatch SMS OTP via MSG91", 502);
    }
  },
};
