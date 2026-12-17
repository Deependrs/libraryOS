import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { organizations, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { enforceRateLimit, getClientIp } from "@/server/security/rate-limit";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const clientIp = getClientIp(req);
    await enforceRateLimit({
      key: `check_email:${slug}:${clientIp}`,
      maxHits: 20,
      windowSeconds: 300,
    });
    const body = schema.parse(await req.json());
    const normalizedEmail = body.email.trim().toLowerCase();
    const db = getAdminDb();

    const [org] = await db
      .select({
        id: organizations.id,
        status: organizations.status,
        isPublicListed: organizations.isPublicListed,
      })
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    if (!org || !org.isPublicListed || !["ACTIVE", "TRIALING"].includes(org.status)) {
      throw new AppError("NOT_FOUND", "Library not found", 404);
    }

    const existing = await withTenant(org.id, (tx) =>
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

    return ok({
      exists: existing.length > 0,
      message:
        existing.length > 0
          ? "An account with this email already exists in this library. Please sign in instead."
          : "Email address is available for registration.",
    });
  } catch (error) {
    return fail(error);
  }
}
