import { and, desc, eq, gte, sql } from "drizzle-orm";
import { type DbClient, getAdminDb } from "@/db/client";
import {
  notificationPreferences,
  organizations,
  organizationSubscriptions,
  subscriptionPlans,
  tenantWhatsappWallets,
  whatsappAccounts,
  whatsappAuditLogs,
  whatsappConsents,
  whatsappMessages,
  whatsappPlanEntitlements,
  whatsappPlatformControls,
  whatsappProviderCosts,
  whatsappUsageRecords,
  whatsappWalletLedger,
} from "@/db/schema";
import { currentMonthPeriodKey } from "@/server/entitlements/engine";
import {
  classifyWhatsappMessage,
  DEFAULT_CREDIT_WEIGHTS,
  inferRecipientCountryFromE164,
  resolveCreditWeight,
  type WhatsappMessageCategory,
} from "./classification";
import { resolveApplicableRateCard } from "./rate-cards";
import type { WhatsappProviderType } from "./providers";

function monthBoundsIst(date = new Date()) {
  const istStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);
  const [y, m] = istStr.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0) - 5.5 * 60 * 60 * 1000);
  const nextMonth = new Date(Date.UTC(y, m, 1, 0, 0, 0) - 5.5 * 60 * 60 * 1000);
  const todayStart = new Date(`${istStr}T00:00:00+05:30`);
  return {
    periodKey: `${y}-${String(m).padStart(2, "0")}`,
    cycleStart: start,
    cycleEnd: nextMonth,
    todayStart,
  };
}

export async function getPlanWhatsappEntitlement(db: DbClient, planCode: string) {
  const [row] = await db
    .select()
    .from(whatsappPlanEntitlements)
    .where(eq(whatsappPlanEntitlements.planCode, planCode))
    .limit(1);

  if (row) return row;

  return {
    id: "fallback",
    planCode,
    monthlyCredits: planCode === "STARTER" ? 300 : planCode === "PROFESSIONAL" ? 1000 : planCode === "BUSINESS" ? 3000 : 0,
    trialCredits: planCode === "PROFESSIONAL" || planCode === "BUSINESS" ? 250 : 0,
    dailyMessageLimit: 100,
    monthlyMessageLimit: 300,
    marketingEnabled: planCode === "PROFESSIONAL" || planCode === "BUSINESS" || planCode === "ENTERPRISE",
    maxMarketingMessages: planCode === "BUSINESS" ? 300 : planCode === "PROFESSIONAL" ? 100 : 0,
    maxConnectedNumbers: 1,
    maxBranchesUsingWa: 1,
    overagePolicy: "BLOCK",
    resetPolicy: "MONTHLY_RESET",
    creditWeightsJson: DEFAULT_CREDIT_WEIGHTS,
    updatedBy: null,
    updatedAt: new Date(),
  };
}

/**
 * Ensures tenant has an active wallet row for the current IST monthly cycle.
 * Performs monthly reset & fresh monthly allocation automatically when the month rolls over.
 */
