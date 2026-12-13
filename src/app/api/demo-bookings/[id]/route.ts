import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { demoBookings } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

const updateDemoBookingSchema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"]),
  adminNote: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = updateDemoBookingSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "branches:write" });

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(demoBookings)
        .where(
          and(eq(demoBookings.id, id), eq(demoBookings.organizationId, ctx.organizationId))
        )
        .limit(1);

      if (!existing) throw new AppError("NOT_FOUND", "Demo booking not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(existing.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      const [row] = await tx
        .update(demoBookings)
        .set({
          status: body.status,
          ...(body.adminNote !== undefined ? { adminNote: body.adminNote.trim() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(demoBookings.id, id))
        .returning();

      return {
        ...row,
        feePaiseSnapshot: Number(row.feePaiseSnapshot ?? 0),
      };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "demo_booking.updated",
      entityType: "demo_booking",
      entityId: updated.id,
      metadata: { status: updated.status },
    });

    return ok({ booking: updated });
  } catch (error) {
    return fail(error);
  }
}
