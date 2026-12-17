import { and, desc, eq, lte, or } from "drizzle-orm";
import crypto from "node:crypto";
import { type DbClient, getAdminDb, withTenant } from "@/db/client";
import {
  organizations,
  organizationSubscriptions,
  subscriptionPlans,
  subscriptionEvents,
  subscriptionInvoices,
  subscriptionPayments,
  trialHistory,
  billingWebhooks,
  usageCounters,
  checkoutOrders,
} from "@/db/schema";
import { hmacSha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/api-response";
import { currentMonthPeriodKey, getOrgEntitlements } from "@/server/entitlements/engine";
import { syncWalletOnSubscriptionChange } from "@/server/whatsapp/wallet";

export function computeTrialFingerprints(params: {
  mobileE164: string;
  email: string;
  gstin?: string | null;
  ipAddress?: string | null;
}) {
  const secret = getEnv().TRIAL_FINGERPRINT_SECRET;
  return {
    mobileHmac: hmacSha256Hex(secret, params.mobileE164.trim()),
    emailHmac: hmacSha256Hex(secret, params.email.trim().toLowerCase()),
    gstinHmac: params.gstin ? hmacSha256Hex(secret, params.gstin.trim().toUpperCase()) : null,
    deviceIpHmac: params.ipAddress ? hmacSha256Hex(secret, params.ipAddress.trim()) : null,
  };
}

export async function checkTrialEligibility(
  db: DbClient,
  fingerprints: ReturnType<typeof computeTrialFingerprints>
): Promise<boolean> {
  const conditions = [
    eq(trialHistory.mobileHmac, fingerprints.mobileHmac),
    eq(trialHistory.emailHmac, fingerprints.emailHmac),
  ];
  if (fingerprints.gstinHmac) {
    conditions.push(eq(trialHistory.gstinHmac, fingerprints.gstinHmac));
  }

  const existing = await db
    .select({ id: trialHistory.id })
    .from(trialHistory)
    .where(or(...conditions))
    .limit(1);

  return existing.length === 0;
}

export async function getActivePlanByCode(db: DbClient, code: string) {
  const [plan] = await db
    .select()
    .from(subscriptionPlans)
    .where(and(eq(subscriptionPlans.code, code), eq(subscriptionPlans.isActiveForNew, true)))
    .orderBy(desc(subscriptionPlans.version))
    .limit(1);

  if (!plan) {
    throw new AppError("NOT_FOUND", `Active subscription plan '${code}' not found`, 404);
  }
  return plan;
}

/**
 * Transitions expired 7-day trials to the FREE plan without deleting ANY organization data.
 */
export async function processExpiredTrials(): Promise<{ transitionedCount: number }> {
  const db = getAdminDb();
  const now = new Date();

  const expiredTrials = await db
    .select({
      subId: organizationSubscriptions.id,
      orgId: organizationSubscriptions.organizationId,
      planId: organizationSubscriptions.planId,
    })
    .from(organizationSubscriptions)
    .where(
      and(
        eq(organizationSubscriptions.isCurrent, true),
        eq(organizationSubscriptions.status, "TRIALING"),
        lte(organizationSubscriptions.trialEndsAt, now)
      )
    );

  if (expiredTrials.length === 0) return { transitionedCount: 0 };

  const freePlan = await getActivePlanByCode(db, "FREE");
  let transitionedCount = 0;

  for (const trial of expiredTrials) {
    await db.transaction(async (tx) => {
      await tx
        .update(organizationSubscriptions)
        .set({ isCurrent: false, status: "EXPIRED", updatedAt: now })
        .where(eq(organizationSubscriptions.id, trial.subId));

      const farFuture = new Date("2099-12-31T23:59:59Z");
      const [newSub] = await tx
        .insert(organizationSubscriptions)
        .values({
          organizationId: trial.orgId,
          planId: freePlan.id,
          billingCycle: "FREE",
          status: "ACTIVE",
          currentPeriodStart: now,
          currentPeriodEnd: farFuture,
          isCurrent: true,
        })
        .returning();

      await tx
        .update(organizations)
        .set({ status: "ACTIVE", updatedAt: now })
        .where(eq(organizations.id, trial.orgId));

      await tx
        .update(trialHistory)
        .set({ outcome: "EXPIRED_TO_FREE", trialEndedAt: now })
        .where(eq(trialHistory.organizationId, trial.orgId));

      await tx.insert(subscriptionEvents).values({
        organizationId: trial.orgId,
        subscriptionId: newSub.id,
        eventType: "TRIAL_EXPIRED_TO_FREE",
        fromPlanId: trial.planId,
        toPlanId: freePlan.id,
        metadata: { reason: "7_day_trial_ended", dataPreserved: true },
      });

      await syncWalletOnSubscriptionChange(tx, {
        organizationId: trial.orgId,
        eventType: "TRIAL_EXPIRED_TO_FREE",
        newPlanCode: "FREE",
      });
    });
    transitionedCount += 1;
  }

  return { transitionedCount };
}

export async function getSubscriptionSummary(organizationId: string) {
  const ent = await getOrgEntitlements(organizationId);
  const counters = await withTenant(organizationId, async (tx) =>
    tx
      .select()
      .from(usageCounters)
      .where(eq(usageCounters.organizationId, organizationId))
  );

  const monthKey = currentMonthPeriodKey();
  const usageMap: Record<string, number> = {};
  for (const c of counters) {
    if (c.periodKey === "LIFETIME" || c.periodKey === monthKey) {
      usageMap[c.metricKey] = c.currentCount;
    }
  }

  return {
    entitlements: ent,
    usage: {
      branches: usageMap.branches ?? 0,
      seats: usageMap.seats ?? 0,
      active_students: usageMap.active_students ?? 0,
      staff_accounts: usageMap.staff_accounts ?? 0,
      whatsapp_sent: usageMap.whatsapp_sent ?? 0,
    },
  };
}

export async function initiatePlanCheckout(params: {
  organizationId: string;
  planCode: "STARTER" | "PROFESSIONAL" | "BUSINESS";
  billingCycle: "MONTHLY" | "ANNUAL";
}) {
  const db = getAdminDb();
  const plan = await getActivePlanByCode(db, params.planCode);
  const subtotalPaise =
    params.billingCycle === "ANNUAL" ? plan.annualPricePaise : plan.monthlyPricePaise;
  const gstPaise = Math.round((subtotalPaise * plan.gstRateBps) / 10000);
  const totalPaise = subtotalPaise + gstPaise;

  const env = getEnv();
  const razorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  if (!razorpayConfigured && env.NODE_ENV === "production") {
    throw new AppError(
      "GATEWAY_UNCONFIGURED",
      "Razorpay checkout credentials are required in production",
      503
    );
  }

  let razorpayOrderId: string | null = null;
  let checkoutToken: string | null = null;
  let checkoutProof: string | null = null;

  if (razorpayConfigured) {
    const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        amount: totalPaise,
        currency: "INR",
        receipt: `sub_${params.organizationId.slice(0, 8)}_${Date.now()}`,
        notes: {
          organization_id: params.organizationId,
          plan_code: params.planCode,
          plan_id: plan.id,
          billing_cycle: params.billingCycle,
          purpose: "SUBSCRIPTION_UPGRADE",
        },
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new AppError("INTERNAL_ERROR", `Razorpay order creation failed: ${txt}`, 502);
    }
    const orderData = (await res.json()) as { id: string };
    razorpayOrderId = orderData.id;
  } else {
    const exp = Date.now() + 20 * 60 * 1000;
    checkoutToken = `SUBCHK-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const payload = `SUB_UPGRADE|${params.organizationId}|${plan.id}|${params.billingCycle}|${totalPaise}|${checkoutToken}|${exp}`;
    const sig = hmacSha256Hex(env.SESSION_SECRET, payload);
    checkoutProof = Buffer.from(`${payload}|${sig}`, "utf8").toString("base64url");
  }

  await withTenant(params.organizationId, (tx) =>
    tx.insert(checkoutOrders).values({
      organizationId: params.organizationId,
      purpose: "SUBSCRIPTION_UPGRADE",
      planId: plan.id,
      billingCycle: params.billingCycle,
      provider: razorpayConfigured ? "RAZORPAY" : "DEV_CHECKOUT",
      gatewayOrderId: razorpayOrderId ?? checkoutToken!,
      amountPaise: totalPaise,
      status: "CREATED",
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      metadata: { planCode: plan.code },
    })
  );

  return {
    plan: {
      id: plan.id,
      code: plan.code,
      displayName: plan.displayName,
      version: plan.version,
    },
    billingCycle: params.billingCycle,
    subtotalPaise,
    gstPaise,
    totalPaise,
    currency: "INR",
    razorpayConfigured,
    razorpayKeyId: env.RAZORPAY_KEY_ID ?? null,
    razorpayOrderId,
    checkoutToken,
    checkoutProof,
  };
}

export async function activatePaidSubscription(params: {
  organizationId: string;
  planId: string;
  billingCycle: "MONTHLY" | "ANNUAL";
  gatewayPaymentId: string;
  gatewayOrderId?: string | null;
  amountPaise: number;
  subtotalPaise: number;
  gstPaise: number;
}) {
  const now = new Date();
  const periodEnd = new Date(now);
  if (params.billingCycle === "ANNUAL") {
    periodEnd.setFullYear(periodEnd.getFullYear() + 1);
  } else {
    periodEnd.setMonth(periodEnd.getMonth() + 1);
  }

  return withTenant(params.organizationId, async (tx) => {
    const [existingPayment] = await tx
      .select({ id: subscriptionPayments.id })
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.gatewayPaymentId, params.gatewayPaymentId))
      .limit(1);

    if (existingPayment) {
      throw new AppError("DUPLICATE_RECORD", "This payment has already been applied", 409);
    }

    if (params.gatewayOrderId) {
      const [chk] = await tx
        .select()
        .from(checkoutOrders)
        .where(
          and(
            eq(checkoutOrders.organizationId, params.organizationId),
            eq(checkoutOrders.gatewayOrderId, params.gatewayOrderId)
          )
        )
        .for("update")
        .limit(1);

      if (chk) {
        if (chk.purpose !== "SUBSCRIPTION_UPGRADE") {
          throw new AppError("VALIDATION_ERROR", "Order purpose mismatch", 400);
        }
        if (chk.status !== "CREATED") {
          throw new AppError("DUPLICATE_RECORD", "Checkout order has already been consumed", 409);
        }
        if (chk.expiresAt <= now) {
          throw new AppError("PAYMENT_PENDING", "Checkout order has expired", 402);
        }
        if (
          chk.planId !== params.planId ||
          chk.billingCycle !== params.billingCycle ||
          chk.amountPaise !== params.amountPaise
        ) {
          throw new AppError("VALIDATION_ERROR", "Order amount or plan mismatch", 402);
        }
        await tx
          .update(checkoutOrders)
          .set({
            status: "CONSUMED",
            gatewayPaymentId: params.gatewayPaymentId,
            consumedAt: now,
          })
          .where(eq(checkoutOrders.id, chk.id));
      }
    }

    const [currentSub] = await tx
      .select()
      .from(organizationSubscriptions)
      .where(
        and(
          eq(organizationSubscriptions.organizationId, params.organizationId),
          eq(organizationSubscriptions.isCurrent, true)
        )
      )
      .limit(1);

    if (currentSub) {
      await tx
        .update(organizationSubscriptions)
        .set({ isCurrent: false, updatedAt: now })
        .where(eq(organizationSubscriptions.id, currentSub.id));
    }

    const [newSub] = await tx
      .insert(organizationSubscriptions)
      .values({
        organizationId: params.organizationId,
        planId: params.planId,
        billingCycle: params.billingCycle,
        status: "ACTIVE",
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        isCurrent: true,
      })
      .returning();

    const invoiceNumber = `INV-${now.getFullYear()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const [invoice] = await tx
      .insert(subscriptionInvoices)
      .values({
        organizationId: params.organizationId,
        subscriptionId: newSub.id,
        invoiceNumber,
        subtotalPaise: params.subtotalPaise,
        gstPaise: params.gstPaise,
        totalPaise: params.amountPaise,
        status: "PAID",
        billingPeriodStart: now,
        billingPeriodEnd: periodEnd,
        paidAt: now,
      })
      .returning();

    await tx.insert(subscriptionPayments).values({
      organizationId: params.organizationId,
      invoiceId: invoice.id,
      amountPaise: params.amountPaise,
      status: "CAPTURED",
      gateway: "RAZORPAY",
      gatewayPaymentId: params.gatewayPaymentId,
      gatewayOrderId: params.gatewayOrderId ?? null,
      paidAt: now,
    });

    await tx
      .update(organizations)
      .set({ status: "ACTIVE", updatedAt: now })
      .where(eq(organizations.id, params.organizationId));

    if (currentSub?.status === "TRIALING") {
      await tx
        .update(trialHistory)
        .set({ outcome: "CONVERTED", trialEndedAt: now })
        .where(eq(trialHistory.organizationId, params.organizationId));
    }

    await tx.insert(subscriptionEvents).values({
      organizationId: params.organizationId,
      subscriptionId: newSub.id,
      eventType: "SUBSCRIPTION_ACTIVATED",
      fromPlanId: currentSub?.planId ?? null,
      toPlanId: params.planId,
      metadata: {
        billingCycle: params.billingCycle,
        gatewayPaymentId: params.gatewayPaymentId,
        invoiceNumber,
      },
    });

    const [activatedPlan] = await tx
      .select({ code: subscriptionPlans.code, monthlyPricePaise: subscriptionPlans.monthlyPricePaise })
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.id, params.planId))
      .limit(1);

    const [prevPlan] = currentSub?.planId
      ? await tx
          .select({ code: subscriptionPlans.code, monthlyPricePaise: subscriptionPlans.monthlyPricePaise })
          .from(subscriptionPlans)
          .where(eq(subscriptionPlans.id, currentSub.planId))
          .limit(1)
      : [null];

    const walletEventType =
      prevPlan && activatedPlan
        ? prevPlan.code === activatedPlan.code
          ? "SUBSCRIPTION_RENEWED"
          : activatedPlan.monthlyPricePaise >= prevPlan.monthlyPricePaise
            ? "PLAN_UPGRADED"
            : "PLAN_DOWNGRADED"
        : "SUBSCRIPTION_ACTIVATED";

    await syncWalletOnSubscriptionChange(tx, {
      organizationId: params.organizationId,
      eventType: walletEventType,
      newPlanCode: activatedPlan?.code ?? "FREE",
    });

    return { subscription: newSub, invoice };
  });
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return timingSafeEqualHex(expected, signature);
}

