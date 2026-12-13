import { eq, sql } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  organizations,
  organizationSubscriptions,
  subscriptionPlans,
  subscriptionPayments,
  trialHistory,
  auditLogs,
  supportTickets,
  announcements,
} from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";

export async function GET() {
  try {
    await requirePlatformAdminContext(false);
    const db = getAdminDb();

    const orgStats = await db
      .select({
        totalOrganizations: sql<number>`count(*)::int`,
        activeOrganizations: sql<number>`count(*) FILTER (WHERE ${organizations.status} = 'ACTIVE')::int`,
        trialOrganizations: sql<number>`count(*) FILTER (WHERE ${organizations.status} = 'TRIALING')::int`,
        suspendedOrganizations: sql<number>`count(*) FILTER (WHERE ${organizations.status} = 'SUSPENDED')::int`,
      })
      .from(organizations);

    const subDist = await db
      .select({
        planCode: subscriptionPlans.code,
        billingCycle: organizationSubscriptions.billingCycle,
        status: organizationSubscriptions.status,
        count: sql<number>`count(*)::int`,
        monthlyEquivalentPaise: sql<number>`COALESCE(SUM(CASE
          WHEN ${organizationSubscriptions.billingCycle} = 'MONTHLY' THEN ${subscriptionPlans.monthlyPricePaise}
          WHEN ${organizationSubscriptions.billingCycle} = 'ANNUAL' THEN (${subscriptionPlans.annualPricePaise} / 12)
          ELSE 0 END), 0)::bigint`,
      })
      .from(organizationSubscriptions)
      .innerJoin(subscriptionPlans, eq(organizationSubscriptions.planId, subscriptionPlans.id))
      .where(eq(organizationSubscriptions.isCurrent, true))
      .groupBy(
        subscriptionPlans.code,
        organizationSubscriptions.billingCycle,
        organizationSubscriptions.status
      );

    const mrrPaise = subDist
      .filter((s) => s.status === "ACTIVE")
      .reduce((acc, s) => acc + Number(s.monthlyEquivalentPaise ?? 0), 0);

    const paidOrganizations = subDist
      .filter((s) => s.status === "ACTIVE" && s.planCode !== "FREE")
      .reduce((acc, s) => acc + s.count, 0);

    const trialStats = await db
      .select({
        totalTrials: sql<number>`count(*)::int`,
        convertedTrials: sql<number>`count(*) FILTER (WHERE ${trialHistory.outcome} = 'CONVERTED')::int`,
      })
      .from(trialHistory);

    const failedPayments = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.status, "FAILED"));

    const openTickets = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(supportTickets)
      .where(eq(supportTickets.status, "OPEN"));

    const recentAudit = await db
      .select()
      .from(auditLogs)
      .orderBy(sql`${auditLogs.createdAt} DESC`)
      .limit(20);

    const activeAnnouncements = await db
      .select()
      .from(announcements)
      .where(eq(announcements.isActive, true));

    const totalTrials = trialStats[0]?.totalTrials ?? 0;
    const convertedTrials = trialStats[0]?.convertedTrials ?? 0;

    return ok({
      metrics: {
        ...orgStats[0],
        paidOrganizations,
        mrrPaise,
        arrPaise: mrrPaise * 12,
        trialConversionPct:
          totalTrials > 0 ? Math.round((convertedTrials / totalTrials) * 1000) / 10 : 0,
        failedSubscriptionPayments: failedPayments[0]?.count ?? 0,
        openSupportTickets: openTickets[0]?.count ?? 0,
      },
      subscriptionDistribution: subDist,
      recentAudit,
      announcements: activeAnnouncements,
    });
  } catch (error) {
    return fail(error);
  }
}
