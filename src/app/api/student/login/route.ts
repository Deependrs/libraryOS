import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { students, organizations } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { verifyPassword } from "@/lib/crypto";
import { normalizePhoneE164 } from "@/lib/phone";
import { enforceRateLimit, getClientIp } from "@/server/security/rate-limit";

const DUMMY_ARGON2_HASH =
  "$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
import {
  createStudentSession,
  setSessionCookie,
  STUDENT_SESSION_COOKIE_NAME,
} from "@/server/auth/session";

const studentLoginSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    mobile: z.string().trim().min(3).optional(),
    password: z.string().min(1),
    organizationSlug: z.string().optional(),
  })
  .refine((v) => Boolean(v.identifier || v.mobile), {
    message: "Registered mobile or email is required",
  });

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    await enforceRateLimit({
      key: `student_login:ip:${clientIp}`,
      maxHits: 25,
      windowSeconds: 300,
      message: "Too many student login attempts. Please wait 5 minutes.",
    });
    const body = studentLoginSchema.parse(await req.json());
    const rawIdentifier = (body.identifier || body.mobile || "").trim();
    const isEmail = rawIdentifier.includes("@");
    const emailNormalized = isEmail ? rawIdentifier.toLowerCase() : null;
    const mobileE164 = isEmail ? null : normalizePhoneE164(rawIdentifier);
    const db = getAdminDb();

    const rows = await db
      .select({
        student: students,
        org: organizations,
      })
      .from(students)
      .innerJoin(organizations, eq(students.organizationId, organizations.id))
      .where(
        and(
          isEmail
            ? sql`lower(${students.email}) = ${emailNormalized!}`
            : eq(students.mobileE164, mobileE164!),
          isNull(students.deletedAt),
          body.organizationSlug ? eq(organizations.slug, body.organizationSlug) : undefined
        )
      )
      .limit(10);

    if (rows.length === 0) {
      await verifyPassword(DUMMY_ARGON2_HASH, body.password).catch(() => false);
    }

    const matched: typeof rows = [];
    for (const r of rows) {
      if (r.student.passwordHash && (await verifyPassword(r.student.passwordHash, body.password))) {
        matched.push(r);
      }
    }

    if (matched.length === 0) {
      throw new AppError("UNAUTHORIZED", "Invalid student mobile or password", 401);
    }

    if (matched.length > 1) {
      return ok({
        requiresOrgSelection: true,
        libraries: matched.map((m) => ({
          slug: m.org.slug,
          name: m.org.name,
          city: m.org.city,
        })),
      });
    }

    const chosen = matched[0];
    if (chosen.org.status === "SUSPENDED") {
      throw new AppError("ORG_SUSPENDED", "This library is currently suspended", 403);
    }

    const sess = await createStudentSession({
      studentId: chosen.student.id,
      organizationId: chosen.org.id,
      ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: req.headers.get("user-agent"),
    });
    await setSessionCookie(sess.rawToken, sess.expiresAt, STUDENT_SESSION_COOKIE_NAME);

    return ok({
      student: {
        id: chosen.student.id,
        studentCode: chosen.student.studentCode,
        fullName: chosen.student.fullName,
      },
      library: {
        name: chosen.org.name,
        slug: chosen.org.slug,
      },
    });
  } catch (error) {
    return fail(error);
  }
}
