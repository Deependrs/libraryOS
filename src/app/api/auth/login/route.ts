import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { users, organizations, platformAdmins } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { verifyPassword } from "@/lib/crypto";
import { normalizePhoneE164 } from "@/lib/phone";
import { consumeOtpProof, isMobileOtpEnabled } from "@/server/auth/otp";
import { enforceRateLimit, getClientIp } from "@/server/security/rate-limit";

const DUMMY_ARGON2_HASH =
  "$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
import {
  ADMIN_SESSION_COOKIE_NAME,
  createPlatformAdminSession,
  createTenantSession,
  setSessionCookie,
} from "@/server/auth/session";

const loginSchema = z.object({
  identifier: z.string().min(3),
  password: z.string().min(1).optional(),
  otpProof: z.string().min(10).optional(),
  organizationSlug: z.string().optional(),
  portal: z.enum(["tenant", "admin"]).default("tenant"),
});

export async function POST(req: NextRequest) {
  try {
    const body = loginSchema.parse(await req.json());
    const db = getAdminDb();
    const clientIp = getClientIp(req);
    await enforceRateLimit({
      key: `login:${body.portal}:${clientIp}`,
      maxHits: 30,
      windowSeconds: 300,
      message: "Too many login attempts. Please wait 5 minutes.",
    });
    const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const userAgent = req.headers.get("user-agent");

    if (body.portal === "admin") {
      if (!body.password) {
        throw new AppError("VALIDATION_ERROR", "Password is required for admin login", 400);
      }
      const email = body.identifier.trim().toLowerCase();
      const [admin] = await db
        .select()
        .from(platformAdmins)
        .where(eq(platformAdmins.email, email))
        .limit(1);

      if (!admin || !admin.isActive || !(await verifyPassword(admin.passwordHash, body.password))) {
        throw new AppError("UNAUTHORIZED", "Invalid admin credentials", 401);
      }

      const sess = await createPlatformAdminSession({ adminId: admin.id, ipAddress, userAgent });
      await setSessionCookie(sess.rawToken, sess.expiresAt, ADMIN_SESSION_COOKIE_NAME);
      await db
        .update(platformAdmins)
        .set({ lastLoginAt: new Date() })
        .where(eq(platformAdmins.id, admin.id));

      return ok({
        actorType: "PLATFORM_ADMIN",
        admin: { id: admin.id, email: admin.email, fullName: admin.fullName, role: admin.role },
      });
    }

    // Tenant login via email/mobile + password OR mobile + otpProof
    const isEmail = body.identifier.includes("@");
    const normalizedTarget = isEmail
      ? body.identifier.trim().toLowerCase()
      : normalizePhoneE164(body.identifier);

    if (!body.password && !body.otpProof) {
      throw new AppError("VALIDATION_ERROR", "Password or OTP verification is required", 400);
    }

    if (body.otpProof) {
      if (isEmail) {
        if (!(await consumeOtpProof("EMAIL_LOGIN", normalizedTarget, body.otpProof))) {
          throw new AppError("UNAUTHORIZED", "Email OTP verification expired or invalid", 401);
        }
      } else {
        if (!isMobileOtpEnabled()) {
          throw new AppError(
            "FEATURE_NOT_ENABLED",
            "Mobile OTP login is disabled. Please sign in with Email OTP or Password.",
            403
          );
        }
        if (!(await consumeOtpProof("MOBILE_LOGIN", normalizedTarget, body.otpProof))) {
          throw new AppError("UNAUTHORIZED", "OTP verification expired or invalid", 401);
        }
      }
    }

    const candidates = await db
      .select({
        user: users,
        org: organizations,
      })
      .from(users)
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .where(
        and(
          isEmail ? eq(users.email, normalizedTarget) : eq(users.mobileE164, normalizedTarget),
          body.organizationSlug ? eq(organizations.slug, body.organizationSlug) : undefined
        )
      );

    if (candidates.length === 0 && body.password) {
      await verifyPassword(DUMMY_ARGON2_HASH, body.password).catch(() => false);
    }

    const matching: typeof candidates = [];
    for (const c of candidates) {
      if (!c.user.isActive) continue;
      if (body.otpProof) {
        matching.push(c);
      } else if (body.password && (await verifyPassword(c.user.passwordHash, body.password))) {
        matching.push(c);
      }
    }

    if (matching.length === 0) {
      throw new AppError("UNAUTHORIZED", "Invalid credentials", 401);
    }

    if (matching.length > 1) {
      return ok({
        requiresOrgSelection: true,
        organizations: matching.map((m) => ({
          id: m.org.id,
          slug: m.org.slug,
          name: m.org.name,
        })),
      });
    }

    const chosen = matching[0];
    const sess = await createTenantSession({
      userId: chosen.user.id,
      organizationId: chosen.org.id,
      ipAddress,
      userAgent,
    });
    await setSessionCookie(sess.rawToken, sess.expiresAt);
    await db
      .update(users)
      .set({
        lastLoginAt: new Date(),
        ...(body.otpProof && !chosen.user.mobileVerifiedAt ? { mobileVerifiedAt: new Date() } : {}),
      })
      .where(eq(users.id, chosen.user.id));

    return ok({
      actorType: "TENANT_USER",
      user: {
        id: chosen.user.id,
        fullName: chosen.user.fullName,
        email: chosen.user.email,
        preferredLanguage: chosen.user.preferredLanguage,
      },
      organization: {
        id: chosen.org.id,
        slug: chosen.org.slug,
        name: chosen.org.name,
        status: chosen.org.status,
      },
    });
  } catch (error) {
    return fail(error);
  }
}
