import { NextRequest } from "next/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  cashPaymentRequests,
  memberships,
  paymentOrders,
  seatAssignments,
  seatHolds,
  students,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { todayIST } from "@/lib/timing";
import { requireTenantContext } from "@/server/auth/session";
import { decrementQuota } from "@/server/entitlements/engine";
import { releaseSeatTransactional } from "@/server/seats/service";
import { recordAuditLog } from "@/server/audit/logger";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "students:write" });
    const todayStr = todayIST();
    const now = new Date();

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(students)
        .where(
          and(
            eq(students.id, id),
            eq(students.organizationId, ctx.organizationId),
            isNull(students.deletedAt)
          )
        )
        .for("update")
        .limit(1);

      if (!existing) throw new AppError("NOT_FOUND", "Student not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(existing.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      // 1. Free any active physical seats and holds held by this student
      const activeSeats = await tx
        .select({ seatId: seatAssignments.seatId })
        .from(seatAssignments)
        .where(
          and(
            eq(seatAssignments.organizationId, ctx.organizationId),
            eq(seatAssignments.studentId, id),
            eq(seatAssignments.status, "ACTIVE")
          )
        );

      for (const s of activeSeats) {
        await releaseSeatTransactional(tx, {
          organizationId: ctx.organizationId,
          branchId: existing.branchId,
          seatId: s.seatId,
          studentId: id,
          assignmentStatus: "RELEASED",
        });
      }

      await tx
        .update(seatHolds)
        .set({ status: "RELEASED" })
        .where(
          and(
            eq(seatHolds.organizationId, ctx.organizationId),
            eq(seatHolds.studentId, id),
            eq(seatHolds.status, "ACTIVE")
          )
        );

      // 2. Cancel open cash/payment orders & open memberships so student cannot auto-reactivate
      await tx
        .update(cashPaymentRequests)
        .set({ status: "CASH_EXPIRED", updatedAt: now })
        .where(
          and(
            eq(cashPaymentRequests.organizationId, ctx.organizationId),
            eq(cashPaymentRequests.studentId, id),
            inArray(cashPaymentRequests.status, ["CASH_PENDING", "CASH_UNDER_VERIFICATION"])
          )
        );

      await tx
        .update(paymentOrders)
        .set({ status: "EXPIRED", updatedAt: now })
        .where(
          and(
            eq(paymentOrders.organizationId, ctx.organizationId),
            eq(paymentOrders.studentId, id),
            inArray(paymentOrders.status, ["CREATED", "PENDING"])
          )
        );

      await tx
        .update(memberships)
        .set({ status: "CANCELLED", updatedAt: now })
        .where(
          and(
            eq(memberships.organizationId, ctx.organizationId),
            eq(memberships.studentId, id),
            inArray(memberships.status, ["ACTIVE", "EXPIRED", "PENDING_PAYMENT"])
          )
        );

      // 3. Preserve student record & payment history, only set status INACTIVE & free active slot
      if (existing.status === "ACTIVE") {
        await decrementQuota(tx, ctx.organizationId, "active_students", 1);
      }

      const vacateNote = `[Seat Vacated - Overdue Unpaid ${todayStr}]`;
      const nextNotes = existing.notes?.includes("Seat Vacated")
        ? existing.notes
        : [existing.notes, vacateNote].filter(Boolean).join(" • ");

      const [updatedStudent] = await tx
        .update(students)
        .set({
          status: "INACTIVE",
          notes: nextNotes,
          updatedAt: now,
        })
        .where(eq(students.id, id))
        .returning({
          id: students.id,
          studentCode: students.studentCode,
          fullName: students.fullName,
          status: students.status,
        });

      return {
        student: updatedStudent,
        releasedSeatsCount: activeSeats.length,
      };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "student.overdue_vacated",
      entityType: "student",
      entityId: id,
      metadata: { releasedSeatsCount: result.releasedSeatsCount },
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
