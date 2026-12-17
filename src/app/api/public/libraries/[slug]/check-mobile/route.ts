import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { organizations, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { enforceRateLimit, getClientIp } from "@/server/security/rate-limit";

const schema = z.object({
  mobile: z.string().min(10),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const clientIp = getClientIp(req);
    await enforceRateLimit({
      key: `check_mobile:${slug}:${clientIp}`,
      maxHits: 20,
      windowSeconds: 300,
    });
    const body = schema.parse(await req.json());
    const mobileE164 = normalizePhoneE164(body.mobile);
    const db = getAdminDb();

    const [org] = await db
      .select({ id: organizations.id, status: organizations.status, isPublicListed: organizations.isPublicListed })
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
            eq(students.mobileE164, mobileE164),
            isNull(students.deletedAt)
          )
        )
        .limit(1)
    );

    return ok({
      exists: existing.length > 0,
      message:
        existing.length > 0
          ? "An account with this mobile number already exists. Please sign in to manage or pay."
          : "Mobile number is available for new admission.",
    });
  } catch (error) {
    return fail(error);
  }
}