export async function processRazorpayWebhookIdempotent(params: {
  eventId: string;
  eventType: string;
  signatureValid: boolean;
  payload: Record<string, unknown>;
}) {
  // Never store deduplication event keys from unverified/forged webhook calls
  if (!params.signatureValid) {
    return { deduplicated: false, processed: false, reason: "Invalid webhook signature" };
  }

  const db = getAdminDb();

  // Deduplicate via unique (provider, provider_event_id)
  const inserted = await db
    .insert(billingWebhooks)
    .values({
      provider: "RAZORPAY",
      providerEventId: params.eventId,
      eventType: params.eventType,
      signatureValid: true,
      payload: params.payload,
      status: "RECEIVED",
      errorMessage: null,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length === 0) {
    return { deduplicated: true, processed: false };
  }

  const webhookRow = inserted[0];
  try {
    if (params.eventType === "payment.captured") {
      const entity = (params.payload as { payload?: { payment?: { entity?: Record<string, unknown> } } })
        ?.payload?.payment?.entity;
      const notes = (entity?.notes ?? {}) as Record<string, string>;
      if (notes.organization_id && notes.plan_id && notes.billing_cycle) {
        const amountPaise = Number(entity?.amount ?? 0);
        const [plan] = await db
          .select()
          .from(subscriptionPlans)
          .where(eq(subscriptionPlans.id, notes.plan_id))
          .limit(1);
        const gstRateBps = plan?.gstRateBps ?? 1800;
        const cycle = notes.billing_cycle === "ANNUAL" ? "ANNUAL" : "MONTHLY";
        const expectedSubtotal = plan
          ? cycle === "ANNUAL"
            ? plan.annualPricePaise
            : plan.monthlyPricePaise
          : Math.round(amountPaise / (1 + gstRateBps / 10000));
        const expectedGst = Math.round((expectedSubtotal * gstRateBps) / 10000);
        const expectedTotal = expectedSubtotal + expectedGst;

        if (plan && amountPaise !== expectedTotal) {
          throw new AppError(
            "VALIDATION_ERROR",
            `Subscription webhook amount (${amountPaise}) does not match expected total (${expectedTotal})`,
            400
          );
        }

        const gatewayPaymentId = String(entity?.id ?? params.eventId);
        const existingPay = await db
          .select({ id: subscriptionPayments.id })
          .from(subscriptionPayments)
          .where(eq(subscriptionPayments.gatewayPaymentId, gatewayPaymentId))
          .limit(1);

        if (existingPay.length === 0) {
          await activatePaidSubscription({
            organizationId: notes.organization_id,
            planId: notes.plan_id,
            billingCycle: cycle,
            gatewayPaymentId,
            gatewayOrderId: entity?.order_id ? String(entity.order_id) : null,
            amountPaise,
            subtotalPaise: expectedSubtotal,
            gstPaise: expectedGst,
          });
        }
      }
    } else if (params.eventType === "payment.failed") {
      const entity = (params.payload as { payload?: { payment?: { entity?: Record<string, unknown> } } })
        ?.payload?.payment?.entity;
      const orderId = entity?.order_id ? String(entity.order_id) : null;
      const notes = (entity?.notes ?? {}) as Record<string, string>;
      if (orderId && notes.organization_id) {
        await withTenant(notes.organization_id, (tx) =>
          tx
            .update(checkoutOrders)
            .set({ status: "FAILED" })
            .where(and(eq(checkoutOrders.gatewayOrderId, orderId), eq(checkoutOrders.status, "CREATED")))
        );
      }
    }

    await db
      .update(billingWebhooks)
      .set({ status: "PROCESSED", processedAt: new Date() })
      .where(eq(billingWebhooks.id, webhookRow.id));

    return { deduplicated: false, processed: true };
  } catch (err) {
    await db
      .update(billingWebhooks)
      .set({
        status: "FAILED",
        errorMessage: err instanceof Error ? err.message : "Webhook processing failed",
      })
      .where(eq(billingWebhooks.id, webhookRow.id));
    throw err;
  }
}
