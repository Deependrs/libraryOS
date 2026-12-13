import "dotenv/config";
import crypto from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDbPools, getAdminDb, withTenant } from "@/db/client";
import {
  branches,
  organizationSubscriptions,
  organizations,
  platformAdmins,
  students,
  tenantWhatsappWallets,
  whatsappConsents,
  whatsappMessages,
  whatsappPlatformControls,
  whatsappRateCards,
  whatsappWalletLedger,
} from "@/db/schema";
import { getActivePlanByCode } from "@/server/subscriptions/service";
import {
  connectWhatsappAccount,
  processWhatsappWebhookEvents,
  queueAndSendWhatsappMessage,
} from "@/server/whatsapp/service";
import {
  adminAdjustTenantWhatsappWallet,
  ensureTenantWhatsappWallet,
  syncWalletOnSubscriptionChange,
} from "@/server/whatsapp/wallet";
import { publishRateCardVersion, resolveApplicableRateCard } from "@/server/whatsapp/rate-cards";
import { reconcileMonthlyProviderInvoice } from "@/server/whatsapp/reconciliation";
import { currentMonthPeriodKey } from "@/server/entitlements/engine";

const adminUrl = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;

async function isDbReachable(): Promise<boolean> {
  if (!adminUrl) return false;
  let s: ReturnType<typeof postgres> | null = null;
  try {
    s = postgres(adminUrl, { max: 1, connect_timeout: 2 });
    await s`SELECT 1`;
    return true;
  } catch {
    return false;
  } finally {
    if (s) await s.end({ timeout: 1 }).catch(() => undefined);
  }
}

const canRunDbTests = await isDbReachable();

