import { and, eq, sql } from "drizzle-orm";
import { type DbClient } from "@/db/client";
import { seats, seatCategories, seatAssignments, students } from "@/db/schema";
import { AppError } from "@/lib/api-response";

function isPgConflictError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string; cause?: { code?: string } }).code ??
    (err as { cause?: { code?: string } }).cause?.code;
  // 23P01 = exclusion_violation (btree_gist overlap), 23505 = unique_violation (non-reserved)
  return code === "23P01" || code === "23505";
}

export async function allocateSeatTransactional(
  tx: DbClient,
  params: {
    organizationId: string;
    branchId: string;
    seatId: string;
    studentId: string;
    membershipId?: string | null;
    startsAt?: Date;
    endsAt?: Date;
    assignedBy?: string | null;
  }
) {
  // Lock physical seat row first
  const lockedSeats = await tx.execute<{
    id: string;
    branch_id: string;
    category_id: string;
    status: string;
    is_archived: boolean;
  }>(
    sql`SELECT id, branch_id, category_id, status, is_archived
        FROM seats
        WHERE id = ${params.seatId} AND organization_id = ${params.organizationId}
        FOR UPDATE`
  );

  const seat = lockedSeats[0];
  if (!seat || seat.is_archived) {
    throw new AppError("NOT_FOUND", "Seat not found", 404);
  }
  if (seat.branch_id !== params.branchId) {
    throw new AppError("VALIDATION_ERROR", "Seat does not belong to the specified branch", 400);
  }
  if (seat.status === "BLOCKED" || seat.status === "MAINTENANCE") {
    throw new AppError("SEAT_CONFLICT", `Seat is currently ${seat.status}`, 409);
  }

  const [category] = await tx
    .select()
    .from(seatCategories)
    .where(eq(seatCategories.id, seat.category_id))
    .limit(1);

  if (!category?.isReservedType) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Fixed seat allocation is only for Reserved seats. Non-Reserved students use open seating.",
      400
    );
  }

  const assignmentType = "RESERVED";
  const startsAt = params.startsAt ?? new Date();
  const endsAt = params.endsAt ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  try {
    const [studentRow] = await tx
      .select({ gender: students.gender })
      .from(students)
      .where(and(eq(students.id, params.studentId), eq(students.organizationId, params.organizationId)))
      .limit(1);

    const [assignment] = await tx
      .insert(seatAssignments)
      .values({
        organizationId: params.organizationId,
        branchId: params.branchId,
        seatId: params.seatId,
        studentId: params.studentId,
        membershipId: params.membershipId ?? null,
        assignmentType,
        startsAt,
        endsAt,
        status: "ACTIVE",
        assignedBy: params.assignedBy ?? null,
      })
      .returning();

    await tx
      .update(seats)
      .set({
        status: "OCCUPIED",
        occupantGender: studentRow?.gender ?? null,
        updatedAt: new Date(),
      })
      .where(eq(seats.id, params.seatId));

    return assignment;
  } catch (err) {
    if (isPgConflictError(err)) {
      throw new AppError(
        "SEAT_CONFLICT",
        "Seat is already occupied or booked for the requested period",
        409
      );
    }
    throw err;
  }
}

export async function releaseSeatTransactional(
  tx: DbClient,
  params: {
    organizationId: string;
    branchId?: string;
    seatId: string;
    studentId?: string;
    newSeatStatus?: "AVAILABLE" | "BLOCKED" | "MAINTENANCE";
    assignmentStatus?: "RELEASED" | "TRANSFERRED";
  }
) {
  const now = new Date();
  const [targetSeat] = await tx
    .select({ id: seats.id, branchId: seats.branchId })
    .from(seats)
    .where(
      and(
        eq(seats.id, params.seatId),
        eq(seats.organizationId, params.organizationId),
        params.branchId ? eq(seats.branchId, params.branchId) : undefined
      )
    )
    .for("update")
    .limit(1);

  if (!targetSeat) throw new AppError("NOT_FOUND", "Seat not found in branch", 404);

  const released = await tx
    .update(seatAssignments)
    .set({
      status: params.assignmentStatus ?? "RELEASED",
      releasedAt: now,
    })
    .where(
      and(
        eq(seatAssignments.organizationId, params.organizationId),
        eq(seatAssignments.seatId, params.seatId),
        eq(seatAssignments.status, "ACTIVE"),
        params.studentId ? eq(seatAssignments.studentId, params.studentId) : undefined
      )
    )
    .returning();

  if (params.studentId && released.length === 0) {
    throw new AppError(
      "SEAT_CONFLICT",
      "Source seat is not actively assigned to the specified student",
      409
    );
  }

  const [seat] = await tx
    .update(seats)
    .set({
      status: params.newSeatStatus ?? "AVAILABLE",
      occupantGender: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(seats.id, params.seatId),
        eq(seats.organizationId, params.organizationId),
        eq(seats.branchId, targetSeat.branchId)
      )
    )
    .returning();

  if (!seat) throw new AppError("NOT_FOUND", "Seat not found", 404);
  return { seat, releasedCount: released.length };
}

/**
 * Creates the exact number of seats declared when registering a library or branch.
 * Seats are numbered sequentially (e.g. S01..S60) in a 10-column grid.
 */
export async function generateRegisteredBranchSeats(
  tx: DbClient,
  params: {
    organizationId: string;
    branchId: string;
    categoryId: string;
    seatCount: number;
    prefix?: string;
  }
) {
  const count = Math.max(1, Math.min(500, Math.floor(params.seatCount)));
  const padLen = count >= 100 ? 3 : 2;
  const prefix = params.prefix ?? "S";
  const rows = Array.from({ length: count }, (_, idx) => ({
    organizationId: params.organizationId,
    branchId: params.branchId,
    categoryId: params.categoryId,
    seatNumber: `${prefix}${String(idx + 1).padStart(padLen, "0")}`,
    floorZone: "Main Hall",
    gridRow: Math.floor(idx / 10) + 1,
    gridCol: (idx % 10) + 1,
    status: "AVAILABLE",
    isArchived: false,
  }));

  return tx.insert(seats).values(rows).returning({ id: seats.id, seatNumber: seats.seatNumber });
}
