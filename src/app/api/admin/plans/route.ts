import { NextRequest } from "next/server";
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { subscriptionPlans, planFeatures } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET() {
  try {
    await requirePlatformAdminContext(false);
    const db = getAdminDb();
    const plans = await db
      .select()
      .from(subscriptionPlans)
      .orderBy(subscriptionPlans.code, desc(subscriptionPlans.version));
    const features = await db.select().from(planFeatures);

    return ok({
      plans: plans.map((p) => ({
        ...p,
        features: features.filter((f) => f.planId === p.id),
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

const createPlanVersionSchema = z.object({
  code: z.enum(["FREE", "STARTER", "PROFESSIONAL", "BUSINESS", "ENTERPRISE"]),
  displayName: z.string().min(2).max(60),
  description: z.string().max(300).optional(),
  monthlyPricePaise: z.number().int().min(0),
  annualPricePaise: z.number().int().min(0),
  trialDays: z.number().int().min(0).max(90).default(0),
  features: z.array(
    z.object({
      featureKey: z.string().min(2),
      valueType: z.enum(["INTEGER", "BOOLEAN"]),
      intValue: z.number().int().nullable().optional(),
      boolValue: z.boolean().nullable().optional(),
    })
  ),
});

/**
 * Creates a new plan version (preserving existing customer agreements pinned to older versions).
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await requirePlatformAdminContext(true);
    const body = createPlanVersionSchema.parse(await req.json());
    const db = getAdminDb();

    const created = await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.code, body.code))
        .orderBy(desc(subscriptionPlans.version))
        .limit(1);

      const nextVersion = existing.length > 0 ? existing[0].version + 1 : 1;

      await tx
        .update(subscriptionPlans)
        .set({ isActiveForNew: false })
        .where(eq(subscriptionPlans.code, body.code));

      const [plan] = await tx
        .insert(subscriptionPlans)
        .values({
          code: body.code,
          version: nextVersion,
          displayName: body.displayName,
          description: body.description ?? null,
          monthlyPricePaise: body.monthlyPricePaise,
          annualPricePaise: body.annualPricePaise,
          trialDays: body.trialDays,
          isPublic: body.code !== "ENTERPRISE",
          isActiveForNew: true,
          createdBy: admin.adminId,
        })
        .returning();

      for (const f of body.features) {
        await tx.insert(planFeatures).values({
          planId: plan.id,
          featureKey: f.featureKey,
          valueType: f.valueType,
          intValue: f.valueType === "INTEGER" ? (f.intValue ?? null) : null,
          boolValue: f.valueType === "BOOLEAN" ? Boolean(f.boolValue) : null,
        });
      }

      return plan;
    });

    await recordAuditLog({
      actorType: "PLATFORM_ADMIN",
      actorId: admin.adminId,
      action: "plan.version_published",
      entityType: "subscription_plan",
      entityId: created.id,
      metadata: { code: created.code, version: created.version },
    });

    return ok({ plan: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