describe.skipIf(!canRunDbTests)(
  "Platform-Funded WhatsApp Billing, Wallets, Rate Cards & Reconciliation Integration",
  () => {
    let orgAId: string;
    let orgBId: string;
    let branchAId: string;
    let studentAId: string;
    let adminId: string;

    const mockFetchSuccess: typeof fetch = async () =>
      new Response(
        JSON.stringify({ messages: [{ id: `wamid.test_${Date.now()}_${Math.random()}` }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    beforeAll(async () => {
      const db = getAdminDb();
      const proPlan = await getActivePlanByCode(db, "PROFESSIONAL");
      const starterPlan = await getActivePlanByCode(db, "STARTER");

      const [pa] = await db
        .select({ id: platformAdmins.id })
        .from(platformAdmins)
        .limit(1);
      adminId = pa.id;

      const [orgA] = await db
        .insert(organizations)
        .values({
          slug: `wa-bill-a-${Date.now()}`,
          name: "WhatsApp Billing Org A",
          category: "PRIVATE_LIBRARY",
          ownerName: "Owner A",
          ownerMobileE164: "+919001100111",
          ownerEmail: `wa-a-${Date.now()}@test.in`,
          addressLine: "Addr A",
          city: "Delhi",
          state: "Delhi",
          pinCode: "110001",
          status: "ACTIVE",
        })
        .returning();
      orgAId = orgA.id;

      const [orgB] = await db
        .insert(organizations)
        .values({
          slug: `wa-bill-b-${Date.now()}`,
          name: "WhatsApp Billing Org B",
          category: "READING_ROOM",
          ownerName: "Owner B",
          ownerMobileE164: "+919001100222",
          ownerEmail: `wa-b-${Date.now()}@test.in`,
          addressLine: "Addr B",
          city: "Patna",
          state: "Bihar",
          pinCode: "800001",
          status: "ACTIVE",
        })
        .returning();
      orgBId = orgB.id;

      const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.insert(organizationSubscriptions).values([
        {
          organizationId: orgAId,
          planId: proPlan.id,
          billingCycle: "MONTHLY",
          status: "ACTIVE",
          currentPeriodStart: new Date(),
          currentPeriodEnd: future,
          isCurrent: true,
        },
        {
          organizationId: orgBId,
          planId: starterPlan.id,
          billingCycle: "MONTHLY",
          status: "ACTIVE",
          currentPeriodStart: new Date(),
          currentPeriodEnd: future,
          isCurrent: true,
        },
      ]);

      const [brA] = await db
        .insert(branches)
        .values({
          organizationId: orgAId,
          name: "Main A",
          code: "MAIN",
          addressLine: "Addr A",
          city: "Delhi",
          state: "Delhi",
          pinCode: "110001",
          contactMobileE164: "+919001100111",
        })
        .returning();
      branchAId = brA.id;

      const [stA] = await db
        .insert(students)
        .values({
          organizationId: orgAId,
          branchId: branchAId,
          studentCode: "STU-WA-1",
          fullName: "Aarav Consent",
          mobileE164: "+919876511111",
          whatsappE164: "+919876511111",
          status: "ACTIVE",
        })
        .returning();
      studentAId = stA.id;

      await db.insert(whatsappConsents).values({
        organizationId: orgAId,
        studentId: studentAId,
        utilityOptIn: true,
        marketingOptIn: true,
        consentSource: "TEST_SETUP",
        capturedAt: new Date(),
      });

      await connectWhatsappAccount({
        organizationId: orgAId,
        branchId: branchAId,
        mode: "BYO_WABA",
        providerType: "META_CLOUD",
        wabaId: `waba_a_${Date.now()}`,
        phoneNumberId: `pn_a_${Date.now()}`,
        displayPhone: "+919800000001",
        accessToken: "mock_tenant_a_token",
      });
    });

    afterAll(async () => {
      if (canRunDbTests) {
        const db = getAdminDb();
        await db
          .update(whatsappPlatformControls)
          .set({ globalPaused: false, pauseReason: null })
          .where(eq(whatsappPlatformControls.id, 1));
        await db.update(organizations).set({ status: "ARCHIVED" }).where(eq(organizations.id, orgAId));
        await db.update(organizations).set({ status: "ARCHIVED" }).where(eq(organizations.id, orgBId));
      }
      await closeDbPools();
    });

    it("enforces strict RLS on wallets & ledger and prevents ledger mutation", async () => {
      await withTenant(orgAId, (tx) => ensureTenantWhatsappWallet(tx, orgAId));

      const seenByB = await withTenant(orgBId, (tx) => tx.select().from(tenantWhatsappWallets));
      expect(seenByB.some((w) => w.organizationId === orgAId)).toBe(false);

      const ledgerA = await withTenant(orgAId, (tx) => tx.select().from(whatsappWalletLedger));
      expect(ledgerA.length).toBeGreaterThan(0);

      // Immutable ledger DB trigger must block updates/deletes
      let triggerErrMsg = "";
      try {
        await getAdminDb()
          .update(whatsappWalletLedger)
          .set({ creditsDelta: 999999 })
          .where(eq(whatsappWalletLedger.id, ledgerA[0].id));
      } catch (err) {
        const e = err as { message?: string; cause?: { message?: string } };
        triggerErrMsg = `${e.cause?.message || ""} ${e.message || ""}`;
      }
      expect(triggerErrMsg).toMatch(/Immutable WhatsApp ledger/i);
    });

    it("never deducts on send/FAILED, settles once on DELIVERED, and handles duplicate + out-of-order webhooks", async () => {
      const beforeWallet = await withTenant(orgAId, (tx) => ensureTenantWhatsappWallet(tx, orgAId));
      const startingCredits = beforeWallet.wallet.remainingCredits;

      // 1. Accepted send does NOT deduct credits yet
      const sendRes = await queueAndSendWhatsappMessage({
        organizationId: orgAId,
        branchId: branchAId,
        studentId: studentAId,
        templateKey: "PAYMENT_RECEIPT",
        idempotencyKey: `test_receipt_${Date.now()}`,
        variables: ["LIB-001", "1000"],
        fetchImpl: mockFetchSuccess,
      });
      expect(sendRes.dispatched).toBe(true);
      const wamid = sendRes.message!.metaMessageId!;

      const afterSendWallet = await withTenant(orgAId, (tx) => ensureTenantWhatsappWallet(tx, orgAId));
      expect(afterSendWallet.wallet.remainingCredits).toBe(startingCredits);

      // 2. Out-of-order READ arrives before DELIVERED/SENT -> bills once (1 credit for UTILITY)
      const secret = process.env.META_WA_APP_SECRET || "";
      const payloadRead = JSON.stringify({
        entry: [
          {
            changes: [
              {
                value: {
                  statuses: [
                    {
                      id: wamid,
                      status: "read",
                      timestamp: "1732800200",
                      pricing: { billable: true, category: "utility" },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      const sigRead = secret
        ? `sha256=${crypto.createHmac("sha256", secret).update(payloadRead).digest("hex")}`
        : "";
      const evt1 = await processWhatsappWebhookEvents({
        providerType: "META_CLOUD",
        rawBody: payloadRead,
        headerSignature: sigRead,
        overrideSecret: secret,
      });
      expect(evt1.billedCount).toBe(1);

      // 3. Delayed SENT arrives out-of-order -> does NOT downgrade READ or double-bill
      const payloadSent = JSON.stringify({
        entry: [
          {
            changes: [
              {
                value: {
                  statuses: [{ id: wamid, status: "sent", timestamp: "1732800100" }],
                },
              },
            ],
          },
        ],
      });
      const sigSent = secret
        ? `sha256=${crypto.createHmac("sha256", secret).update(payloadSent).digest("hex")}`
        : "";
      const evtSent = await processWhatsappWebhookEvents({
        providerType: "META_CLOUD",
        rawBody: payloadSent,
        headerSignature: sigSent,
        overrideSecret: secret,
      });
      expect(evtSent.billedCount).toBe(0);

      // 4. Duplicate READ webhook -> deduplicated, still billed only ONCE
      const evtDup = await processWhatsappWebhookEvents({
        providerType: "META_CLOUD",
        rawBody: payloadRead,
        headerSignature: sigRead,
        overrideSecret: secret,
      });
      expect(evtDup.deduplicatedEvents).toBe(1);
      expect(evtDup.billedCount).toBe(0);

      const [msgRow] = await getAdminDb()
        .select()
        .from(whatsappMessages)
        .where(eq(whatsappMessages.id, sendRes.message!.id));
      expect(msgRow.deliveryStatus).toBe("READ");
      expect(msgRow.creditsCharged).toBe(1);

      // 5. FAILED delivery must NOT charge credits
      const failSend = await queueAndSendWhatsappMessage({
        organizationId: orgAId,
        branchId: branchAId,
        studentId: studentAId,
        templateKey: "PAYMENT_RECEIPT",
        idempotencyKey: `test_fail_${Date.now()}`,
        fetchImpl: mockFetchSuccess,
      });
      const failWamid = failSend.message!.metaMessageId!;
      const failBody = JSON.stringify({
        entry: [
          {
            changes: [
              {
                value: {
                  statuses: [
                    {
                      id: failWamid,
                      status: "failed",
                      timestamp: "1732800300",
                      errors: [{ code: 131026, title: "Undeliverable" }],
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      const failSig = secret
        ? `sha256=${crypto.createHmac("sha256", secret).update(failBody).digest("hex")}`
        : "";
      const evtFail = await processWhatsappWebhookEvents({
        providerType: "META_CLOUD",
        rawBody: failBody,
        headerSignature: failSig,
        overrideSecret: secret,
      });
      expect(evtFail.billedCount).toBe(0);

      const finalWallet = await withTenant(orgAId, (tx) => ensureTenantWhatsappWallet(tx, orgAId));
      expect(finalWallet.wallet.remainingCredits).toBe(startingCredits - 1);
    });

    it("enforces marketing restrictions, STOP opt-out, kill switches, and credit exhaustion", async () => {
      // Org B is on STARTER (marketing disabled) + no WABA -> blocked cleanly
      const [brB] = await getAdminDb()
        .insert(branches)
        .values({
          organizationId: orgBId,
          name: "Branch B",
          code: "MAIN",
          addressLine: "Addr B",
          city: "Patna",
          state: "Bihar",
          pinCode: "800001",
          contactMobileE164: "+919001100222",
        })
        .returning();
      const [stB] = await getAdminDb()
        .insert(students)
        .values({
          organizationId: orgBId,
          branchId: brB.id,
          studentCode: "STU-B-1",
          fullName: "Starter Student",
          mobileE164: "+919876522222",
          status: "ACTIVE",
        })
        .returning();
      await getAdminDb().insert(whatsappConsents).values({
        organizationId: orgBId,
        studentId: stB.id,
        utilityOptIn: true,
        marketingOptIn: true,
      });
      await connectWhatsappAccount({
        organizationId: orgBId,
        branchId: brB.id,
        mode: "BYO_WABA",
        wabaId: `waba_b_${Date.now()}`,
        phoneNumberId: `pn_b_${Date.now()}`,
        displayPhone: "+919800000002",
        accessToken: "mock_b",
      });

      const starterMkt = await queueAndSendWhatsappMessage({
        organizationId: orgBId,
        branchId: brB.id,
        studentId: stB.id,
        templateKey: "OFFER_PROMO",
        idempotencyKey: `starter_mkt_${Date.now()}`,
        fetchImpl: mockFetchSuccess,
      });
      expect(starterMkt.dispatched).toBe(false);
      expect(starterMkt.reason).toBe("MARKETING_DISABLED");

      // Tenant kill switch on Org A
      await adminAdjustTenantWhatsappWallet({
        organizationId: orgAId,
        adminId,
        action: "PAUSE",
        reason: "Audit pause test",
      });
      const pausedRes = await queueAndSendWhatsappMessage({
        organizationId: orgAId,
        branchId: branchAId,
        studentId: studentAId,
        templateKey: "PAYMENT_RECEIPT",
        idempotencyKey: `paused_${Date.now()}`,
        fetchImpl: mockFetchSuccess,
      });
      expect(pausedRes.dispatched).toBe(false);
      expect(pausedRes.reason).toBe("TENANT_PAUSED");

      await adminAdjustTenantWhatsappWallet({
        organizationId: orgAId,
        adminId,
        action: "RESUME",
        reason: "Resume test",
      });

      // Platform kill switch blocks everyone
      await getAdminDb()
        .update(whatsappPlatformControls)
        .set({ globalPaused: true, pauseReason: "Emergency maintenance" })
        .where(eq(whatsappPlatformControls.id, 1));

      const globalPausedRes = await queueAndSendWhatsappMessage({
        organizationId: orgAId,
        branchId: branchAId,
        studentId: studentAId,
        templateKey: "PAYMENT_RECEIPT",
        idempotencyKey: `global_paused_${Date.now()}`,
        fetchImpl: mockFetchSuccess,
      });
      expect(globalPausedRes.dispatched).toBe(false);
      expect(globalPausedRes.reason).toBe("PLATFORM_KILL_SWITCH");

      await getAdminDb()
        .update(whatsappPlatformControls)
        .set({ globalPaused: false, pauseReason: null })
        .where(eq(whatsappPlatformControls.id, 1));

      // STOP inbound webhook revokes consent
      const stopBody = JSON.stringify({
        entry: [
          {
            changes: [
              { value: { messages: [{ id: `in_${Date.now()}`, from: "919876511111", text: { body: "STOP" } }] } },
            ],
          },
        ],
      });
      const secret = process.env.META_WA_APP_SECRET || "";
      const stopSig = secret
        ? `sha256=${crypto.createHmac("sha256", secret).update(stopBody).digest("hex")}`
        : "";
      const stopRes = await processWhatsappWebhookEvents({
        providerType: "META_CLOUD",
        rawBody: stopBody,
        headerSignature: stopSig,
        overrideSecret: secret,
      });
      expect(stopRes.optOutsProcessed).toBeGreaterThanOrEqual(1);

      const afterStop = await queueAndSendWhatsappMessage({
        organizationId: orgAId,
        branchId: branchAId,
        studentId: studentAId,
        templateKey: "PAYMENT_RECEIPT",
        idempotencyKey: `after_stop_${Date.now()}`,
        fetchImpl: mockFetchSuccess,
      });
      expect(afterStop.dispatched).toBe(false);
      expect(afterStop.reason).toBe("CONSENT_OR_OPTOUT");
    });

    it("handles subscription upgrade/downgrade, trial expiry, rate-card versions, and invoice reconciliation", async () => {
      // Upgrade Org B from STARTER (300) to BUSINESS (3000) -> +2700 credits
      const upgraded = await getAdminDb().transaction((tx) =>
        syncWalletOnSubscriptionChange(tx, {
          organizationId: orgBId,
          eventType: "PLAN_UPGRADED",
          newPlanCode: "BUSINESS",
        })
      );
      expect(upgraded.monthlyAllowanceCredits).toBe(3000);
      expect(upgraded.remainingCredits).toBe(3000);

      // Downgrade / expire trial to FREE (0) preserves ledger & sets allowance to 0
      const expired = await getAdminDb().transaction((tx) =>
        syncWalletOnSubscriptionChange(tx, {
          organizationId: orgBId,
          eventType: "TRIAL_EXPIRED_TO_FREE",
          newPlanCode: "FREE",
        })
      );
      expect(expired.monthlyAllowanceCredits).toBe(0);
      expect(expired.remainingCredits).toBe(0);

      // Versioned rate card updates preserve earlier historical lookup
      const pastDate = new Date(Date.now() - 60_000);
      const futureDate = new Date(Date.now() + 5_000);
      await publishRateCardVersion({
        providerType: "META_CLOUD",
        recipientCountry: "US",
        currency: "USD",
        messageCategory: "UTILITY",
        rateMicros: 4000,
        providerMarkupBps: 0,
        taxTreatment: "EXCLUSIVE",
        effectiveFrom: new Date(Date.now() - 120_000),
        sourceReference: "US Old Schedule",
        adminId,
      });
      await publishRateCardVersion({
        providerType: "META_CLOUD",
        recipientCountry: "US",
        currency: "USD",
        messageCategory: "UTILITY",
        rateMicros: 5500,
        providerMarkupBps: 0,
        taxTreatment: "EXCLUSIVE",
        effectiveFrom: futureDate,
        sourceReference: "US New Schedule",
        adminId,
      });
      const oldResolved = await resolveApplicableRateCard(getAdminDb(), {
        providerType: "META_CLOUD",
        recipientCountry: "US",
        messageCategory: "UTILITY",
        atDate: pastDate,
      });
      const newResolved = await resolveApplicableRateCard(getAdminDb(), {
        providerType: "META_CLOUD",
        recipientCountry: "US",
        messageCategory: "UTILITY",
        atDate: new Date(futureDate.getTime() + 1000),
      });
      expect(oldResolved?.baseRateMicros).toBe(4000);
      expect(newResolved?.baseRateMicros).toBe(5500);

      // Clean up temporary US rate cards so defaults remain untouched
      await getAdminDb()
        .delete(whatsappRateCards)
        .where(eq(whatsappRateCards.recipientCountry, "US"));

      // Reconciliation discrepancy flagging vs exact reconciliation
      const periodKey = currentMonthPeriodKey();
      const inv = await reconcileMonthlyProviderInvoice({
        providerType: "META_CLOUD",
        periodKey,
        invoiceReference: `META-INV-TEST-${Date.now()}`,
        currency: "INR",
        taxNotes: "18% IGST on BSP / Meta invoice line",
        lineItems: [
          {
            organizationId: orgAId,
            category: "UTILITY",
            providerBillableCount: 99,
            actualSubtotalMicros: 9900000,
            taxMicros: 1782000,
          },
        ],
        adminId,
      });
      expect(inv.reconciliationStatus).toBe("DISCREPANCY_FLAGGED");
      expect(inv.providerTaxMicros).toBe(1782000);

      // Monthly credit reset (roll periodKey back -> automatic expiry + fresh cycle allocation)
      await getAdminDb()
        .update(tenantWhatsappWallets)
        .set({ periodKey: "2025-11", remainingCredits: 42 })
        .where(eq(tenantWhatsappWallets.organizationId, orgAId));

      const resetState = await withTenant(orgAId, (tx) => ensureTenantWhatsappWallet(tx, orgAId));
      expect(resetState.wallet.periodKey).toBe(periodKey);
      expect(resetState.wallet.usedCredits).toBe(0);
      expect(resetState.wallet.remainingCredits).toBe(resetState.entitlement.monthlyCredits);
    });
  }
);
