import { NextRequest } from "next/server";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  organizations,
  organizationSubscriptions,
  subscriptionPlans,
  tenantWhatsappWallets,
  whatsappAccounts,
  whatsappMessageEvents,
  whatsappMessages,
  whatsappMonthlyInvoices,
  whatsappPlatformControls,
  whatsappProviderAccounts,
  whatsappProviderCosts,
  whatsappUsageRecords,
} from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";
import { currentMonthPeriodKey } from "@/server/entitlements/engine";

export async function GET(req: NextRequest) {
  try {
    await requirePlatformAdminContext(false);
    const sp = req.nextUrl.searchParams;
    const month = sp.get("month") || currentMonthPeriodKey();
    const organizationId = sp.get("organizationId") || "";
    const branchId = sp.get("branchId") || "";
    const providerType = sp.get("providerType") || "";
    const wabaId = sp.get("wabaId") || "";
    const phoneNumberId = sp.get("phoneNumberId") || "";
    const category = sp.get("category") || "";
    const status = sp.get("status") || "";

    const db = getAdminDb();

    const monthStart = new Date(`${month}-01T00:00:00+05:30`);
    const nextMonthDate = new Date(monthStart);
    nextMonthDate.setMonth(nextMonthDate.getMonth() + 1);
    const monthEnd = new Date(nextMonthDate.getTime() - 1);

    const accounts = await db
      .select({
        id: whatsappAccounts.id,
        organizationId: whatsappAccounts.organizationId,
        orgName: organizations.name,
        branchId: whatsappAccounts.branchId,
        mode: whatsappAccounts.mode,
        providerType: whatsappAccounts.providerType,
        wabaId: whatsappAccounts.wabaId,
        phoneNumberId: whatsappAccounts.phoneNumberId,
        displayPhone: whatsappAccounts.displayPhone,
        status: whatsappAccounts.status,
      })
      .from(whatsappAccounts)
      .innerJoin(organizations, eq(whatsappAccounts.organizationId, organizations.id));

    const matchingAccountIds = accounts
      .filter((a) => (!wabaId || a.wabaId === wabaId) && (!phoneNumberId || a.phoneNumberId === phoneNumberId))
      .map((a) => a.id);

    const msgFilters = [
      gte(whatsappMessages.createdAt, monthStart),
      lte(whatsappMessages.createdAt, monthEnd),
      organizationId ? eq(whatsappMessages.organizationId, organizationId) : undefined,
      branchId ? eq(whatsappMessages.branchId, branchId) : undefined,
      providerType ? eq(whatsappMessages.providerType, providerType) : undefined,
      category ? eq(whatsappMessages.messageCategory, category) : undefined,
      status ? eq(whatsappMessages.deliveryStatus, status) : undefined,
      wabaId || phoneNumberId
        ? matchingAccountIds.length > 0
          ? sql`${whatsappMessages.whatsappAccountId} = ANY(${matchingAccountIds}::uuid[])`
          : sql`FALSE`
        : undefined,
    ];

    const messageStats = await db
      .select({
        category: whatsappMessages.messageCategory,
        status: whatsappMessages.deliveryStatus,
        count: sql<number>`count(*)::int`,
        creditsCharged: sql<number>`coalesce(sum(${whatsappMessages.creditsCharged}), 0)::int`,
        estimatedCostMicros: sql<number>`coalesce(sum(${whatsappMessages.estimatedCostMicros}), 0)::bigint`,
      })
      .from(whatsappMessages)
      .where(and(...msgFilters))
      .groupBy(whatsappMessages.messageCategory, whatsappMessages.deliveryStatus);

    const tenantUsageRows = await db
      .select({
        organizationId: organizations.id,
        orgName: organizations.name,
        orgStatus: organizations.status,
        planCode: subscriptionPlans.code,
        monthlyAllowanceCredits: tenantWhatsappWallets.monthlyAllowanceCredits,
        bonusCredits: tenantWhatsappWallets.bonusCredits,
        usedCredits: tenantWhatsappWallets.usedCredits,
        remainingCredits: tenantWhatsappWallets.remainingCredits,
        temporaryExtensionCredits: tenantWhatsappWallets.temporaryExtensionCredits,
        isPaused: tenantWhatsappWallets.isPaused,
        pauseReason: tenantWhatsappWallets.pauseReason,
      })
      .from(organizations)
      .leftJoin(
        organizationSubscriptions,
        and(
          eq(organizationSubscriptions.organizationId, organizations.id),
          eq(organizationSubscriptions.isCurrent, true)
        )
      )
      .leftJoin(subscriptionPlans, eq(organizationSubscriptions.planId, subscriptionPlans.id))
      .leftJoin(tenantWhatsappWallets, eq(tenantWhatsappWallets.organizationId, organizations.id))
      .orderBy(desc(tenantWhatsappWallets.usedCredits));

    const costsByOrg = await db
      .select({
        organizationId: whatsappProviderCosts.organizationId,
        estimatedCostMicros: sql<number>`coalesce(sum(${whatsappProviderCosts.estimatedCostMicros}), 0)::bigint`,
        actualCostMicros: sql<number>`coalesce(sum(${whatsappProviderCosts.actualCostMicros}), 0)::bigint`,
      })
      .from(whatsappProviderCosts)
      .where(eq(whatsappProviderCosts.periodKey, month))
      .groupBy(whatsappProviderCosts.organizationId);

    const costMap = new Map(costsByOrg.map((c) => [c.organizationId, c]));

    const enrichedTenants = tenantUsageRows.map((t) => {
      const pool = Math.max(1, (t.monthlyAllowanceCredits ?? 0) + (t.bonusCredits ?? 0));
      const used = t.usedCredits ?? 0;
      const pct =
        (t.monthlyAllowanceCredits ?? 0) + (t.bonusCredits ?? 0) === 0
          ? used > 0
            ? 100
            : 0
          : Math.min(100, Math.round((used / pool) * 100));
      const c = costMap.get(t.organizationId);
      return {
        ...t,
        usagePct: pct,
        estimatedCostMicros: Number(c?.estimatedCostMicros ?? 0),
        actualCostMicros: Number(c?.actualCostMicros ?? 0),
      };
    });

    const planWiseUsage = await db
      .select({
        planCode: subscriptionPlans.code,
        tenants: sql<number>`count(DISTINCT ${organizations.id})::int`,
        usedCredits: sql<number>`coalesce(sum(${tenantWhatsappWallets.usedCredits}), 0)::int`,
      })
      .from(organizations)
      .leftJoin(
        organizationSubscriptions,
        and(
          eq(organizationSubscriptions.organizationId, organizations.id),
          eq(organizationSubscriptions.isCurrent, true)
        )
      )
      .leftJoin(subscriptionPlans, eq(organizationSubscriptions.planId, subscriptionPlans.id))
      .leftJoin(tenantWhatsappWallets, eq(tenantWhatsappWallets.organizationId, organizations.id))
      .groupBy(subscriptionPlans.code);

    const webhookFailures = await db
      .select({
        id: whatsappMessageEvents.id,
        providerType: whatsappMessageEvents.providerType,
        providerEventId: whatsappMessageEvents.providerEventId,
        eventStatus: whatsappMessageEvents.eventStatus,
        signatureValid: whatsappMessageEvents.signatureValid,
        processingError: whatsappMessageEvents.processingError,
        createdAt: whatsappMessageEvents.createdAt,
      })
      .from(whatsappMessageEvents)
      .where(
        sql`${whatsappMessageEvents.signatureValid} = FALSE OR ${whatsappMessageEvents.processingError} IS NOT NULL`
      )
      .orderBy(desc(whatsappMessageEvents.createdAt))
      .limit(25);

    const invoices = await db
      .select()
      .from(whatsappMonthlyInvoices)
      .where(eq(whatsappMonthlyInvoices.periodKey, month))
      .orderBy(desc(whatsappMonthlyInvoices.createdAt));

    const [controls] = await db
      .select()
      .from(whatsappPlatformControls)
      .where(eq(whatsappPlatformControls.id, 1))
      .limit(1);

    const providers = await db
      .select({
        id: whatsappProviderAccounts.id,
        providerType: whatsappProviderAccounts.providerType,
        providerName: whatsappProviderAccounts.providerName,
        businessManagerId: whatsappProviderAccounts.businessManagerId,
        creditLineId: whatsappProviderAccounts.creditLineId,
        billingCurrency: whatsappProviderAccounts.billingCurrency,
        monthlyBudgetMicros: whatsappProviderAccounts.monthlyBudgetMicros,
        isDefault: whatsappProviderAccounts.isDefault,
        status: whatsappProviderAccounts.status,
      })
      .from(whatsappProviderAccounts);

    const [monthlyPlatformUsageCost] = await db
      .select({
        estimatedMicros: sql<number>`coalesce(sum(${whatsappUsageRecords.estimatedCostMicros}), 0)::bigint`,
      })
      .from(whatsappUsageRecords)
      .where(eq(whatsappUsageRecords.periodKey, month));

    const sentCount = messageStats.reduce((s, r) => s + r.count, 0);
    const deliveredCount = messageStats
      .filter((r) => r.status === "DELIVERED" || r.status === "READ")
      .reduce((s, r) => s + r.count, 0);
    const failedCount = messageStats
      .filter((r) => r.status === "FAILED")
      .reduce((s, r) => s + r.count, 0);

    const platformBudgetMicros = Number(controls?.monthlyPlatformBudgetMicros ?? 5000000000);
    const platformSpentMicros = Number(monthlyPlatformUsageCost?.estimatedMicros ?? 0);
    const actualInvoiceTotalMicros = invoices.reduce(
      (s, i) => s + Number(i.providerTotalMicros),
      0
    );

    return ok({
      month,
      totals: {
        connectedTenants: new Set(accounts.map((a) => a.organizationId)).size,
        activeWhatsappAccounts: accounts.filter((a) => a.status === "ACTIVE").length,
        sentCount,
        deliveredCount,
        failedCount,
        platformEstimatedSpendMicros: platformSpentMicros,
        actualInvoiceTotalMicros,
        platformBudgetMicros,
        budgetConsumptionPct:
          platformBudgetMicros > 0
            ? Math.min(100, Math.round((platformSpentMicros / platformBudgetMicros) * 100))
            : 0,
        webhookFailuresCount: webhookFailures.length,
        reconciliationDiscrepancies: invoices.filter(
          (i) => i.reconciliationStatus === "DISCREPANCY_FLAGGED"
        ).length,
      },
      messageStats,
      accounts,
      tenants: enrichedTenants,
      highUsageTenants: enrichedTenants.filter((t) => t.usagePct >= 80),
      planWiseUsage,
      webhookFailures,
      invoices,
      controls: controls ?? null,
      providers,
    });
  } catch (error) {
    return fail(error);
  }
}
