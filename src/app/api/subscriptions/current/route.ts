import { eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { subscriptionPlans, planFeatures } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { getSubscriptionSummary } from "@/server/subscriptions/service";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "billing:read", allowSuspended: true });
    const summary = await getSubscriptionSummary(ctx.organizationId);
    const plans = await getAdminDb()
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.isActiveForNew, true));
    const features = await getAdminDb().select().from(planFeatures);

    return ok({
      current: summary,
      availablePlans: plans.map((p) => ({
        ...p,
        features: features.filter((f) => f.planId === p.id),
      })),
    });
  } catch (error) {
    return fail(error);
  }
}
