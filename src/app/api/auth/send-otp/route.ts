import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { organizations, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { issueOtp } from "@/server/auth/otp";
import { enforceRateLimit, getClientIp } from "@/server/security/rate-limit";

const sendOtpSchema = z.object({
  purpose: z.enum([
    "MEMBER_REGISTRATION",
    "ORG_REGISTRATION",
    "EMAIL_LOGIN",
    "EMAIL_VERIFY",
    "PASSWORD_RESET",
    "MOBILE_LOGIN",
  ]),
  target: z.string().min(3),
  organizationSlug: z.string().trim().min(1).max(100).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    await enforceRateLimit({
      key: `send_otp:ip:${clientIp}`,
      maxHits: 15,
      windowSeconds: 900,
      message: "Too many OTP requests from this IP. Please try again later.",
    });
    const body = sendOtpSchema.parse(await req.json());

    let organizationId: string | undefined;
    let organizationName: string | undefined;

    if (body.purpose === "MEMBER_REGISTRATION" && body.organizationSlug) {
      const db = getAdminDb();
      const [org] = await db
        .select({
          id: organizations.id,
          name: organizations.name,
          status: organizations.status,
          isPublicListed: organizations.isPublicListed,
        })
        .from(organizations)
        .where(eq(organizations.slug, body.organizationSlug))
        .limit(1);

      if (!org || !org.isPublicListed || !["ACTIVE", "TRIALING"].includes(org.status)) {
        throw new AppError("NOT_FOUND", "Library not found or registration unavailable", 404);
      }

      organizationId = org.id;
      organizationName = org.name;

      const normalizedEmail = body.target.trim().toLowerCase();
      if (normalizedEmail.includes("@")) {
        const dup = await withTenant(org.id, (tx) =>
          tx
            .select({ id: students.id })
            .from(students)
            .where(
              and(
                eq(students.organizationId, org.id),
                sql`lower(${students.email}) = ${normalizedEmail}`,
                isNull(students.deletedAt)
              )
            )
            .limit(1)
        );
        if (dup.length > 0) {
          throw new AppError(
            "DUPLICATE_RECORD",
            "This email address is already registered in this library. Please sign in instead.",
            409
          );
        }
      }
    }

    const result = await issueOtp(body.purpose, body.target, {
      organizationId,
      organizationName,
    });

    return ok({
      target: result.target,
      channel: result.channel,
      expiresAt: result.expiresAt.toISOString(),
      cooldownSeconds: result.cooldownSeconds,
      ...(result.devCode ? { devOtp: result.devCode } : {}),
    });
  } catch (error) {
    return fail(error);
  }
}
