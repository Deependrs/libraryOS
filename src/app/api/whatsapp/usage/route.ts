import { and, desc, eq, gte, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  notificationPreferences,
  students,
  whatsappAccounts,
  whatsappConsents,
  whatsappMessages,
  whatsappPlatformControls,
  whatsappTemplates,
  whatsappUsageRecords,
} from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { currentMonthPeriodKey } from "@/server/entitlements/engine";
import { getTenantWalletSummary } from "@/server/whatsapp/wallet";
import { getEnv } from "@/lib/env";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "whatsapp:read" });
    const periodKey = currentMonthPeriodKey();
    const env = getEnv();

    const data = await withTenant(ctx.organizationId, async (tx) => {
      const walletSummary = await getTenantWalletSummary(tx, ctx.organizationId);

      const accounts = await tx
        .select({
          id: whatsappAccounts.id,
          branchId: whatsappAccounts.branchId,
          mode: whatsappAccounts.mode,
          providerType: whatsappAccounts.providerType,
          wabaId: whatsappAccounts.wabaId,
          phoneNumberId: whatsappAccounts.phoneNumberId,
          displayPhone: whatsappAccounts.displayPhone,
          verifiedName: whatsappAccounts.verifiedName,
          onboardingStatus: whatsappAccounts.onboardingStatus,
          platformBillingEligible: whatsappAccounts.platformBillingEligible,
          status: whatsappAccounts.status,
          connectedAt: whatsappAccounts.connectedAt,
        })
        .from(whatsappAccounts)
        .where(eq(whatsappAccounts.organizationId, ctx.organizationId));

      const templates = await tx
        .select()
        .from(whatsappTemplates)
        .where(eq(whatsappTemplates.organizationId, ctx.organizationId));

      const [controls] = await tx
        .select({
          globalPaused: whatsappPlatformControls.globalPaused,
          pauseReason: whatsappPlatformControls.pauseReason,
        })
        .from(whatsappPlatformControls)
        .where(eq(whatsappPlatformControls.id, 1))
        .limit(1);

      const categoryStats = await tx
        .select({
          category: whatsappMessages.messageCategory,
          deliveryStatus: whatsappMessages.deliveryStatus,
          count: sql<number>`count(*)::int`,
          credits: sql<number>`coalesce(sum(${whatsappMessages.creditsCharged}), 0)::int`,
        })
        .from(whatsappMessages)
        .where(
          and(
            eq(whatsappMessages.organizationId, ctx.organizationId),
            gte(whatsappMessages.createdAt, walletSummary.wallet.cycleStartedAt)
          )
        )
        .groupBy(whatsappMessages.messageCategory, whatsappMessages.deliveryStatus);

      const recentMessages = await tx
        .select({
          id: whatsappMessages.id,
          studentName: students.fullName,
          studentCode: students.studentCode,
          recipientE164: whatsappMessages.recipientE164,
          templateKey: whatsappMessages.templateKey,
          category: whatsappMessages.messageCategory,
          deliveryStatus: whatsappMessages.deliveryStatus,
          creditsCharged: whatsappMessages.creditsCharged,
          billingStatus: whatsappMessages.billingStatus,
          errorMessage: whatsappMessages.errorMessage,
          createdAt: whatsappMessages.createdAt,
        })
        .from(whatsappMessages)
        .innerJoin(students, eq(whatsappMessages.studentId, students.id))
        .where(eq(whatsappMessages.organizationId, ctx.organizationId))
        .orderBy(desc(whatsappMessages.createdAt))
        .limit(30);

      const consentsSummary = await tx
        .select({
          studentId: students.id,
          fullName: students.fullName,
          studentCode: students.studentCode,
          mobileE164: students.mobileE164,
          utilityOptIn: sql<boolean>`coalesce(${whatsappConsents.utilityOptIn}, ${notificationPreferences.whatsappOptIn}, false)`,
          marketingOptIn: sql<boolean>`coalesce(${whatsappConsents.marketingOptIn}, false)`,
          optedOutAt: sql<Date | null>`coalesce(${whatsappConsents.optedOutAt}, ${notificationPreferences.optedOutAt})`,
          optOutReason: sql<string | null>`coalesce(${whatsappConsents.optOutReason}, ${notificationPreferences.optOutReason})`,
        })
        .from(students)
        .leftJoin(
          whatsappConsents,
          and(
            eq(whatsappConsents.organizationId, students.organizationId),
            eq(whatsappConsents.studentId, students.id)
          )
        )
        .leftJoin(
          notificationPreferences,
          and(
            eq(notificationPreferences.organizationId, students.organizationId),
            eq(notificationPreferences.studentId, students.id)
          )
        )
        .where(eq(students.organizationId, ctx.organizationId))
        .orderBy(desc(students.createdAt))
        .limit(30);

      const monthlyUsage = await tx
        .select({
          category: whatsappUsageRecords.messageCategory,
          deliveredCount: sql<number>`count(*)::int`,
          creditsDebited: sql<number>`coalesce(sum(${whatsappUsageRecords.creditsDebited}), 0)::int`,
        })
        .from(whatsappUsageRecords)
        .where(
          and(
            eq(whatsappUsageRecords.organizationId, ctx.organizationId),
            eq(whatsappUsageRecords.periodKey, periodKey)
          )
        )
        .groupBy(whatsappUsageRecords.messageCategory);

      return {
        ...walletSummary,
        accounts,
        templates,
        platformControls: controls ?? { globalPaused: false, pauseReason: null },
        categoryStats,
        recentMessages,
        consentsSummary,
        monthlyUsage,
        providerEnvStatus: {
          metaCloudConfigured: Boolean(env.META_WA_SYSTEM_USER_TOKEN || env.META_WA_ACCESS_TOKEN),
          metaEmbeddedSignupConfigured: Boolean(
            env.META_APP_ID && env.META_EMBEDDED_SIGNUP_CONFIG_ID
          ),
          bspConfigured: Boolean(env.BSP_PROVIDER_BASE_URL && env.BSP_PROVIDER_API_KEY),
        },
      };
    });

    const totalPool = Math.max(
      1,
      data.wallet.monthlyAllowanceCredits + data.wallet.bonusCredits
    );
    const usagePct =
      data.wallet.monthlyAllowanceCredits + data.wallet.bonusCredits === 0
        ? data.wallet.usedCredits > 0
          ? 100
          : 0
        : Math.min(100, Math.round((data.wallet.usedCredits / totalPool) * 100));

    return ok({
      ...data,
      periodKey,
      usagePct,
      alertLevel:
        usagePct >= 100
          ? "PAUSED_100"
          : usagePct >= 90
            ? "HIGH_WARNING_90"
            : usagePct >= 80
              ? "ADMIN_NOTICE_80"
              : usagePct >= 50
                ? "DASHBOARD_50"
                : "NORMAL",
    });
  } catch (error) {
    return fail(error);
  }
}
