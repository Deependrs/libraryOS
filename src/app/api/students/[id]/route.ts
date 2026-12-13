import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq, isNull } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  students,
  memberships,
  payments,
  seatAssignments,
  seats,
  notificationPreferences,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { requireTenantContext } from "@/server/auth/session";
import { assertAndIncrementQuota, decrementQuota } from "@/server/entitlements/engine";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "students:read" });

    const data = await withTenant(ctx.organizationId, async (tx) => {
      const [student] = await tx
        .select()
        .from(students)
        .where(
          and(
            eq(students.id, id),
            eq(students.organizationId, ctx.organizationId),
            isNull(students.deletedAt)
          )
        )
        .limit(1);

      if (!student) throw new AppError("NOT_FOUND", "Student not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(student.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      const membershipHistory = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.organizationId, ctx.organizationId), eq(memberships.studentId, id)))
        .orderBy(desc(memberships.createdAt));

      const paymentHistory = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.organizationId, ctx.organizationId), eq(payments.studentId, id)))
        .orderBy(desc(payments.paidAt));

      const activeSeat = await tx
        .select({
          assignment: seatAssignments,
          seatNumber: seats.seatNumber,
          floorZone: seats.floorZone,
        })
        .from(seatAssignments)
        .innerJoin(seats, eq(seatAssignments.seatId, seats.id))
        .where(
          and(
            eq(seatAssignments.organizationId, ctx.organizationId),
            eq(seatAssignments.studentId, id),
            eq(seatAssignments.status, "ACTIVE")
          )
        )
        .limit(1);

      const [notifPref] = await tx
        .select()
        .from(notificationPreferences)
        .where(
          and(
            eq(notificationPreferences.organizationId, ctx.organizationId),
            eq(notificationPreferences.studentId, id)
          )
        )
        .limit(1);

      const outstandingDuesPaise = membershipHistory.reduce(
        (acc, m) =>
          m.status !== "CANCELLED"
            ? acc + Math.max(0, m.netPayablePaise - m.amountPaidPaise)
            : acc,
        0
      );

      return {
        student,
        membershipHistory,
        paymentHistory,
        activeSeat: activeSeat[0] ?? null,
        notificationPreferences: notifPref ?? null,
        outstandingDuesPaise,
      };
    });

    return ok(data);
  } catch (error) {
    return fail(error);
  }
}

const patchStudentSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  mobile: z.string().min(10).optional(),
  whatsappMobile: z.string().min(10).nullable().optional(),
  email: z.string().email().nullable().optional(),
  branchId: z.string().uuid().optional(),
  status: z.enum(["ACTIVE", "EXPIRED", "INACTIVE", "ARCHIVED"]).optional(),
  notes: z.string().max(1000).nullable().optional(),
  whatsappOptIn: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "students:write" });
    const body = patchStudentSchema.parse(await req.json());

    if (body.branchId && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(body.branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized target branch", 403);
    }

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, id), eq(students.organizationId, ctx.organizationId)))
        .limit(1);

      if (!existing) throw new AppError("NOT_FOUND", "Student not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(existing.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      // Adjust active_students quota if transitioning to/from ACTIVE
      if (body.status && body.status !== existing.status) {
        if (existing.status === "ACTIVE" && body.status !== "ACTIVE") {
          await decrementQuota(tx, ctx.organizationId, "active_students", 1);
        } else if (existing.status !== "ACTIVE" && body.status === "ACTIVE") {
          await assertAndIncrementQuota(tx, ctx.organizationId, "active_students", 1);
        }
      }

      const [row] = await tx
        .update(students)
        .set({
          ...(body.fullName !== undefined ? { fullName: body.fullName.trim() } : {}),
          ...(body.mobile !== undefined ? { mobileE164: normalizePhoneE164(body.mobile) } : {}),
          ...(body.whatsappMobile !== undefined
            ? { whatsappE164: body.whatsappMobile ? normalizePhoneE164(body.whatsappMobile) : null }
            : {}),
          ...(body.email !== undefined
            ? { email: body.email ? body.email.trim().toLowerCase() : null }
            : {}),
          ...(body.branchId !== undefined ? { branchId: body.branchId } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          updatedAt: new Date(),
        })
        .where(eq(students.id, id))
        .returning();

      if (body.whatsappOptIn !== undefined) {
        await tx
          .insert(notificationPreferences)
          .values({
            organizationId: ctx.organizationId,
            studentId: id,
            whatsappOptIn: body.whatsappOptIn,
            consentCapturedAt: body.whatsappOptIn ? new Date() : null,
            optedOutAt: body.whatsappOptIn ? null : new Date(),
          })
          .onConflictDoUpdate({
            target: [notificationPreferences.organizationId, notificationPreferences.studentId],
            set: {
              whatsappOptIn: body.whatsappOptIn,
              ...(body.whatsappOptIn
                ? { consentCapturedAt: new Date(), optedOutAt: null }
                : { optedOutAt: new Date() }),
            },
          });
      }

      return row;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: body.branchId ? "student.transferred_or_updated" : "student.updated",
      entityType: "student",
      entityId: id,
    });

    return ok({ student: updated });
  } catch (error) {
    return fail(error);
  }
}
