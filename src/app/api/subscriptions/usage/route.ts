import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { getSubscriptionSummary } from "@/server/subscriptions/service";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "billing:read", allowSuspended: true });
    const summary = await getSubscriptionSummary(ctx.organizationId);
    return ok(summary);
  } catch (error) {
    return fail(error);
  }
}
