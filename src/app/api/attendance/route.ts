import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq, isNull } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { attendance, seatAssignments, students, seats } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";
import { allocateSeatTransactional, releaseSeatTransactional } from "@/server/seats/service";

export async function GET(req: NextRequest) {
  try {
    const branchId = req.nextUrl.searchParams.get("branchId");
    if (!branchId) throw new AppError("VALIDATION_ERROR", "branchId is required", 400);
    const ctx = await requireTenantContext({ permission: "seats:read", branchId });

    const rows = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select({
          id: attendance.id,
          studentId: attendance.studentId,
          studentName: students.fullName,
          studentCode: students.studentCode,
          seatId: attendance.seatId,
          seatNumber: seats.seatNumber,
          checkInAt: attendance.checkInAt,
          checkOutAt: attendance.checkOutAt,
        })
        .from(attendance)
        .innerJoin(students, eq(attendance.studentId, students.id))
        .leftJoin(seats, eq(attendance.seatId, seats.id))
        .where(and(eq(attendance.organizationId, ctx.organizationId), eq(attendance.branchId, branchId)))
        .orderBy(desc(attendance.checkInAt))
        .limit(100)
    );

    return ok({ attendance: rows });
  } catch (error) {
    return fail(error);
  }
}

const checkinSchema = z.object({
  branchId: z.string().uuid(),
  studentId: z.string().uuid(),
  seatId: z.string().uuid().optional(),
  notes: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = checkinSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "attendance:write", branchId: body.branchId });

    const record = await withTenant(ctx.organizationId, async (tx) => {
      await assertFeatureEnabled(ctx.organizationId, "attendance_management", tx);

      const [studentRow] = await tx
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            eq(students.id, body.studentId),
            eq(students.organizationId, ctx.organizationId),
            eq(students.branchId, body.branchId)
          )
        )
        .limit(1);
      if (!studentRow) {
        throw new AppError("NOT_FOUND", "Student not found in selected branch", 404);
      }

      if (body.seatId) {
        const [activeExisting] = await tx
          .select({ id: seatAssignments.id })
          .from(seatAssignments)
          .where(
            and(
              eq(seatAssignments.organizationId, ctx.organizationId),
              eq(seatAssignments.seatId, body.seatId),
              eq(seatAssignments.studentId, body.studentId),
              eq(seatAssignments.status, "ACTIVE")
            )
          )
          .limit(1);

        if (!activeExisting) {
          await allocateSeatTransactional(tx, {
            organizationId: ctx.organizationId,
            branchId: body.branchId,
            seatId: body.seatId,
            studentId: body.studentId,
            assignedBy: ctx.userId,
          });
        }
      }

      const [ins] = await tx
        .insert(attendance)
        .values({
          organizationId: ctx.organizationId,
          branchId: body.branchId,
          studentId: body.studentId,
          seatId: body.seatId ?? null,
          recordedBy: ctx.userId,
          notes: body.notes ?? null,
        })
        .returning();

      return ins;
    });

    return ok({ attendance: record }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}

const checkoutSchema = z.object({
  branchId: z.string().uuid(),
  attendanceId: z.string().uuid(),
  releaseSeat: z.boolean().default(false),
});

export async function PATCH(req: NextRequest) {
  try {
    const body = checkoutSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "attendance:write", branchId: body.branchId });

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .update(attendance)
        .set({ checkOutAt: new Date() })
        .where(
          and(
            eq(attendance.id, body.attendanceId),
            eq(attendance.organizationId, ctx.organizationId),
            eq(attendance.branchId, body.branchId),
            isNull(attendance.checkOutAt)
          )
        )
        .returning();

      if (!row) throw new AppError("NOT_FOUND", "Open attendance record not found", 404);

      if (body.releaseSeat && row.seatId) {
        const [nonReservedAssign] = await tx
          .select({ id: seatAssignments.id })
          .from(seatAssignments)
          .where(
            and(
              eq(seatAssignments.organizationId, ctx.organizationId),
              eq(seatAssignments.seatId, row.seatId),
              eq(seatAssignments.studentId, row.studentId),
              eq(seatAssignments.assignmentType, "NON_RESERVED"),
              eq(seatAssignments.status, "ACTIVE")
            )
          )
          .limit(1);
        if (nonReservedAssign) {
          await releaseSeatTransactional(tx, {
            organizationId: ctx.organizationId,
            branchId: body.branchId,
            seatId: row.seatId,
            studentId: row.studentId,
          });
        }
      }
      return row;
    });

    return ok({ attendance: updated });
  } catch (error) {
    return fail(error);
  }
}
