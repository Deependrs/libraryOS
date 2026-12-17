import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { seats } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

const patchSeatSchema = z.object({
  status: z.enum(["AVAILABLE", "BLOCKED", "MAINTENANCE"]).optional(),
  notes: z.string().max(300).nullable().optional(),
  floorZone: z.string().max(60).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "seats:write" });
    const body = patchSeatSchema.parse(await req.json());

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(seats)
        .where(and(eq(seats.id, id), eq(seats.organizationId, ctx.organizationId)))
        .for("update")
        .limit(1);

      if (!existing) throw new AppError("NOT_FOUND", "Seat not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(existing.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }
      if (existing.status === "OCCUPIED" && body.status) {
        throw new AppError(
          "SEAT_CONFLICT",
          "Release the occupied seat via /api/seats/release before changing status",
          409
        );
      }

      const [row] = await tx
        .update(seats)
        .set({
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          ...(body.floorZone !== undefined ? { floorZone: body.floorZone } : {}),
          updatedAt: new Date(),
        })
        .where(eq(seats.id, id))
        .returning();

      return row;
    });

    return ok({ seat: updated });
  } catch (error) {
    return fail(error);
  }
}
