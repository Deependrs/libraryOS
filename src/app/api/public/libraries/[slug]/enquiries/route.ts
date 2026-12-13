import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { branches, enquiries, organizations } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { recordAuditLog } from "@/server/audit/logger";

const createEnquirySchema = z.object({
  branchId: z.string().uuid(),
  fullName: z.string().trim().min(2).max(120),
  mobile: z.string().min(10),
  email: z.string().email().optional().or(z.literal("")),
  preferredTiming: z.string().trim().min(2).max(80).default("Morning"),
  preferredShift: z.enum(["FULL_TIME", "HALF_TIME", "MORNING", "EVENING", "NIGHT"]).default("FULL_TIME"),
  seatPreference: z.enum(["RESERVED", "NON_RESERVED"]).default("NON_RESERVED"),
  membershipPlanId: z.string().uuid().optional().nullable(),
  notes: z.string().max(400).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const body = createEnquirySchema.parse(await req.json());
    const mobileE164 = normalizePhoneE164(body.mobile);
    const db = getAdminDb();

    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    if (!org || !org.isPublicListed || !["ACTIVE", "TRIALING"].includes(org.status)) {
      throw new AppError("NOT_FOUND", "Library not found or unavailable", 404);
    }

    const now = new Date();
    const visitDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
    const visitTime = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(now);

    const enquiry = await withTenant(org.id, async (tx) => {
      const [branch] = await tx
        .select()
        .from(branches)
        .where(and(eq(branches.id, body.branchId), eq(branches.organizationId, org.id)))
        .limit(1);
      if (!branch) throw new AppError("NOT_FOUND", "Branch not found", 404);

      const [row] = await tx
        .insert(enquiries)
        .values({
          organizationId: org.id,
          branchId: branch.id,
          fullName: body.fullName,
          mobileE164,
          email: body.email?.trim() || null,
          preferredTiming: body.preferredTiming,
          preferredShift: body.preferredShift,
          seatPreference: body.seatPreference,
          visitDate,
          visitTime,
          membershipPlanId: body.membershipPlanId ?? null,
          status: "PENDING",
          notes: body.notes?.trim() || null,
        })
        .returning();

      return { ...row, branchName: branch.name };
    });

    await recordAuditLog({
      organizationId: org.id,
      actorType: "SYSTEM_JOB",
      action: "enquiry.created",
      entityType: "enquiry",
      entityId: enquiry.id,
      metadata: { branchId: enquiry.branchId, visitDate, visitTime },
    });

    return ok({ enquiry }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
