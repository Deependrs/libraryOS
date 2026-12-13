import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { verifyOtpCode } from "@/server/auth/otp";

const verifyOtpSchema = z.object({
  purpose: z.enum(["ORG_REGISTRATION", "MOBILE_LOGIN", "EMAIL_VERIFY", "PASSWORD_RESET"]),
  target: z.string().min(5),
  code: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export async function POST(req: NextRequest) {
  try {
    const body = verifyOtpSchema.parse(await req.json());
    const target = body.target.includes("@")
      ? body.target.trim().toLowerCase()
      : normalizePhoneE164(body.target);

    const result = await verifyOtpCode(body.purpose, target, body.code);
    return ok({ verified: true, target, verificationProof: result.verificationProof });
  } catch (error) {
    return fail(error);
  }
}