export async function ensureTenantWhatsappWallet(tx: DbClient, organizationId: string) {
  const { periodKey, cycleStart, cycleEnd } = monthBoundsIst();

  const [subRow] = await tx
    .select({
      orgStatus: organizations.status,
      subStatus: organizationSubscriptions.status,
      planCode: subscriptionPlans.code,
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

  const planCode = subRow?.planCode || "FREE";
  const subStatus = subRow?.subStatus || "ACTIVE";
  const entitlement = await getPlanWhatsappEntitlement(tx, planCode);

  const targetMonthlyAllowance =
    subStatus === "CANCELLED" || subStatus === "EXPIRED" || subRow?.orgStatus === "SUSPENDED"
      ? 0
      : subStatus === "TRIALING"
        ? entitlement.trialCredits
        : entitlement.monthlyCredits;

  const existingRows = await tx
    .select()
    .from(tenantWhatsappWallets)
    .where(eq(tenantWhatsappWallets.organizationId, organizationId))
    .for("update")
    .limit(1);

  if (existingRows.length === 0) {
    const [wallet] = await tx
      .insert(tenantWhatsappWallets)
      .values({
        organizationId,
        periodKey,
        monthlyAllowanceCredits: targetMonthlyAllowance,
        bonusCredits: 0,
        usedCredits: 0,
        remainingCredits: targetMonthlyAllowance,
        marketingUsedCount: 0,
        isPaused:
          subStatus === "CANCELLED" || subStatus === "EXPIRED" || subRow?.orgStatus === "SUSPENDED",
        cycleStartedAt: cycleStart,
        cycleExpiresAt: cycleEnd,
      })
      .returning();

    if (targetMonthlyAllowance > 0) {
      await tx
        .insert(whatsappWalletLedger)
        .values({
          organizationId,
          walletId: wallet.id,
          entryType: subStatus === "TRIALING" ? "TRIAL_ALLOCATION" : "MONTHLY_ALLOCATION",
          creditsDelta: targetMonthlyAllowance,
          balanceAfter: targetMonthlyAllowance,
          periodKey,
          idempotencyKey: `init_alloc:${organizationId}:${periodKey}`,
          actorType: "SYSTEM",
          note: `Initial ${planCode} (${subStatus}) monthly allocation`,
        })
        .onConflictDoNothing();
    }

    return { wallet, entitlement, planCode, subStatus, orgStatus: subRow?.orgStatus ?? "ACTIVE" };
  }

  const wallet = existingRows[0];

  // Monthly cycle rollover / credit expiry & reset
  if (wallet.periodKey !== periodKey) {
    const expiredCredits = Math.max(0, wallet.remainingCredits);
    if (expiredCredits > 0) {
      await tx
        .insert(whatsappWalletLedger)
        .values({
          organizationId,
          walletId: wallet.id,
          entryType: "EXPIRY_RESET",
          creditsDelta: -expiredCredits,
          balanceAfter: 0,
          periodKey: wallet.periodKey,
          idempotencyKey: `expiry:${organizationId}:${wallet.periodKey}->${periodKey}`,
          actorType: "SYSTEM",
          note: `Monthly unused credits expired at ${wallet.periodKey} cycle end`,
        })
        .onConflictDoNothing();
    }

    const [resetWallet] = await tx
      .update(tenantWhatsappWallets)
      .set({
        periodKey,
        monthlyAllowanceCredits: targetMonthlyAllowance,
        bonusCredits: 0,
        usedCredits: 0,
        remainingCredits: targetMonthlyAllowance,
        marketingUsedCount: 0,
        temporaryExtensionCredits: 0,
        temporaryExtensionUntil: null,
        isPaused: false,
        pauseReason: null,
        thresholdNotifiedJson: {},
        cycleStartedAt: cycleStart,
        cycleExpiresAt: cycleEnd,
        updatedAt: new Date(),
      })
      .where(eq(tenantWhatsappWallets.id, wallet.id))
      .returning();

    if (targetMonthlyAllowance > 0) {
      await tx
        .insert(whatsappWalletLedger)
        .values({
          organizationId,
          walletId: wallet.id,
          entryType: subStatus === "TRIALING" ? "TRIAL_ALLOCATION" : "MONTHLY_ALLOCATION",
          creditsDelta: targetMonthlyAllowance,
          balanceAfter: targetMonthlyAllowance,
          periodKey,
          idempotencyKey: `monthly_alloc:${organizationId}:${periodKey}`,
          actorType: "SYSTEM",
          note: `Monthly ${planCode} allocation for ${periodKey}`,
        })
        .onConflictDoNothing();
    }

    return {
      wallet: resetWallet,
      entitlement,
      planCode,
      subStatus,
      orgStatus: subRow?.orgStatus ?? "ACTIVE",
    };
  }

  return { wallet, entitlement, planCode, subStatus, orgStatus: subRow?.orgStatus ?? "ACTIVE" };
}

/**
 * Synchronizes wallet allowances and pause state on subscription lifecycle events:
 * trial start, trial expiry -> FREE, activation, upgrade, downgrade, renewal, cancellation, suspension.
 */
export async function syncWalletOnSubscriptionChange(
  tx: DbClient,
  params: {
    organizationId: string;
    eventType:
      | "TRIAL_STARTED"
      | "TRIAL_EXPIRED_TO_FREE"
      | "SUBSCRIPTION_ACTIVATED"
      | "PLAN_UPGRADED"
      | "PLAN_DOWNGRADED"
      | "SUBSCRIPTION_RENEWED"
      | "SUBSCRIPTION_CANCELLED"
      | "TENANT_SUSPENDED"
      | "TENANT_REACTIVATED";
    newPlanCode: string;
    actorId?: string | null;
    note?: string;
  }
) {
  const { wallet } = await ensureTenantWhatsappWallet(tx, params.organizationId);
  const newEnt = await getPlanWhatsappEntitlement(tx, params.newPlanCode);
  const { periodKey } = monthBoundsIst();

  if (params.eventType === "SUBSCRIPTION_CANCELLED" || params.eventType === "TENANT_SUSPENDED") {
    const reason =
      params.eventType === "TENANT_SUSPENDED"
        ? "Tenant organization suspended"
        : "Subscription cancelled";
    const [updated] = await tx
      .update(tenantWhatsappWallets)
      .set({ isPaused: true, pauseReason: reason, updatedAt: new Date() })
      .where(eq(tenantWhatsappWallets.id, wallet.id))
      .returning();

    await tx.insert(whatsappAuditLogs).values({
      organizationId: params.organizationId,
      actorType: params.actorId ? "PLATFORM_ADMIN" : "SYSTEM",
      actorId: params.actorId ?? null,
      action: `whatsapp.lifecycle.${params.eventType.toLowerCase()}`,
      entityType: "tenant_whatsapp_wallet",
      entityId: wallet.id,
      details: { reason, newPlanCode: params.newPlanCode },
    });
    return updated;
  }

  if (params.eventType === "TENANT_REACTIVATED") {
    const [updated] = await tx
      .update(tenantWhatsappWallets)
      .set({ isPaused: false, pauseReason: null, updatedAt: new Date() })
      .where(eq(tenantWhatsappWallets.id, wallet.id))
      .returning();
    return updated;
  }

  const targetAllowance =
    params.eventType === "TRIAL_STARTED" ? newEnt.trialCredits : newEnt.monthlyCredits;

  let nextRemaining = wallet.remainingCredits;
  let nextAllowance = wallet.monthlyAllowanceCredits;
  let delta = 0;
  let entryType:
    | "TRIAL_ALLOCATION"
    | "EXPIRY_RESET"
    | "PLAN_UPGRADE_ADJUSTMENT"
    | "PLAN_DOWNGRADE_ADJUSTMENT"
    | "MONTHLY_ALLOCATION" = "MONTHLY_ALLOCATION";

  if (params.eventType === "TRIAL_EXPIRED_TO_FREE") {
    const cap = Math.max(0, newEnt.monthlyCredits - wallet.usedCredits);
    delta = cap - wallet.remainingCredits;
    nextRemaining = cap;
    nextAllowance = newEnt.monthlyCredits;
    entryType = "EXPIRY_RESET";
  } else if (params.eventType === "SUBSCRIPTION_RENEWED") {
    nextAllowance = targetAllowance;
    nextRemaining = targetAllowance + wallet.bonusCredits;
    delta = nextRemaining - wallet.remainingCredits;
    entryType = "MONTHLY_ALLOCATION";
  } else if (targetAllowance >= wallet.monthlyAllowanceCredits) {
    const diff = targetAllowance - wallet.monthlyAllowanceCredits;
    nextAllowance = targetAllowance;
    nextRemaining = wallet.remainingCredits + diff;
    delta = diff;
    entryType =
      params.eventType === "TRIAL_STARTED"
        ? "TRIAL_ALLOCATION"
        : params.eventType === "PLAN_UPGRADED" || params.eventType === "SUBSCRIPTION_ACTIVATED"
          ? "PLAN_UPGRADE_ADJUSTMENT"
          : "MONTHLY_ALLOCATION";
  } else {
    // Downgrade: adjust down to new allowance minus already used, never negative
    const maxRemainingForNewPlan = Math.max(0, targetAllowance - wallet.usedCredits) + wallet.bonusCredits;
    nextAllowance = targetAllowance;
    nextRemaining = Math.min(wallet.remainingCredits, maxRemainingForNewPlan);
    delta = nextRemaining - wallet.remainingCredits;
    entryType = "PLAN_DOWNGRADE_ADJUSTMENT";
  }

  const [updated] = await tx
    .update(tenantWhatsappWallets)
    .set({
      monthlyAllowanceCredits: nextAllowance,
      remainingCredits: Math.max(0, nextRemaining),
      ...(params.eventType === "TRIAL_EXPIRED_TO_FREE" ? { bonusCredits: 0 } : {}),
      ...(params.eventType === "SUBSCRIPTION_RENEWED" ? { usedCredits: 0, marketingUsedCount: 0, thresholdNotifiedJson: {} } : {}),
      isPaused: false,
      pauseReason: null,
      updatedAt: new Date(),
    })
    .where(eq(tenantWhatsappWallets.id, wallet.id))
    .returning();

  await tx
    .insert(whatsappWalletLedger)
    .values({
      organizationId: params.organizationId,
      walletId: wallet.id,
      entryType,
      creditsDelta: delta,
      balanceAfter: Math.max(0, updated.remainingCredits),
      periodKey,
      idempotencyKey: `sub_sync:${params.eventType}:${params.newPlanCode}:${crypto.randomUUID()}`,
      actorType: params.actorId ? "ADMIN" : "SYSTEM",
      actorId: params.actorId ?? null,
      note: params.note || `Subscription lifecycle ${params.eventType} (${params.newPlanCode})`,
    });

  await tx.insert(whatsappAuditLogs).values({
    organizationId: params.organizationId,
    actorType: params.actorId ? "PLATFORM_ADMIN" : "SYSTEM",
    actorId: params.actorId ?? null,
    action: `whatsapp.lifecycle.${params.eventType.toLowerCase()}`,
    entityType: "tenant_whatsapp_wallet",
    entityId: wallet.id,
    details: { newPlanCode: params.newPlanCode, delta, remainingAfter: updated.remainingCredits },
  });

  return updated;
}

export interface PreflightResult {
  allowed: boolean;
  blockReason?: string;
  blockCode?: string;
  category: WhatsappMessageCategory;
  creditWeight: number;
  recipientCountry: string;
  account: {
    id: string;
    providerType: WhatsappProviderType;
    wabaId: string | null;
    phoneNumberId: string;
    accessTokenEnc: string | null;
    mode: string;
  } | null;
  walletId: string;
  remainingCredits: number;
  dailyUsedCount: number;
  monthlyUsedCount: number;
  usagePct: number;
}

/**
 * Enforces every security, consent, connected-number, plan, daily/monthly limit & wallet credit rule before enqueueing/sending.
 */
export async function preflightWhatsappSendCheck(
  tx: DbClient,
  params: {
    organizationId: string;
    branchId: string;
    studentId: string;
    templateKey: string;
    explicitCategory?: WhatsappMessageCategory | null;
    previewText?: string | null;
    recipientE164: string;
  }
): Promise<PreflightResult> {
  const { wallet, entitlement, subStatus, orgStatus } = await ensureTenantWhatsappWallet(
    tx,
    params.organizationId
  );

  // 1. Platform global kill switch
  const [controls] = await tx
    .select()
    .from(whatsappPlatformControls)
    .where(eq(whatsappPlatformControls.id, 1))
    .limit(1);

  if (controls?.globalPaused) {
    return {
      allowed: false,
      blockCode: "PLATFORM_KILL_SWITCH",
      blockReason: controls.pauseReason || "Platform-wide WhatsApp messaging is temporarily paused.",
      category: "UTILITY",
      creditWeight: 0,
      recipientCountry: inferRecipientCountryFromE164(params.recipientE164),
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount: 0,
      monthlyUsedCount: 0,
      usagePct: 100,
    };
  }

  // 2. Tenant suspension, cancellation, and kill switch
  if (orgStatus === "SUSPENDED" || subStatus === "CANCELLED" || subStatus === "EXPIRED") {
    return {
      allowed: false,
      blockCode: "SUBSCRIPTION_INACTIVE",
      blockReason: `Messaging paused: organization (${orgStatus}) / subscription (${subStatus}) is inactive.`,
      category: "UTILITY",
      creditWeight: 0,
      recipientCountry: inferRecipientCountryFromE164(params.recipientE164),
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount: 0,
      monthlyUsedCount: 0,
      usagePct: 100,
    };
  }

  if (wallet.isPaused) {
    return {
      allowed: false,
      blockCode: "TENANT_PAUSED",
      blockReason: wallet.pauseReason || "WhatsApp messaging is paused for this library.",
      category: "UTILITY",
      creditWeight: 0,
      recipientCountry: inferRecipientCountryFromE164(params.recipientE164),
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount: 0,
      monthlyUsedCount: 0,
      usagePct: 100,
    };
  }

  // 3. Message classification
  const category = classifyWhatsappMessage({
    templateKey: params.templateKey,
    explicitCategory: params.explicitCategory,
    previewText: params.previewText,
  });
  const creditWeight = resolveCreditWeight(category, entitlement.creditWeightsJson);
  const recipientCountry = inferRecipientCountryFromE164(params.recipientE164);

  // 4. Connected tenant WABA account & branch allowance check (No shared sender fallback across unrelated libraries!)
  const activeAccounts = await tx
    .select()
    .from(whatsappAccounts)
    .where(and(eq(whatsappAccounts.organizationId, params.organizationId), eq(whatsappAccounts.status, "ACTIVE")));

  const account =
    activeAccounts.find((a) => a.branchId === params.branchId) ?? activeAccounts[0] ?? null;

  if (!account) {
    return {
      allowed: false,
      blockCode: "WABA_NOT_CONNECTED",
      blockReason:
        "Tenant WhatsApp Business Account (WABA) and business phone number must be connected first.",
      category,
      creditWeight,
      recipientCountry,
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount: 0,
      monthlyUsedCount: 0,
      usagePct: 0,
    };
  }

  // 5. Marketing entitlement check
  const marketingAllowed = wallet.marketingEnabledOverride ?? entitlement.marketingEnabled;
  if (category === "MARKETING") {
    if (!marketingAllowed) {
      return {
        allowed: false,
        blockCode: "MARKETING_DISABLED",
        blockReason: "Marketing WhatsApp messages are disabled for this subscription plan.",
        category,
        creditWeight,
        recipientCountry,
        account: {
          id: account.id,
          providerType: account.providerType as WhatsappProviderType,
          wabaId: account.wabaId,
          phoneNumberId: account.phoneNumberId,
          accessTokenEnc: account.accessTokenEnc,
          mode: account.mode,
        },
        walletId: wallet.id,
        remainingCredits: wallet.remainingCredits,
        dailyUsedCount: 0,
        monthlyUsedCount: 0,
        usagePct: 0,
      };
    }

    if (
      entitlement.maxMarketingMessages !== null &&
      wallet.marketingUsedCount >= entitlement.maxMarketingMessages
    ) {
      return {
        allowed: false,
        blockCode: "MARKETING_CAP_REACHED",
        blockReason: `Monthly marketing message cap (${entitlement.maxMarketingMessages}) reached.`,
        category,
        creditWeight,
        recipientCountry,
        account: null,
        walletId: wallet.id,
        remainingCredits: wallet.remainingCredits,
        dailyUsedCount: 0,
        monthlyUsedCount: 0,
        usagePct: 100,
      };
    }
  }

  // 6. Consent & Opt-Out check (check both whatsapp_consents and legacy notification_preferences)
  const [consent] = await tx
    .select()
    .from(whatsappConsents)
    .where(
      and(
        eq(whatsappConsents.organizationId, params.organizationId),
        eq(whatsappConsents.studentId, params.studentId)
      )
    )
    .limit(1);

  const [pref] = await tx
    .select()
    .from(notificationPreferences)
    .where(
      and(
        eq(notificationPreferences.organizationId, params.organizationId),
        eq(notificationPreferences.studentId, params.studentId)
      )
    )
    .limit(1);

  const optedOut = Boolean(consent?.optedOutAt || pref?.optedOutAt);
  const utilityConsent = Boolean(consent ? consent.utilityOptIn : pref?.whatsappOptIn);
  const marketingConsent = Boolean(consent ? consent.marketingOptIn : false);

  if (optedOut || !utilityConsent || (category === "MARKETING" && !marketingConsent)) {
    return {
      allowed: false,
      blockCode: "CONSENT_OR_OPTOUT",
      blockReason:
        category === "MARKETING"
          ? "Student has opted out or has not opted into marketing WhatsApp messages."
          : "Student has opted out or has not consented to WhatsApp notifications.",
      category,
      creditWeight,
      recipientCountry,
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount: 0,
      monthlyUsedCount: 0,
      usagePct: 0,
    };
  }

  // 7. Daily & Monthly message count caps
  const { todayStart, cycleStart } = monthBoundsIst();
  const [dailyCountRow] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(whatsappMessages)
    .where(
      and(
        eq(whatsappMessages.organizationId, params.organizationId),
        gte(whatsappMessages.createdAt, todayStart),
        sql`${whatsappMessages.deliveryStatus} IN ('QUEUED', 'SUBMITTED', 'SENT', 'DELIVERED', 'READ')`
      )
    );
  const [monthlyCountRow] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(whatsappMessages)
    .where(
      and(
        eq(whatsappMessages.organizationId, params.organizationId),
        gte(whatsappMessages.createdAt, cycleStart),
        sql`${whatsappMessages.deliveryStatus} IN ('QUEUED', 'SUBMITTED', 'SENT', 'DELIVERED', 'READ')`
      )
    );

  const dailyUsedCount = dailyCountRow?.count ?? 0;
  const monthlyUsedCount = monthlyCountRow?.count ?? 0;
  const effectiveDailyLimit = wallet.dailyLimitOverride ?? entitlement.dailyMessageLimit;
  const effectiveMonthlyMsgLimit = wallet.monthlyLimitOverride ?? entitlement.monthlyMessageLimit;

  if (effectiveDailyLimit !== null && dailyUsedCount >= effectiveDailyLimit) {
    return {
      allowed: false,
      blockCode: "DAILY_LIMIT_EXCEEDED",
      blockReason: `Daily message limit (${effectiveDailyLimit}) reached.`,
      category,
      creditWeight,
      recipientCountry,
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount,
      monthlyUsedCount,
      usagePct: 100,
    };
  }

  if (effectiveMonthlyMsgLimit !== null && monthlyUsedCount >= effectiveMonthlyMsgLimit) {
    return {
      allowed: false,
      blockCode: "MONTHLY_MESSAGE_LIMIT_EXCEEDED",
      blockReason: `Monthly message limit (${effectiveMonthlyMsgLimit}) reached.`,
      category,
      creditWeight,
      recipientCountry,
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount,
      monthlyUsedCount,
      usagePct: 100,
    };
  }

  // 8. Wallet Credit Balance & Temporary Extension Check (Zero Silent Overage)
  const tempExtValid =
    wallet.temporaryExtensionCredits > 0 &&
    (!wallet.temporaryExtensionUntil || wallet.temporaryExtensionUntil > new Date());
  const availableTotal = wallet.remainingCredits + (tempExtValid ? wallet.temporaryExtensionCredits : 0);

  const totalGrant = Math.max(1, wallet.monthlyAllowanceCredits + wallet.bonusCredits);
  const usagePct = Math.min(100, Math.round((wallet.usedCredits / totalGrant) * 100));

  if (availableTotal < creditWeight) {
    return {
      allowed: false,
      blockCode: "CREDITS_EXHAUSTED",
      blockReason: `Insufficient WhatsApp credits (${availableTotal} available, ${creditWeight} required for ${category}).`,
      category,
      creditWeight,
      recipientCountry,
      account: null,
      walletId: wallet.id,
      remainingCredits: wallet.remainingCredits,
      dailyUsedCount,
      monthlyUsedCount,
      usagePct: 100,
    };
  }

  return {
    allowed: true,
    category,
    creditWeight,
    recipientCountry,
    account: {
      id: account.id,
      providerType: account.providerType as WhatsappProviderType,
      wabaId: account.wabaId,
      phoneNumberId: account.phoneNumberId,
      accessTokenEnc: account.accessTokenEnc,
      mode: account.mode,
    },
    walletId: wallet.id,
    remainingCredits: wallet.remainingCredits,
    dailyUsedCount,
    monthlyUsedCount,
    usagePct,
  };
}

/**
 * Handles provider delivery webhooks idempotently and out-of-order safely.
 * Credits and provider costs are settled ONLY upon confirmed delivery/billable status — never on API accept or failure.
 */
export async function processDeliveryBillingUpdate(
  tx: DbClient,
  params: {
    metaMessageId: string;
    status: "SENT" | "DELIVERED" | "READ" | "FAILED";
    eventTimestamp: Date;
    errorCode?: string | null;
    errorMessage?: string | null;
    providerBillable?: boolean | null;
    pricingCategory?: string | null;
  }
) {
  const [msg] = await tx
    .select()
    .from(whatsappMessages)
    .where(eq(whatsappMessages.metaMessageId, params.metaMessageId))
    .for("update")
    .limit(1);

  if (!msg) return { found: false, billed: false };

  // Prevent out-of-order downgrade: rank SUBMITTED(1) < SENT(2) < DELIVERED(3) < READ(4), FAILED(0 if not already delivered)
  const rank: Record<string, number> = { QUEUED: 0, SUBMITTED: 1, SENT: 2, DELIVERED: 3, READ: 4, FAILED: 0 };
  const currentRank = rank[msg.deliveryStatus] ?? 1;
  const incomingRank = rank[params.status] ?? 1;

  const isHigherProgression =
    (params.status === "FAILED" && msg.deliveryStatus !== "DELIVERED" && msg.deliveryStatus !== "READ") ||
    incomingRank > currentRank;

  if (isHigherProgression) {
    await tx
      .update(whatsappMessages)
      .set({
        deliveryStatus: params.status,
        ...(params.status === "SENT" && !msg.sentAt ? { sentAt: params.eventTimestamp } : {}),
        ...(params.status === "DELIVERED" && !msg.deliveredAt ? { deliveredAt: params.eventTimestamp } : {}),
        ...(params.status === "READ"
          ? {
              deliveredAt: msg.deliveredAt ?? params.eventTimestamp,
              readAt: params.eventTimestamp,
            }
          : {}),
        ...(params.status === "FAILED"
          ? {
              errorCode: params.errorCode ?? msg.errorCode,
              errorMessage: params.errorMessage ?? "Delivery failed",
              billingStatus: params.providerBillable === true ? msg.billingStatus : "WAIVED_FAILED",
            }
          : {}),
      })
      .where(eq(whatsappMessages.id, msg.id));
  }

  // Should we settle billing now?
  // Charge ONLY once on DELIVERED / READ (or if provider explicitly says providerBillable === true on non-failed, or if failed had explicit billable rule)
  const shouldBill =
    msg.billingStatus === "UNBILLED" &&
    ((params.status === "DELIVERED" || params.status === "READ")
      ? params.providerBillable !== false
      : params.status === "FAILED" && params.providerBillable === true);

  if (!shouldBill) {
    return { found: true, billed: false, status: msg.deliveryStatus };
  }

  // Resolve active rate card at delivery timestamp (zero hardcoded pricing)
  const category = (msg.messageCategory || "UTILITY") as WhatsappMessageCategory;
  const rateCard = await resolveApplicableRateCard(tx, {
    providerType: (msg.providerType || "META_CLOUD") as WhatsappProviderType,
    recipientCountry: msg.recipientCountry || "IN",
    messageCategory: category,
    atDate: params.eventTimestamp,
  });

  const { wallet, entitlement } = await ensureTenantWhatsappWallet(tx, msg.organizationId);
  const weight = resolveCreditWeight(category, entitlement.creditWeightsJson);

  let nextRemaining = wallet.remainingCredits;
  const tempExtValid =
    wallet.temporaryExtensionCredits > 0 &&
    (!wallet.temporaryExtensionUntil || wallet.temporaryExtensionUntil > new Date());
  let nextTempExt = wallet.temporaryExtensionCredits;
  if (nextRemaining >= weight) {
    nextRemaining -= weight;
  } else if (tempExtValid) {
    const remainderNeeded = weight - nextRemaining;
    nextRemaining = 0;
    nextTempExt = Math.max(0, nextTempExt - remainderNeeded);
  } else {
    nextRemaining = 0;
  }

  const nextUsed = wallet.usedCredits + weight;
  const totalPool = Math.max(1, wallet.monthlyAllowanceCredits + wallet.bonusCredits);
  const newUsagePct = Math.round((nextUsed / totalPool) * 100);

  // Threshold alerts & auto-pause at 100%
  const thresholds = (wallet.thresholdNotifiedJson || {}) as Record<string, boolean>;
  const updatedThresholds = { ...thresholds };
  for (const pct of [50, 80, 90, 100]) {
    if (newUsagePct >= pct && !updatedThresholds[String(pct)]) {
      updatedThresholds[String(pct)] = true;
      await tx.insert(whatsappAuditLogs).values({
        organizationId: msg.organizationId,
        actorType: "SYSTEM",
        action: `whatsapp.threshold.${pct}_pct`,
        entityType: "tenant_whatsapp_wallet",
        entityId: wallet.id,
        details: { usedCredits: nextUsed, totalPool, usagePct: newUsagePct },
      });
    }
  }

  const shouldAutoPauseAt100 =
    nextRemaining === 0 && nextTempExt === 0 && entitlement.overagePolicy === "BLOCK";

  await tx
    .update(tenantWhatsappWallets)
    .set({
      usedCredits: nextUsed,
      remainingCredits: nextRemaining,
      temporaryExtensionCredits: nextTempExt,
      marketingUsedCount:
        category === "MARKETING" ? wallet.marketingUsedCount + 1 : wallet.marketingUsedCount,
      thresholdNotifiedJson: updatedThresholds,
      ...(shouldAutoPauseAt100
        ? { isPaused: true, pauseReason: "Monthly WhatsApp credits 100% exhausted" }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(tenantWhatsappWallets.id, wallet.id));

  const periodKey = currentMonthPeriodKey(params.eventTimestamp);
  const [ledgerEntry] = await tx
    .insert(whatsappWalletLedger)
    .values({
      organizationId: msg.organizationId,
      walletId: wallet.id,
      entryType: "USAGE_DEBIT",
      creditsDelta: -weight,
      balanceAfter: nextRemaining,
      periodKey,
      referenceId: msg.id,
      idempotencyKey: `usage_debit:${msg.id}`,
      actorType: "SYSTEM",
      note: `Delivered ${category} message (${msg.templateKey})`,
    })
    .onConflictDoNothing()
    .returning();

  if (!ledgerEntry) {
    return { found: true, billed: false, deduplicated: true };
  }

  const estimatedCostMicros = rateCard?.effectiveCostMicros ?? 0;
  const currency = rateCard?.currency ?? msg.currency ?? "INR";

  const [usageRec] = await tx
    .insert(whatsappUsageRecords)
    .values({
      organizationId: msg.organizationId,
      branchId: msg.branchId,
      messageId: msg.id,
      walletLedgerId: ledgerEntry.id,
      rateCardId: rateCard?.id ?? null,
      periodKey,
      providerType: msg.providerType || "META_CLOUD",
      recipientCountry: msg.recipientCountry || "IN",
      messageCategory: category,
      creditsDebited: weight,
      estimatedCostMicros,
      currency,
      providerBillable: true,
      pricingCategory: params.pricingCategory ?? category,
      billedAt: params.eventTimestamp,
    })
    .returning();

  // Separate provider cost ledger entry (never merged with tenant usage credits)
  await tx.insert(whatsappProviderCosts).values({
    organizationId: msg.organizationId,
    usageRecordId: usageRec.id,
    periodKey,
    providerType: msg.providerType || "META_CLOUD",
    currency,
    estimatedCostMicros,
  });

  await tx
    .update(whatsappMessages)
    .set({
      creditsCharged: weight,
      walletLedgerId: ledgerEntry.id,
      rateCardId: rateCard?.id ?? null,
      estimatedCostMicros,
      currency,
      billingStatus: "BILLED",
      providerBillable: true,
      pricingCategory: params.pricingCategory ?? category,
    })
    .where(eq(whatsappMessages.id, msg.id));

  return { found: true, billed: true, creditsDebited: weight, estimatedCostMicros };
}

/**
 * Audited super-admin action: promotional credits, credit adjustments, temporary extensions,
 * pause/resume kill switch, or custom daily/monthly limit overrides.
 */
export async function adminAdjustTenantWhatsappWallet(params: {
  organizationId: string;
  adminId: string;
  action: "GRANT_CREDITS" | "TEMP_EXTENSION" | "PAUSE" | "RESUME" | "SET_OVERRIDES";
  creditsDelta?: number;
  extensionHours?: number;
  dailyLimitOverride?: number | null;
  monthlyLimitOverride?: number | null;
  marketingEnabledOverride?: boolean | null;
  reason: string;
}) {
  const db = getAdminDb();
  const { periodKey } = monthBoundsIst();

  return db.transaction(async (tx) => {
    const { wallet } = await ensureTenantWhatsappWallet(tx, params.organizationId);

    if (params.action === "PAUSE" || params.action === "RESUME") {
      const isPaused = params.action === "PAUSE";
      const [updated] = await tx
        .update(tenantWhatsappWallets)
        .set({
          isPaused,
          pauseReason: isPaused ? params.reason : null,
          updatedAt: new Date(),
        })
        .where(eq(tenantWhatsappWallets.id, wallet.id))
        .returning();

      await tx.insert(whatsappAuditLogs).values({
        organizationId: params.organizationId,
        actorType: "PLATFORM_ADMIN",
        actorId: params.adminId,
        action: `whatsapp.tenant.${params.action.toLowerCase()}`,
        entityType: "tenant_whatsapp_wallet",
        entityId: wallet.id,
        details: { reason: params.reason },
      });
      return updated;
    }

    if (params.action === "SET_OVERRIDES") {
      const [updated] = await tx
        .update(tenantWhatsappWallets)
        .set({
          ...(params.dailyLimitOverride !== undefined ? { dailyLimitOverride: params.dailyLimitOverride } : {}),
          ...(params.monthlyLimitOverride !== undefined ? { monthlyLimitOverride: params.monthlyLimitOverride } : {}),
          ...(params.marketingEnabledOverride !== undefined
            ? { marketingEnabledOverride: params.marketingEnabledOverride }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(tenantWhatsappWallets.id, wallet.id))
        .returning();

      await tx.insert(whatsappAuditLogs).values({
        organizationId: params.organizationId,
        actorType: "PLATFORM_ADMIN",
        actorId: params.adminId,
        action: "whatsapp.tenant.overrides_updated",
        entityType: "tenant_whatsapp_wallet",
        entityId: wallet.id,
        details: {
          dailyLimitOverride: params.dailyLimitOverride,
          monthlyLimitOverride: params.monthlyLimitOverride,
          marketingEnabledOverride: params.marketingEnabledOverride,
          reason: params.reason,
        },
      });
      return updated;
    }

    if (params.action === "TEMP_EXTENSION") {
      const extra = Math.max(1, params.creditsDelta ?? 100);
      const until = new Date(Date.now() + (params.extensionHours ?? 72) * 60 * 60 * 1000);
      const [updated] = await tx
        .update(tenantWhatsappWallets)
        .set({
          temporaryExtensionCredits: wallet.temporaryExtensionCredits + extra,
          temporaryExtensionUntil: until,
          isPaused: false,
          pauseReason: null,
          updatedAt: new Date(),
        })
        .where(eq(tenantWhatsappWallets.id, wallet.id))
        .returning();

      await tx.insert(whatsappWalletLedger).values({
        organizationId: params.organizationId,
        walletId: wallet.id,
        entryType: "TEMP_EXTENSION",
        creditsDelta: extra,
        balanceAfter: updated.remainingCredits + updated.temporaryExtensionCredits,
        periodKey,
        idempotencyKey: `temp_ext:${params.organizationId}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
        actorType: "PLATFORM_ADMIN",
        actorId: params.adminId,
        note: `${params.reason} (valid until ${until.toISOString()})`,
      });

      await tx.insert(whatsappAuditLogs).values({
        organizationId: params.organizationId,
        actorType: "PLATFORM_ADMIN",
        actorId: params.adminId,
        action: "whatsapp.tenant.temp_extension",
        entityType: "tenant_whatsapp_wallet",
        entityId: wallet.id,
        details: { extra, until, reason: params.reason },
      });
      return updated;
    }

    // GRANT_CREDITS (positive promo credit or positive/negative admin adjustment)
    const delta = params.creditsDelta ?? 0;
    const nextBonus = Math.max(0, wallet.bonusCredits + delta);
    const nextRemaining = Math.max(0, wallet.remainingCredits + delta);
    const [updated] = await tx
      .update(tenantWhatsappWallets)
      .set({
        bonusCredits: nextBonus,
        remainingCredits: nextRemaining,
        ...(nextRemaining > 0 && wallet.isPaused ? { isPaused: false, pauseReason: null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tenantWhatsappWallets.id, wallet.id))
      .returning();

    await tx.insert(whatsappWalletLedger).values({
      organizationId: params.organizationId,
      walletId: wallet.id,
      entryType: delta >= 0 ? "PROMO_CREDIT" : "ADMIN_ADJUSTMENT",
      creditsDelta: delta,
      balanceAfter: nextRemaining,
      periodKey,
      idempotencyKey: `admin_adj:${params.organizationId}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
      actorType: "PLATFORM_ADMIN",
      actorId: params.adminId,
      note: params.reason,
    });

    await tx.insert(whatsappAuditLogs).values({
      organizationId: params.organizationId,
      actorType: "PLATFORM_ADMIN",
      actorId: params.adminId,
      action: "whatsapp.tenant.credits_adjusted",
      entityType: "tenant_whatsapp_wallet",
      entityId: wallet.id,
      details: { delta, balanceAfter: nextRemaining, reason: params.reason },
    });

    return updated;
  });
}

export async function getTenantWalletSummary(db: DbClient, organizationId: string) {
  const { wallet, entitlement, planCode, subStatus } = await ensureTenantWhatsappWallet(
    db,
    organizationId
  );
  const ledger = await db
    .select()
    .from(whatsappWalletLedger)
    .where(eq(whatsappWalletLedger.organizationId, organizationId))
    .orderBy(desc(whatsappWalletLedger.createdAt))
    .limit(50);

  return { wallet, entitlement, planCode, subStatus, ledger };
}
