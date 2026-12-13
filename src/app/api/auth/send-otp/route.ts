import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { issueOtp } from "@/server/auth/otp";

const sendOtpSchema = z.object({
  purpose: z.enum(["ORG_REGISTRATION", "MOBILE_LOGIN", "EMAIL_VERIFY", "PASSWORD_RESET"]),
  target: z.string().min(5),
});

export async function POST(req: NextRequest) {
  try {
    const body = sendOtpSchema.parse(await req.json());
    const target = body.target.includes("@")
      ? body.target.trim().toLowerCase()
      : normalizePhoneE164(body.target);

    const result = await issueOtp(body.purpose, target);
    return ok({
      target,
      expiresAt: result.expiresAt.toISOString(),
      ...(result.devCode ? { devOtp: result.devCode } : {}),
    });
  } catch (error) {
    return fail(error);
  }
}
