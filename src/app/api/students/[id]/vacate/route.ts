import { NextRequest } from "next/server";
import { and, eq, inArray, isNull, lte, ne, or } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { memberships, seatAssignments, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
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
    const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
      new Date()
    );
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
        .limit(1);

      if (!existing) throw new AppError("NOT_FOUND", "Student not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(existing.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      // 1. Free any active physical seats held by this student (keep assignment history)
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
          seatId: s.seatId,
          assignmentStatus: "RELEASED",
        });
      }

      // 2. Cancel due/overdue unpaid memberships so student moves out of active/overdue queue
      await tx
        .update(memberships)
        .set({ status: "CANCELLED", updatedAt: now })
        .where(
          and(
            eq(memberships.organizationId, ctx.organizationId),
            eq(memberships.studentId, id),
            inArray(memberships.status, ["ACTIVE", "EXPIRED", "PENDING_PAYMENT"]),
            or(lte(memberships.endDate, todayStr), ne(memberships.paymentStatus, "PAID"))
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
