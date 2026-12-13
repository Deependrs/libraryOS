import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { memberships } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

const patchMembershipSchema = z.object({
  action: z.enum(["EXTEND", "CANCEL", "CHANGE_PLAN"]),
  newEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  planNameSnapshot: z.string().min(2).max(100).optional(),
  netPayablePaise: z.number().int().min(0).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = patchMembershipSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "memberships:write" });

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.id, id), eq(memberships.organizationId, ctx.organizationId)))
        .limit(1);

      if (!existing) throw new AppError("NOT_FOUND", "Membership not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(existing.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      if (body.action === "CANCEL") {
        const [row] = await tx
          .update(memberships)
          .set({ status: "CANCELLED", updatedAt: new Date() })
          .where(eq(memberships.id, id))
          .returning();
        return row;
      }

      if (body.action === "EXTEND" && body.newEndDate) {
        const [row] = await tx
          .update(memberships)
          .set({ endDate: body.newEndDate, updatedAt: new Date() })
          .where(eq(memberships.id, id))
          .returning();
        return row;
      }

      const [row] = await tx
        .update(memberships)
        .set({
          ...(body.planNameSnapshot ? { planNameSnapshot: body.planNameSnapshot } : {}),
          ...(body.netPayablePaise !== undefined ? { netPayablePaise: body.netPayablePaise } : {}),
          ...(body.newEndDate ? { endDate: body.newEndDate } : {}),
          updatedAt: new Date(),
        })
        .where(eq(memberships.id, id))
        .returning();
      return row;
    });

    return ok({ membership: updated });
  } catch (error) {
    return fail(error);
  }
}
