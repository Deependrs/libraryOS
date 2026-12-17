import crypto from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { type DbClient, getAdminDb } from "@/db/client";
import { otpVerifications } from "@/db/schema";
import { generateNumericOtp, hmacSha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import type { OtpChannel, OtpPurpose } from "./otp-providers/types";
import { resendEmailOtpProvider, smtpEmailOtpProvider } from "./otp-providers/email-resend";
import {
  assertMobileOtpEnabled,
  fast2SmsOtpProvider,
  isMobileOtpEnabled,
  msg91SmsOtpProvider,
} from "./otp-providers/mobile-sms";

export type { OtpChannel, OtpPurpose } from "./otp-providers/types";
export { isMobileOtpEnabled } from "./otp-providers/mobile-sms";

export const OTP_TTL_MINUTES = 5;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_HOURLY_CAP = 8;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeAndValidateOtpTarget(
  purpose: OtpPurpose,
  rawTarget: string
): { channel: OtpChannel; target: string } {
  const trimmed = rawTarget.trim();

  if (purpose === "MOBILE_LOGIN") {
    assertMobileOtpEnabled();
    return { channel: "mobile", target: normalizePhoneE164(trimmed) };
  }

  // All current active purposes require Email OTP unless Mobile OTP is explicitly enabled later.
  if (trimmed.includes("@")) {
    const email = trimmed.toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      throw new AppError("VALIDATION_ERROR", "Enter a valid email address", 422);
    }
    return { channel: "email", target: email };
  }

  if (!isMobileOtpEnabled()) {
    throw new AppError(
      "FEATURE_NOT_ENABLED",
      "Mobile number OTP verification is currently disabled. Please enter a valid email address for Email OTP.",
      403
    );
  }

  return { channel: "mobile", target: normalizePhoneE164(trimmed) };
}

export async function issueOtp(
  purpose: OtpPurpose,
  rawTarget: string,
  options?: { organizationId?: string; organizationName?: string }
): Promise<{
  target: string;
  channel: OtpChannel;
  expiresAt: Date;
  cooldownSeconds: number;
  devCode?: string;
}> {
  const db = getAdminDb();
  const env = getEnv();
  const cooldownSeconds = env.OTP_COOLDOWN_SECONDS;
  const { channel, target: normalizedTarget } = normalizeAndValidateOtpTarget(purpose, rawTarget);

  if (
    env.NODE_ENV === "production" &&
    env.OTP_PROVIDER === "console" &&
    env.ALLOW_CONSOLE_OTP_IN_PROD !== "true" &&
    !env.RESEND_API_KEY
  ) {
    throw new AppError(
      "GATEWAY_UNCONFIGURED",
      "Production Email OTP delivery requires RESEND_API_KEY (or SMTP configuration)",
      503
    );
  }

  // Per-target cooldown: 30-60 seconds (default 45s)
  const now = new Date();
  const recentCutoff = new Date(now.getTime() - cooldownSeconds * 1000);
  const [recent] = await db
    .select({ id: otpVerifications.id, createdAt: otpVerifications.createdAt })
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.targetValue, normalizedTarget),
        eq(otpVerifications.purpose, purpose),
        gt(otpVerifications.createdAt, recentCutoff)
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (recent) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((recent.createdAt.getTime() + cooldownSeconds * 1000 - now.getTime()) / 1000)
    );
    throw new AppError(
      "RATE_LIMITED",
      `Please wait ${retryAfterSeconds} seconds before requesting another OTP`,
      429,
      { retryAfterSeconds, cooldownSeconds }
    );
  }

  const hourCutoff = new Date(now.getTime() - 60 * 60 * 1000);
  const hourly = await db
    .select({ id: otpVerifications.id })
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.targetValue, normalizedTarget),
        eq(otpVerifications.purpose, purpose),
        gt(otpVerifications.createdAt, hourCutoff)
      )
    )
    .limit(OTP_HOURLY_CAP);
  if (hourly.length >= OTP_HOURLY_CAP) {
    throw new AppError("RATE_LIMITED", "Hourly OTP limit reached. Please try again later.", 429);
  }

  // Invalidate prior active unverified OTPs so only the latest 6-digit OTP is valid
  await db
    .update(otpVerifications)
    .set({ expiresAt: now })
    .where(
      and(
        eq(otpVerifications.targetValue, normalizedTarget),
        eq(otpVerifications.purpose, purpose),
        isNull(otpVerifications.verifiedAt),
        gt(otpVerifications.expiresAt, now)
      )
    );

  const code = generateNumericOtp(6);
  const otpHash = hmacSha256Hex(env.OTP_HMAC_SECRET, `${purpose}:${normalizedTarget}:${code}`);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60 * 1000);

  await db.insert(otpVerifications).values({
    organizationId: options?.organizationId ?? null,
    channel,
    purpose,
    targetValue: normalizedTarget,
    otpHash,
    maxAttempts: OTP_MAX_ATTEMPTS,
    expiresAt,
  });

  if (channel === "email") {
    if (env.OTP_PROVIDER === "smtp") {
      await smtpEmailOtpProvider.sendOtp({
        channel,
        to: normalizedTarget,
        code,
        purpose,
        expiresInMinutes: OTP_TTL_MINUTES,
        organizationName: options?.organizationName,
      });
    } else if (
      env.OTP_PROVIDER === "resend" ||
      (Boolean(env.RESEND_API_KEY) && env.OTP_PROVIDER !== "console") ||
      (env.NODE_ENV === "production" && env.ALLOW_CONSOLE_OTP_IN_PROD !== "true")
    ) {
      await resendEmailOtpProvider.sendOtp({
        channel,
        to: normalizedTarget,
        code,
        purpose,
        expiresInMinutes: OTP_TTL_MINUTES,
        organizationName: options?.organizationName,
      });
    } else {
      console.info(`[OTP:EMAIL_CONSOLE] purpose=${purpose} target=${normalizedTarget} code=${code}`);
    }
  } else {
    // Future modular Mobile SMS path (unreachable when ENABLE_MOBILE_OTP=false)
    if (env.OTP_PROVIDER === "fast2sms") {
      await fast2SmsOtpProvider.sendOtp({
        channel,
        to: normalizedTarget,
        code,
        purpose,
        expiresInMinutes: OTP_TTL_MINUTES,
        organizationName: options?.organizationName,
      });
    } else if (env.OTP_PROVIDER === "msg91") {
      await msg91SmsOtpProvider.sendOtp({
        channel,
        to: normalizedTarget,
        code,
        purpose,
        expiresInMinutes: OTP_TTL_MINUTES,
        organizationName: options?.organizationName,
      });
    } else if (env.NODE_ENV !== "production") {
      console.info(`[OTP:SMS_CONSOLE] purpose=${purpose} target=${normalizedTarget} code=${code}`);
    }
  }

  const returnDevCode =
    env.NODE_ENV !== "production" && env.OTP_PROVIDER === "console" && !env.RESEND_API_KEY
      ? code
      : undefined;

  return {
    target: normalizedTarget,
    channel,
    expiresAt,
    cooldownSeconds,
    devCode: returnDevCode,
  };
}

