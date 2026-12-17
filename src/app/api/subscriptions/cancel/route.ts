import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { organizationSubscriptions, subscriptionEvents } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function POST() {
  try {
    const ctx = await requireTenantContext({ permission: "billing:manage", allowSuspended: true });

    const cancelledSub = await withTenant(ctx.organizationId, async (tx) => {
      const [sub] = await tx
        .select()
        .from(organizationSubscriptions)
        .where(
          and(
            eq(organizationSubscriptions.organizationId, ctx.organizationId),
            eq(organizationSubscriptions.isCurrent, true)
          )
        )
        .limit(1);

      if (!sub) {
        throw new AppError("NOT_FOUND", "Active subscription not found", 404);
      }

      await tx
        .update(organizationSubscriptions)
        .set({
          cancelAtPeriodEnd: true,
          cancelledAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(organizationSubscriptions.id, sub.id));

      await tx.insert(subscriptionEvents).values({
        organizationId: ctx.organizationId,
        subscriptionId: sub.id,
        eventType: "CANCELLATION_SCHEDULED",
        fromPlanId: sub.planId,
        toPlanId: sub.planId,
        metadata: { cancelAtPeriodEnd: true, requestedBy: ctx.userId },
      });

      return sub;
    });

    return ok({
      cancelled: true,
      cancelAtPeriodEnd: true,
      accessUntil: cancelledSub.currentPeriodEnd,
    });
  } catch (error) {
    return fail(error);
  }
}
