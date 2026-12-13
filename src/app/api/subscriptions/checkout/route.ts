import { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { initiatePlanCheckout } from "@/server/subscriptions/service";

const checkoutSchema = z.object({
  planCode: z.enum(["STARTER", "PROFESSIONAL", "BUSINESS"]),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "billing:manage", allowSuspended: true });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can upgrade the subscription plan", 403);
    }
    const body = checkoutSchema.parse(await req.json());
    const result = await initiatePlanCheckout({
      organizationId: ctx.organizationId,
      planCode: body.planCode,
      billingCycle: body.billingCycle,
    });
    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
