import { NextRequest } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/db/client";
import { whatsappAuditLogs, whatsappPlanEntitlements } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";

export async function GET() {
  try {
    await requirePlatformAdminContext(false);
    const entitlements = await getAdminDb().select().from(whatsappPlanEntitlements);
    return ok({ entitlements });
  } catch (error) {
    return fail(error);
  }
}

const patchEntitlementSchema = z.object({
  planCode: z.enum(["FREE", "STARTER", "PROFESSIONAL", "BUSINESS", "ENTERPRISE"]),
  monthlyCredits: z.number().int().min(0),
  trialCredits: z.number().int().min(0).default(0),
  dailyMessageLimit: z.number().int().min(0).nullable().optional(),
  monthlyMessageLimit: z.number().int().min(0).nullable().optional(),
  marketingEnabled: z.boolean(),
  maxMarketingMessages: z.number().int().min(0).nullable().optional(),
  maxConnectedNumbers: z.number().int().min(0).default(1),
  maxBranchesUsingWa: z.number().int().min(0).default(1),
  overagePolicy: z.enum(["BLOCK", "ALLOW_ADMIN_EXTENSION"]).default("BLOCK"),
  resetPolicy: z.enum(["MONTHLY_RESET", "CARRY_FORWARD_NONE"]).default("MONTHLY_RESET"),
  creditWeightsJson: z
    .object({
      UTILITY: z.number().int().min(0),
      AUTHENTICATION: z.number().int().min(0),
      SERVICE: z.number().int().min(0),
      MARKETING: z.number().int().min(0),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requirePlatformAdminContext(true);
    const body = patchEntitlementSchema.parse(await req.json());
    const db = getAdminDb();

    const [updated] = await db
      .insert(whatsappPlanEntitlements)
      .values({
        planCode: body.planCode,
        monthlyCredits: body.monthlyCredits,
        trialCredits: body.trialCredits,
        dailyMessageLimit: body.dailyMessageLimit ?? null,
        monthlyMessageLimit: body.monthlyMessageLimit ?? null,
        marketingEnabled: body.marketingEnabled,
        maxMarketingMessages: body.maxMarketingMessages ?? null,
        maxConnectedNumbers: body.maxConnectedNumbers,
        maxBranchesUsingWa: body.maxBranchesUsingWa,
        overagePolicy: body.overagePolicy,
        resetPolicy: body.resetPolicy,
        ...(body.creditWeightsJson ? { creditWeightsJson: body.creditWeightsJson } : {}),
        updatedBy: admin.adminId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [whatsappPlanEntitlements.planCode],
        set: {
          monthlyCredits: body.monthlyCredits,
          trialCredits: body.trialCredits,
          dailyMessageLimit: body.dailyMessageLimit ?? null,
          monthlyMessageLimit: body.monthlyMessageLimit ?? null,
          marketingEnabled: body.marketingEnabled,
          maxMarketingMessages: body.maxMarketingMessages ?? null,
          maxConnectedNumbers: body.maxConnectedNumbers,
          maxBranchesUsingWa: body.maxBranchesUsingWa,
          overagePolicy: body.overagePolicy,
          resetPolicy: body.resetPolicy,
          ...(body.creditWeightsJson ? { creditWeightsJson: body.creditWeightsJson } : {}),
          updatedBy: admin.adminId,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db.insert(whatsappAuditLogs).values({
      actorType: "PLATFORM_ADMIN",
      actorId: admin.adminId,
      action: "whatsapp.plan_entitlement.updated",
      entityType: "whatsapp_plan_entitlement",
      entityId: updated.id,
      details: body as unknown as Record<string, unknown>,
    });

    return ok({ entitlement: updated });
  } catch (error) {
    return fail(error);
  }
}
