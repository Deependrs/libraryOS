import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { otpVerifications } from "@/db/schema";
import { generateNumericOtp, hmacSha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/api-response";

export type OtpPurpose = "ORG_REGISTRATION" | "MOBILE_LOGIN" | "EMAIL_VERIFY" | "PASSWORD_RESET";

const OTP_TTL_MINUTES = 5;

export async function issueOtp(purpose: OtpPurpose, normalizedTarget: string): Promise<{
  expiresAt: Date;
  devCode?: string;
}> {
  const db = getAdminDb();
  const env = getEnv();

  // Simple per-target throttle: max 1 OTP per 30 seconds
  const recentCutoff = new Date(Date.now() - 30 * 1000);
  const recent = await db
    .select({ id: otpVerifications.id })
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.targetValue, normalizedTarget),
        eq(otpVerifications.purpose, purpose),
        gt(otpVerifications.createdAt, recentCutoff)
      )
    )
    .limit(1);

  if (recent.length > 0) {
    throw new AppError("RATE_LIMITED", "Please wait 30 seconds before requesting another OTP", 429);
  }

  const code = generateNumericOtp(6);
  const otpHash = hmacSha256Hex(env.OTP_HMAC_SECRET, `${purpose}:${normalizedTarget}:${code}`);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await db.insert(otpVerifications).values({
    purpose,
    targetValue: normalizedTarget,
    otpHash,
    expiresAt,
  });

  if (env.OTP_PROVIDER === "console") {
    console.info(`[OTP:CONSOLE] purpose=${purpose} target=${normalizedTarget} code=${code}`);
  }

  return {
    expiresAt,
    devCode: env.NODE_ENV !== "production" && env.OTP_PROVIDER === "console" ? code : undefined,
  };
}

export async function verifyOtpCode(
  purpose: OtpPurpose,
  normalizedTarget: string,
  code: string
): Promise<{ verificationProof: string }> {
  const db = getAdminDb();
  const env = getEnv();

  const [record] = await db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.targetValue, normalizedTarget),
        eq(otpVerifications.purpose, purpose),
        isNull(otpVerifications.verifiedAt),
        gt(otpVerifications.expiresAt, new Date())
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (!record) {
    throw new AppError("VALIDATION_ERROR", "OTP expired or not found", 400);
  }

  if (record.attempts >= record.maxAttempts) {
    throw new AppError("RATE_LIMITED", "Maximum OTP verification attempts exceeded", 429);
  }

  const candidateHash = hmacSha256Hex(env.OTP_HMAC_SECRET, `${purpose}:${normalizedTarget}:${code}`);
  const matches = timingSafeEqualHex(record.otpHash, candidateHash);

  if (!matches) {
    await db
      .update(otpVerifications)
      .set({ attempts: record.attempts + 1 })
      .where(eq(otpVerifications.id, record.id));
    throw new AppError("VALIDATION_ERROR", "Invalid OTP code", 400);
  }

  await db
    .update(otpVerifications)
    .set({ verifiedAt: new Date() })
    .where(eq(otpVerifications.id, record.id));

  // Signed short-lived verification proof (valid for 15 minutes)
  const exp = Date.now() + 15 * 60 * 1000;
  const payload = `${purpose}|${normalizedTarget}|${exp}`;
  const sig = hmacSha256Hex(env.OTP_HMAC_SECRET, payload);
  return {
    verificationProof: Buffer.from(`${payload}|${sig}`, "utf8").toString("base64url"),
  };
}

export function validateOtpProof(purpose: OtpPurpose, normalizedTarget: string, proof: string): boolean {
  try {
    const decoded = Buffer.from(proof, "base64url").toString("utf8");
    const [pPurpose, pTarget, pExpStr, pSig] = decoded.split("|");
    if (pPurpose !== purpose || pTarget !== normalizedTarget) return false;
    const exp = Number(pExpStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return false;
    const expectedSig = hmacSha256Hex(getEnv().OTP_HMAC_SECRET, `${pPurpose}|${pTarget}|${pExpStr}`);
    return timingSafeEqualHex(pSig, expectedSig);
  } catch {
    return false;
  }
}
