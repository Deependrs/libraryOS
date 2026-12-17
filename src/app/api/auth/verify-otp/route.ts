import { NextRequest } from "next/server";
import { z } from "zod";
import { ok, fail } from "@/lib/api-response";
import { verifyOtpCode } from "@/server/auth/otp";
import { enforceRateLimit, getClientIp } from "@/server/security/rate-limit";

const verifyOtpSchema = z.object({
  purpose: z.enum([
    "MEMBER_REGISTRATION",
    "ORG_REGISTRATION",
    "EMAIL_LOGIN",
    "EMAIL_VERIFY",
    "PASSWORD_RESET",
    "MOBILE_LOGIN",
  ]),
  target: z.string().min(3),
  code: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    await enforceRateLimit({
      key: `verify_otp:ip:${clientIp}`,
      maxHits: 20,
      windowSeconds: 900,
      message: "Too many OTP verification attempts from this IP.",
    });
    const body = verifyOtpSchema.parse(await req.json());
    const result = await verifyOtpCode(body.purpose, body.target, body.code);
    return ok({
      verified: true,
      target: result.target,
      verificationProof: result.verificationProof,
    });
  } catch (error) {
    return fail(error);
  }
}
