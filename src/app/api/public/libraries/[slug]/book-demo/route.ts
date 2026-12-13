import { NextRequest } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { branches, demoBookings, organizations } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { recordAuditLog } from "@/server/audit/logger";

const bookDemoSchema = z.object({
  branchId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  mobile: z.string().min(10),
  email: z.string().email().optional().or(z.literal("")),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferredSlot: z.enum(["MORNING", "AFTERNOON", "EVENING", "FULL_DAY"]).default("MORNING"),
  notes: z.string().max(400).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const body = bookDemoSchema.parse(await req.json());
    const mobileE164 = normalizePhoneE164(body.mobile);
    const db = getAdminDb();

    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    if (!org || !org.isPublicListed || !["ACTIVE", "TRIALING"].includes(org.status)) {
      throw new AppError("NOT_FOUND", "Library not found or not publicly listed", 404);
    }

    const booking = await withTenant(org.id, async (tx) => {
      const [branch] = await tx
        .select()
        .from(branches)
        .where(
          and(
            eq(branches.id, body.branchId),
            eq(branches.organizationId, org.id),
            eq(branches.status, "ACTIVE")
          )
        )
        .limit(1);

      if (!branch) {
        throw new AppError("NOT_FOUND", "Selected library branch not found", 404);
      }

      if (!branch.demoEnabled) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Demo pass is not enabled for this library branch",
          400
        );
      }

      const randomCode = crypto.randomBytes(3).toString("hex").toUpperCase();
      const bookingCode = `DEMO-${randomCode}`;

      const [created] = await tx
        .insert(demoBookings)
        .values({
          organizationId: org.id,
          branchId: branch.id,
          bookingCode,
          fullName: body.fullName.trim(),
          mobileE164,
          email: body.email?.trim() || null,
          preferredDate: body.preferredDate,
          preferredSlot: body.preferredSlot,
          isFreeSnapshot: branch.demoIsFree,
          feePaiseSnapshot: branch.demoIsFree ? 0 : Number(branch.demoFeePaise ?? 0),
          durationDaysSnapshot: branch.demoDurationDays,
          notes: body.notes?.trim() || null,
          status: "PENDING",
        })
        .returning();

      return {
        ...created,
        feePaiseSnapshot: Number(created.feePaiseSnapshot ?? 0),
        libraryName: org.name,
        branchName: branch.name,
        branchAddress: `${branch.addressLine}, ${branch.city} - ${branch.pinCode}`,
      };
    });

    await recordAuditLog({
      organizationId: org.id,
      actorType: "SYSTEM_JOB",
      action: "demo_booking.created",
      entityType: "demo_booking",
      entityId: booking.id,
      metadata: {
        branchId: booking.branchId,
        bookingCode: booking.bookingCode,
        isFree: booking.isFreeSnapshot,
        feePaise: booking.feePaiseSnapshot,
      },
    });

    return ok({ booking }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
