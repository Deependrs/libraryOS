import { NextRequest } from "next/server";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { seats, seatCategories, seatAssignments, students, branches } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const branchId = req.nextUrl.searchParams.get("branchId");
    if (!branchId) throw new AppError("VALIDATION_ERROR", "branchId query parameter is required", 400);

    const ctx = await requireTenantContext({ permission: "seats:read", branchId });

    const data = await withTenant(ctx.organizationId, async (tx) => {
      const [branchRow] = await tx
        .select({ walkthroughVideoKey: branches.walkthroughVideoKey })
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, ctx.organizationId)))
        .limit(1);

      const categories = await tx
        .select()
        .from(seatCategories)
        .where(and(eq(seatCategories.organizationId, ctx.organizationId), eq(seatCategories.branchId, branchId)));

      const seatRows = await tx
        .select({
          id: seats.id,
          seatNumber: seats.seatNumber,
          floorZone: seats.floorZone,
          gridRow: seats.gridRow,
          gridCol: seats.gridCol,
          status: seats.status,
          occupantGender: seats.occupantGender,
          videoTimestampSec: seats.videoTimestampSec,
          notes: seats.notes,
          categoryId: seats.categoryId,
          categoryName: seatCategories.name,
          isReservedType: seatCategories.isReservedType,
          assignmentId: seatAssignments.id,
          occupantStudentId: students.id,
          occupantName: students.fullName,
          occupantCode: students.studentCode,
          occupantStudentGender: students.gender,
          assignmentEndsAt: seatAssignments.endsAt,
        })
        .from(seats)
        .innerJoin(seatCategories, eq(seats.categoryId, seatCategories.id))
        .leftJoin(
          seatAssignments,
          and(eq(seatAssignments.seatId, seats.id), eq(seatAssignments.status, "ACTIVE"))
        )
        .leftJoin(students, eq(seatAssignments.studentId, students.id))
        .where(
          and(
            eq(seats.organizationId, ctx.organizationId),
            eq(seats.branchId, branchId),
            eq(seats.isArchived, false)
          )
        )
        .orderBy(asc(seats.gridRow), asc(seats.gridCol), asc(seats.seatNumber));

      const normalizedSeats = seatRows.map((s) => ({
        ...s,
        occupantGender: s.occupantStudentGender ?? s.occupantGender ?? null,
      }));

      const summary = {
        total: normalizedSeats.length,
        available: normalizedSeats.filter((s) => s.status === "AVAILABLE").length,
        occupied: normalizedSeats.filter((s) => s.status === "OCCUPIED").length,
        blocked: normalizedSeats.filter((s) => s.status === "BLOCKED").length,
        maintenance: normalizedSeats.filter((s) => s.status === "MAINTENANCE").length,
      };

      return {
        categories,
        seats: normalizedSeats,
        summary,
        walkthroughVideoUrl: branchRow?.walkthroughVideoKey
          ? `/api/public/libraries/video/${branchId}`
          : null,
      };
    });

    return ok(data);
  } catch (error) {
    return fail(error);
  }
}

const createSeatsSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_category"),
    branchId: z.string().uuid(),
    name: z.string().min(2).max(60),
    isReservedType: z.boolean().default(true),
    defaultMonthlyFeePaise: z.number().int().min(0).optional(),
    attributes: z.record(z.unknown()).optional(),
  }),
  z.object({
    action: z.literal("create_batch"),
    branchId: z.string().uuid(),
    categoryId: z.string().uuid(),
    prefix: z.string().max(10).default("S"),
    startNumber: z.number().int().min(1),
    count: z.number().int().min(1).max(500),
    floorZone: z.string().max(60).default("Main Hall"),
  }),
  z.object({
    action: z.literal("update_status"),
    branchId: z.string().uuid(),
    seatId: z.string().uuid(),
    status: z.enum(["AVAILABLE", "OCCUPIED", "BLOCKED", "MAINTENANCE"]),
    occupantGender: z.enum(["BOY", "GIRL"]).nullable().optional(),
  }),
  z.object({
    action: z.literal("sync_visual_map"),
    branchId: z.string().uuid(),
    floorZone: z.string().trim().min(1).max(60).default("Main Hall"),
    replaceUnallocated: z.boolean().default(true),
    seats: z
      .array(
        z.object({
          seatNumber: z.string().trim().min(1).max(20),
          gridRow: z.number().int().min(1).max(50),
          gridCol: z.number().int().min(1).max(50),
          categoryId: z.string().uuid(),
          status: z.enum(["AVAILABLE", "OCCUPIED", "BLOCKED", "MAINTENANCE"]).default("AVAILABLE"),
          occupantGender: z.enum(["BOY", "GIRL"]).nullable().optional(),
          videoTimestampSec: z.number().int().min(0).max(3600).nullable().optional(),
          floorZone: z.string().trim().min(1).max(60).optional(),
        })
      )
      .min(1)
      .max(500),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const body = createSeatsSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "seats:write", branchId: body.branchId });

    if (body.action === "create_category") {
      const category = await withTenant(ctx.organizationId, async (tx) => {
        const [cat] = await tx
          .insert(seatCategories)
          .values({
            organizationId: ctx.organizationId,
            branchId: body.branchId,
            name: body.name.trim(),
            isReservedType: body.isReservedType,
            defaultMonthlyFeePaise: body.defaultMonthlyFeePaise ?? null,
            attributes: body.attributes ?? {},
          })
          .returning();
        return cat;
      });
      return ok({ category }, undefined, 201);
    }

    if (body.action === "sync_visual_map" || body.action === "create_batch") {
      throw new AppError(
        "VALIDATION_ERROR",
        "Total seats are fixed when registering the library/branch and additional seats cannot be added later.",
        400
      );
    }

    if (body.action === "update_status") {
      const updated = await withTenant(ctx.organizationId, async (tx) => {
        const [activeAssign] = await tx
          .select({ id: seatAssignments.id })
          .from(seatAssignments)
          .where(
            and(
              eq(seatAssignments.organizationId, ctx.organizationId),
              eq(seatAssignments.seatId, body.seatId),
              eq(seatAssignments.status, "ACTIVE")
            )
          )
          .limit(1);

        if (activeAssign) {
          throw new AppError(
            "SEAT_CONFLICT",
            "This seat is currently allocated to a student. Release the seat allocation first.",
            409
          );
        }

        const [row] = await tx
          .update(seats)
          .set({
            status: body.status,
            occupantGender: body.status === "OCCUPIED" ? (body.occupantGender ?? null) : null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(seats.id, body.seatId),
              eq(seats.branchId, body.branchId),
              eq(seats.organizationId, ctx.organizationId),
              eq(seats.isArchived, false)
            )
          )
          .returning();

        if (!row) throw new AppError("NOT_FOUND", "Seat not found", 404);
        return row;
      });
      return ok({ seat: updated });
    }

    return ok({ createdCount: 0, seats: [] }, undefined, 200);
  } catch (error) {
    return fail(error);
  }
}
