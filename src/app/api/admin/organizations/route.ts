import { desc, eq, sql } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  organizations,
  organizationSubscriptions,
  subscriptionPlans,
  usageCounters,
} from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";

// Platform Support & Super Admin see org metadata & aggregate usage counts only (no unnecessary student/payment PII)
export async function GET() {
  try {
    await requirePlatformAdminContext(false);
    const db = getAdminDb();

    const orgs = await db
      .select({
        id: organizations.id,
        slug: organizations.slug,
        name: organizations.name,
        category: organizations.category,
        city: organizations.city,
        state: organizations.state,
        status: organizations.status,
        planCode: subscriptionPlans.code,
        planName: subscriptionPlans.displayName,
        subStatus: organizationSubscriptions.status,
        billingCycle: organizationSubscriptions.billingCycle,
        trialEndsAt: organizationSubscriptions.trialEndsAt,
        createdAt: organizations.createdAt,
      })
      .from(organizations)
      .leftJoin(
        organizationSubscriptions,
        sql`${organizationSubscriptions.organizationId} = ${organizations.id} AND ${organizationSubscriptions.isCurrent} = true`
      )
      .leftJoin(subscriptionPlans, eq(organizationSubscriptions.planId, subscriptionPlans.id))
      .orderBy(desc(organizations.createdAt))
      .limit(200);

    const counters = await db
      .select()
      .from(usageCounters)
      .where(eq(usageCounters.periodKey, "LIFETIME"));

    const enriched = orgs.map((o) => {
      const orgCounters = counters.filter((c) => c.organizationId === o.id);
      const getCount = (k: string) => orgCounters.find((c) => c.metricKey === k)?.currentCount ?? 0;
      return {
        ...o,
        usage: {
          branches: getCount("branches"),
          seats: getCount("seats"),
          activeStudents: getCount("active_students"),
          staff: getCount("staff_accounts"),
        },
      };
    });

    return ok({ organizations: enriched });
  } catch (error) {
    return fail(error);
  }
}
