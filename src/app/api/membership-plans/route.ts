import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { membershipPlans } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";

const DURATION_DEFAULT_DAYS: Record<string, number | null> = {
  DAILY: 1,
  WEEKLY: 7,
  MONTHLY: 30,
  QUARTERLY: 90,
  HALF_YEARLY: 180,
  ANNUAL: 365,
  CUSTOM_DAYS: null,
  CUSTOM_DATES: null,
};

export async function GET(req: NextRequest) {
  try {
    const branchId = req.nextUrl.searchParams.get("branchId");
    const ctx = await requireTenantContext({
      permission: "memberships:read",
      ...(branchId ? { branchId } : {}),
    });

    const rows = await withTenant(ctx.organizationId, (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return Promise.resolve([]);
      }
      return tx
        .select()
        .from(membershipPlans)
        .where(
          and(
            eq(membershipPlans.organizationId, ctx.organizationId),
            branchId ? eq(membershipPlans.branchId, branchId) : undefined,
            !ctx.isOrgOwner ? inArray(membershipPlans.branchId, ctx.allowedBranchIds) : undefined
          )
        );
    });

    return ok({ membershipPlans: rows });
  } catch (error) {
    return fail(error);
  }
}

const createPlanSchema = z.object({
  branchId: z.string().uuid(),
  name: z.string().min(2).max(100),
  durationType: z.enum([
    "DAILY",
    "WEEKLY",
    "MONTHLY",
    "QUARTERLY",
    "HALF_YEARLY",
    "ANNUAL",
    "CUSTOM_DAYS",
    "CUSTOM_DATES",
  ]),
  durationDays: z.number().int().min(1).max(3650).optional(),
  feePaise: z.number().int().min(0),
  seatCategoryId: z.string().uuid().optional(),
  gracePeriodDays: z.number().int().min(0).max(90).default(3),
});

export async function POST(req: NextRequest) {
  try {
    const body = createPlanSchema.parse(await req.json());
    const ctx = await requireTenantContext({
      permission: "memberships:write",
      branchId: body.branchId,
    });

    if (body.durationType === "CUSTOM_DAYS" || body.durationType === "CUSTOM_DATES") {
      await assertFeatureEnabled(ctx.organizationId, "custom_membership_plans");
    }

    const durationDays =
      body.durationType === "CUSTOM_DATES"
        ? null
        : body.durationDays ?? DURATION_DEFAULT_DAYS[body.durationType];

    if (body.durationType !== "CUSTOM_DATES" && !durationDays) {
      throw new AppError("VALIDATION_ERROR", "durationDays is required for this plan type", 400);
    }

    const plan = await withTenant(ctx.organizationId, async (tx) => {
      const [inserted] = await tx
        .insert(membershipPlans)
        .values({
          organizationId: ctx.organizationId,
          branchId: body.branchId,
          name: body.name.trim(),
          durationType: body.durationType,
          durationDays,
          feePaise: body.feePaise,
          seatCategoryId: body.seatCategoryId ?? null,
          gracePeriodDays: body.gracePeriodDays,
        })
        .returning();
      return inserted;
    });

    return ok({ membershipPlan: plan }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