export async function verifyOtpCode(
  purpose: OtpPurpose,
  rawTarget: string,
  code: string
): Promise<{ target: string; verificationProof: string }> {
  const db = getAdminDb();
  const env = getEnv();
  const { target: normalizedTarget } = normalizeAndValidateOtpTarget(purpose, rawTarget);
  const now = new Date();

  const [record] = await db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.targetValue, normalizedTarget),
        eq(otpVerifications.purpose, purpose),
        isNull(otpVerifications.verifiedAt)
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (!record) {
    throw new AppError("VALIDATION_ERROR", "OTP not found. Please request a new 6-digit OTP.", 400);
  }

  if (record.attempts >= record.maxAttempts) {
    throw new AppError(
      "RATE_LIMITED",
      "Maximum 5 incorrect OTP attempts exceeded. Please request a new OTP.",
      429
    );
  }

  if (record.expiresAt <= now) {
    throw new AppError(
      "VALIDATION_ERROR",
      "OTP expired (valid for 5 minutes). Please request a new OTP.",
      400
    );
  }

  const candidateHash = hmacSha256Hex(env.OTP_HMAC_SECRET, `${purpose}:${normalizedTarget}:${code}`);
  const matches = timingSafeEqualHex(record.otpHash, candidateHash);

  if (!matches) {
    const nextAttempts = record.attempts + 1;
    await db
      .update(otpVerifications)
      .set({ attempts: nextAttempts })
      .where(eq(otpVerifications.id, record.id));
    const remaining = Math.max(0, record.maxAttempts - nextAttempts);
    if (remaining === 0) {
      throw new AppError(
        "RATE_LIMITED",
        "Incorrect OTP. Maximum 5 attempts reached — please request a new OTP.",
        429,
        { attemptsRemaining: 0 }
      );
    }
    throw new AppError(
      "VALIDATION_ERROR",
      `Invalid OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      400,
      { attemptsRemaining: remaining }
    );
  }

  const proofJti = crypto.randomUUID();
  await db
    .update(otpVerifications)
    .set({ verifiedAt: now, proofJti })
    .where(eq(otpVerifications.id, record.id));

  // Single-use signed short-lived verification proof (valid for 15 minutes)
  const exp = Date.now() + 15 * 60 * 1000;
  const payload = `${purpose}|${normalizedTarget}|${exp}|${proofJti}`;
  const sig = hmacSha256Hex(env.OTP_HMAC_SECRET, payload);
  return {
    target: normalizedTarget,
    verificationProof: Buffer.from(`${payload}|${sig}`, "utf8").toString("base64url"),
  };
}

export function validateOtpProof(purpose: OtpPurpose, normalizedTarget: string, proof: string): boolean {
  try {
    const decoded = Buffer.from(proof, "base64url").toString("utf8");
    const parts = decoded.split("|");
    if (parts.length !== 5) return false;
    const [pPurpose, pTarget, pExpStr, pJti, pSig] = parts;
    if (pPurpose !== purpose || pTarget !== normalizedTarget || !pJti) return false;
    const exp = Number(pExpStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return false;
    const expectedSig = hmacSha256Hex(
      getEnv().OTP_HMAC_SECRET,
      `${pPurpose}|${pTarget}|${pExpStr}|${pJti}`
    );
    return timingSafeEqualHex(pSig, expectedSig);
  } catch {
    return false;
  }
}

export async function consumeOtpProof(
  purpose: OtpPurpose,
  rawTarget: string,
  proof: string,
  dbOrTx?: DbClient
): Promise<boolean> {
  const normalizedTarget = rawTarget.includes("@")
    ? rawTarget.trim().toLowerCase()
    : normalizePhoneE164(rawTarget);
  if (!validateOtpProof(purpose, normalizedTarget, proof)) return false;
  const decoded = Buffer.from(proof, "base64url").toString("utf8");
  const [, , , jti] = decoded.split("|");
  const db = dbOrTx ?? getAdminDb();

  const updated = await db
    .update(otpVerifications)
    .set({ proofConsumedAt: new Date() })
    .where(
      and(
        eq(otpVerifications.proofJti, jti),
        eq(otpVerifications.purpose, purpose),
        eq(otpVerifications.targetValue, normalizedTarget),
        isNull(otpVerifications.proofConsumedAt)
      )
    )
    .returning({ id: otpVerifications.id });

  return updated.length === 1;
}
