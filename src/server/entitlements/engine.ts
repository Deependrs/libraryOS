import { and, desc, eq, sql } from "drizzle-orm";
import { type DbClient, withTenant } from "@/db/client";
import {
  organizations,
  organizationSubscriptions,
  subscriptionPlans,
  planFeatures,
  usageCounters,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";

export interface ResolvedEntitlements {
  organizationId: string;
  organizationStatus: string;
  subscriptionId: string;
  subscriptionStatus: string;
  planId: string;
  planCode: string;
  planVersion: number;
  planDisplayName: string;
  billingCycle: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date;
  limits: Record<string, number | null>; // null = unlimited
  features: Record<string, boolean>;
}

export type QuotaMetricKey =
  | "branches"
  | "seats"
  | "active_students"
  | "staff_accounts"
  | "whatsapp_sent";

const METRIC_TO_FEATURE_KEY: Record<QuotaMetricKey, string> = {
  branches: "max_branches",
  seats: "max_seats",
  active_students: "max_active_students",
  staff_accounts: "max_staff_accounts",
  whatsapp_sent: "max_whatsapp_monthly",
};

export function currentMonthPeriodKey(date = new Date()): string {
  const ist = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function getOrgEntitlements(
  organizationId: string,
  dbOrTx?: DbClient
): Promise<ResolvedEntitlements> {
  if (!dbOrTx) {
    return withTenant(organizationId, (tx) => getOrgEntitlements(organizationId, tx));
  }
  const db = dbOrTx;

  const [row] = await db
    .select({
      orgStatus: organizations.status,
      sub: organizationSubscriptions,
      plan: subscriptionPlans,
    })
    .from(organizations)
    .innerJoin(
      organizationSubscriptions,
      and(
        eq(organizationSubscriptions.organizationId, organizations.id),
        eq(organizationSubscriptions.isCurrent, true)
      )
    )
    .innerJoin(subscriptionPlans, eq(organizationSubscriptions.planId, subscriptionPlans.id))
    .where(eq(organizations.id, organizationId))
    .limit(1);

  if (!row) {
    throw new AppError("NOT_FOUND", "Active organization subscription not found", 404);
  }

  const now = new Date();
  const isPaidOrTrial = row.plan.code !== "FREE";
  const isExpiredTrial =
    row.sub.status === "TRIALING" && Boolean(row.sub.trialEndsAt && row.sub.trialEndsAt <= now);
  const isCancelledExpired = row.sub.cancelAtPeriodEnd && row.sub.currentPeriodEnd <= now;
  const isInactiveSub = row.sub.status === "EXPIRED" || row.sub.status === "CANCELLED";
  const isPastDueGraceEnded =
    row.sub.status === "PAST_DUE" &&
    row.sub.currentPeriodEnd.getTime() + 3 * 24 * 60 * 60 * 1000 <= now.getTime();
  const shouldFallbackToFree =
    isPaidOrTrial && (isExpiredTrial || isCancelledExpired || isInactiveSub || isPastDueGraceEnded);

  let effectivePlan = row.plan;
  if (shouldFallbackToFree) {
    const [freePlan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.code, "FREE"))
      .orderBy(desc(subscriptionPlans.version))
      .limit(1);
    if (freePlan) {
      effectivePlan = freePlan;
    }
  }

  const featRows = await db
    .select()
    .from(planFeatures)
    .where(eq(planFeatures.planId, effectivePlan.id));

  const limits: Record<string, number | null> = {};
  const features: Record<string, boolean> = {};

  for (const f of featRows) {
    if (f.valueType === "INTEGER") {
      limits[f.featureKey] = f.intValue ?? null;
    } else if (f.valueType === "BOOLEAN") {
      features[f.featureKey] = Boolean(f.boolValue);
    }
  }

  // Apply Enterprise per-organization custom overrides only while subscription is valid
  if (!shouldFallbackToFree && row.sub.customLimitsJson) {
    for (const [key, val] of Object.entries(row.sub.customLimitsJson)) {
      if (typeof val === "boolean") {
        features[key] = val;
      } else if (typeof val === "number" || val === null) {
        limits[key] = val;
      }
    }
  }

  return {
    organizationId,
    organizationStatus: row.orgStatus,
    subscriptionId: row.sub.id,
    subscriptionStatus: shouldFallbackToFree && row.sub.status === "TRIALING" ? "EXPIRED" : row.sub.status,
    planId: effectivePlan.id,
    planCode: effectivePlan.code,
    planVersion: effectivePlan.version,
    planDisplayName: effectivePlan.displayName,
    billingCycle: shouldFallbackToFree ? "FREE" : row.sub.billingCycle,
    trialEndsAt: row.sub.trialEndsAt,
    currentPeriodEnd: row.sub.currentPeriodEnd,
    limits,
    features,
  };
}

export async function assertFeatureEnabled(
  organizationId: string,
  featureKey: string,
  dbOrTx?: DbClient
): Promise<ResolvedEntitlements> {
  const ent = await getOrgEntitlements(organizationId, dbOrTx);
  if (ent.organizationStatus === "SUSPENDED") {
    throw new AppError("ORG_SUSPENDED", "Organization is suspended", 403);
  }
  if (!ent.features[featureKey]) {
    throw new AppError(
      "FEATURE_NOT_IN_PLAN",
      `Feature '${featureKey}' is not included in your ${ent.planDisplayName} plan. Please upgrade to unlock it.`,
      403,
      { featureKey, currentPlan: ent.planCode }
    );
  }
  return ent;
}

/**
 * Atomically checks quota against plan limits using row-level lock (`FOR UPDATE`)
 * on `usage_counters` inside the caller's transaction, then increments the counter.
 */
export async function assertAndIncrementQuota(
  tx: DbClient,
  organizationId: string,
  metricKey: QuotaMetricKey,
  delta = 1,
  periodKey?: string
): Promise<{ currentCount: number; limit: number | null }> {
  if (delta <= 0) throw new Error("Quota delta must be positive");

  const ent = await getOrgEntitlements(organizationId, tx);
  if (ent.organizationStatus === "SUSPENDED") {
    throw new AppError("ORG_SUSPENDED", "Organization is suspended", 403);
  }

  const featureKey = METRIC_TO_FEATURE_KEY[metricKey];
  const limit = featureKey in ent.limits ? ent.limits[featureKey] : 0;
  const resolvedPeriod =
    periodKey ?? (metricKey === "whatsapp_sent" ? currentMonthPeriodKey() : "LIFETIME");

  // Ensure counter row exists before locking
  await tx
    .insert(usageCounters)
    .values({
      organizationId,
      metricKey,
      periodKey: resolvedPeriod,
      currentCount: 0,
    })
    .onConflictDoNothing();

  // Lock row for update inside transaction to prevent concurrent quota bypass
  const lockedRows = await tx.execute<{ id: string; current_count: number }>(
    sql`SELECT id, current_count FROM usage_counters
        WHERE organization_id = ${organizationId}
          AND metric_key = ${metricKey}
          AND period_key = ${resolvedPeriod}
        FOR UPDATE`
  );

  const currentCount = Number(lockedRows[0]?.current_count ?? 0);
  if (limit !== null && currentCount + delta > limit) {
    throw new AppError(
      "QUOTA_EXCEEDED",
      `${metricKey} limit reached (${currentCount}/${limit}) on ${ent.planDisplayName} plan.`,
      403,
      { metricKey, currentCount, limit, requestedDelta: delta, currentPlan: ent.planCode }
    );
  }

  const nextCount = currentCount + delta;
  await tx
    .update(usageCounters)
    .set({ currentCount: nextCount, updatedAt: new Date() })
    .where(
      and(
        eq(usageCounters.organizationId, organizationId),
        eq(usageCounters.metricKey, metricKey),
        eq(usageCounters.periodKey, resolvedPeriod)
      )
    );

  return { currentCount: nextCount, limit };
}

export async function decrementQuota(
  tx: DbClient,
  organizationId: string,
  metricKey: QuotaMetricKey,
  delta = 1,
  periodKey = "LIFETIME"
) {
  await tx.execute(
    sql`UPDATE usage_counters
        SET current_count = GREATEST(0, current_count - ${delta}), updated_at = NOW()
        WHERE organization_id = ${organizationId}
          AND metric_key = ${metricKey}
          AND period_key = ${periodKey}`
  );
}
