import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { and, eq } from "drizzle-orm";
import { getAdminDb, withTenant, closeDbPools } from "@/db/client";
import {
  branches,
  cashCollections,
  cashPaymentRequests,
  enquiries,
  memberships,
  organizationSettings,
  organizations,
  organizationSubscriptions,
  paymentGatewayFeeConfigs,
  paymentOrders,
  paymentWebhookEvents,
  receipts,
  seatCategories,
  seats,
  students,
  usageCounters,
  users,
} from "@/db/schema";
import { getActivePlanByCode } from "@/server/subscriptions/service";
import { finalizeVerifiedPayment } from "@/server/finance/payment-settlement";

const dbUrl = process.env.DATABASE_URL;
const adminUrl = process.env.DATABASE_ADMIN_URL || dbUrl;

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
  "Enquiries, Cash Collection, Fee Config, Seat Activation & Webhook Integration",
  () => {
    let orgAId: string;
    let orgBId: string;
    let branchAId: string;
    let userA1Id: string;
    let userA2Id: string;
    let seatAId: string;
    let nonReservedSeatAId: string;
    let studentAId: string;
    let membershipAId: string;

    beforeAll(async () => {
      const db = getAdminDb();
      const freePlan = await getActivePlanByCode(db, "FREE");

      const [orgA] = await db
        .insert(organizations)
        .values({
          slug: `enh-org-a-${Date.now()}`,
          name: "Enhancement Test Library A",
          category: "PRIVATE_LIBRARY",
          ownerName: "Owner A",
          ownerMobileE164: "+919100000001",
          ownerEmail: `enh-a-${Date.now()}@test.in`,
          addressLine: "Addr A",
          city: "Patna",
          state: "Bihar",
          pinCode: "800001",
          status: "ACTIVE",
        })
        .returning();
      orgAId = orgA.id;

      const [orgB] = await db
        .insert(organizations)
        .values({
          slug: `enh-org-b-${Date.now()}`,
          name: "Enhancement Test Library B",
          category: "READING_ROOM",
          ownerName: "Owner B",
          ownerMobileE164: "+919100000002",
          ownerEmail: `enh-b-${Date.now()}@test.in`,
          addressLine: "Addr B",
          city: "Delhi",
          state: "Delhi",
          pinCode: "110001",
          status: "ACTIVE",
        })
        .returning();
      orgBId = orgB.id;

      for (const oId of [orgAId, orgBId]) {
        await db.insert(organizationSettings).values({ organizationId: oId });
        await db.insert(organizationSubscriptions).values({
          organizationId: oId,
          planId: freePlan.id,
          billingCycle: "FREE",
          status: "ACTIVE",
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date("2099-12-31T00:00:00Z"),
          isCurrent: true,
        });
        await db.insert(usageCounters).values({
          organizationId: oId,
          metricKey: "branches",
          periodKey: "LIFETIME",
          currentCount: 1,
        });
      }

      const [bA] = await db
        .insert(branches)
        .values({
          organizationId: orgAId,
          name: "Branch A",
          code: "MAIN",
          addressLine: "Boring Road",
          city: "Patna",
          state: "Bihar",
          pinCode: "800001",
          contactMobileE164: "+919100000001",
        })
        .returning();
      branchAId = bA.id;

      const [u1, u2] = await db
        .insert(users)
        .values([
          {
            organizationId: orgAId,
            fullName: "Manager One",
            email: `m1-${Date.now()}@test.in`,
            mobileE164: "+919100000011",
            passwordHash: "hash",
          },
          {
            organizationId: orgAId,
            fullName: "Owner Two",
            email: `m2-${Date.now()}@test.in`,
            mobileE164: "+919100000012",
            passwordHash: "hash",
          },
        ])
        .returning();
      userA1Id = u1.id;
      userA2Id = u2.id;

      const [catRes, catNonRes] = await db
        .insert(seatCategories)
        .values([
          {
            organizationId: orgAId,
            branchId: branchAId,
            name: "Reserved",
            isReservedType: true,
            defaultMonthlyFeePaise: 150000,
          },
          {
            organizationId: orgAId,
            branchId: branchAId,
            name: "Non-Reserved",
            isReservedType: false,
            defaultMonthlyFeePaise: 90000,
          },
        ])
        .returning();

      const [sRes, sNonRes] = await db
        .insert(seats)
        .values([
          {
            organizationId: orgAId,
            branchId: branchAId,
            categoryId: catRes.id,
            seatNumber: "R01",
          },
          {
            organizationId: orgAId,
            branchId: branchAId,
            categoryId: catNonRes.id,
            seatNumber: "NR01",
          },
        ])
        .returning();
      seatAId = sRes.id;
      nonReservedSeatAId = sNonRes.id;

      const [st] = await db
        .insert(students)
        .values({
          organizationId: orgAId,
          branchId: branchAId,
          studentCode: "STU-00001",
          fullName: "Cash Test Student",
          mobileE164: "+919100000055",
        })
        .returning();
      studentAId = st.id;

      const [mem] = await db
        .insert(memberships)
        .values({
          organizationId: orgAId,
          branchId: branchAId,
          studentId: studentAId,
          planNameSnapshot: "Full Time (Reserved)",
          selectedShift: "FULL_TIME",
          startDate: "2026-11-29",
          endDate: "2026-12-28",
          baseFeePaise: 150000,
          netPayablePaise: 150000,
          amountPaidPaise: 0,
          paymentStatus: "UNPAID",
          status: "PENDING_PAYMENT",
        })
        .returning();
      membershipAId = mem.id;
    });

    afterAll(async () => {
      if (canRunDbTests) {
        const db = getAdminDb();
        await db.update(organizations).set({ status: "ARCHIVED" }).where(eq(organizations.id, orgAId));
        await db.delete(organizations).where(eq(organizations.id, orgBId));
      }
      await closeDbPools();
    });

    it("enforces RLS isolation for enquiries & preserves NOT_JOINED records", async () => {
      const enq = await withTenant(orgAId, async (tx) => {
        const [created] = await tx
          .insert(enquiries)
          .values({
            organizationId: orgAId,
            branchId: branchAId,
            fullName: "Visitor Rohan",
            mobileE164: "+919100000077",
            preferredTiming: "Morning",
            visitTime: "10:00 AM",
            status: "PENDING",
          })
          .returning();

        await tx
          .update(enquiries)
          .set({ status: "NOT_JOINED", notJoinedReason: "Needs evening batch" })
          .where(eq(enquiries.id, created.id));
        return created;
      });

      // Tenant B must not see Tenant A's enquiry
      const seenByB = await withTenant(orgBId, (tx) =>
        tx.select().from(enquiries).where(eq(enquiries.id, enq.id))
      );
      expect(seenByB).toHaveLength(0);

      // History record still preserved in Tenant A
      const historyA = await withTenant(orgAId, (tx) =>
        tx.select().from(enquiries).where(eq(enquiries.id, enq.id))
      );
      expect(historyA[0].status).toBe("NOT_JOINED");
    });

    it("blocks allocating Non-Reserved physical seats", async () => {
      const { allocateSeatTransactional } = await import("@/server/seats/service");
      await expect(
        withTenant(orgAId, (tx) =>
          allocateSeatTransactional(tx, {
            organizationId: orgAId,
            branchId: branchAId,
            seatId: nonReservedSeatAId,
            studentId: studentAId,
          })
        )
      ).rejects.toThrow(/Reserved seats/i);
    });

    it("keeps membership PENDING_PAYMENT until cash verification, then activates & confirms seat atomically", async () => {
      // Create CASH_PENDING Drop Box request
      const reqRow = await withTenant(orgAId, async (tx) => {
        const [r] = await tx
          .insert(cashPaymentRequests)
          .values({
            organizationId: orgAId,
            branchId: branchAId,
            studentId: studentAId,
            membershipId: membershipAId,
            seatId: seatAId,
            paymentCode: "CASH-2026-0001024",
            amountPaise: 150000,
            collectionMethod: "DROP_BOX",
            status: "CASH_PENDING",
            expiresAt: new Date(Date.now() + 48 * 3600 * 1000),
          })
          .returning();
        return r;
      });

      // Before verification, membership is NOT PAID and seat R01 is still AVAILABLE
      const beforeSeat = await withTenant(orgAId, (tx) =>
        tx.select({ status: seats.status }).from(seats).where(eq(seats.id, seatAId))
      );
      expect(beforeSeat[0].status).toBe("AVAILABLE");

      // Finalize physical verification by Manager 2 (two-person audit)
      const settled = await withTenant(orgAId, async (tx) => {
        const res = await finalizeVerifiedPayment(tx, {
          organizationId: orgAId,
          branchId: branchAId,
          studentId: studentAId,
          amountPaise: 150000,
          paymentMethod: "CASH",
          verificationSource: "MANUAL_STAFF",
          idempotencyKey: `cash_req_${reqRow.id}`,
          externalReference: reqRow.paymentCode,
          gatewayName: "CASH",
          cashPaymentRequestId: reqRow.id,
          recordedBy: userA2Id,
          allocations: [{ membershipId: membershipAId, allocatedPaise: 150000 }],
          seatIdToConfirm: seatAId,
        });

        await tx.insert(cashCollections).values({
          organizationId: orgAId,
          branchId: branchAId,
          cashPaymentRequestId: reqRow.id,
          paymentId: res.payment.id,
          actualCountedPaise: 150000,
          collectionMethod: "DROP_BOX",
          collectedBy: userA1Id,
          verifiedBy: userA2Id,
        });

        await tx
          .update(cashPaymentRequests)
          .set({ status: "CASH_SUCCESS", paymentId: res.payment.id, verifiedBy: userA2Id })
          .where(eq(cashPaymentRequests.id, reqRow.id));

        return res;
      });

      expect(settled.payment.gatewayFeePaise).toBe(0);
      expect(settled.payment.netSettlementPaise).toBe(150000);
      expect(settled.receipt?.receiptNumber).toMatch(/^LIB-/);

      const afterMem = await withTenant(orgAId, (tx) =>
        tx.select().from(memberships).where(eq(memberships.id, membershipAId))
      );
      expect(afterMem[0].status).toBe("ACTIVE");
      expect(afterMem[0].paymentStatus).toBe("PAID");

      const afterSeat = await withTenant(orgAId, (tx) =>
        tx.select({ status: seats.status }).from(seats).where(eq(seats.id, seatAId))
      );
      expect(afterSeat[0].status).toBe("OCCUPIED");
    });

    it("applies configured gateway fee agreement & protects against duplicate webhook events", async () => {
      // Configure Razorpay 2% + 18% GST agreement
      await withTenant(orgAId, async (tx) => {
        await tx.insert(paymentGatewayFeeConfigs).values({
          organizationId: orgAId,
          provider: "RAZORPAY",
          paymentMethod: "ALL",
          gatewayPctBps: 200,
          fixedFeePaise: 0,
          gstPctBps: 1800,
          effectiveFrom: "2026-01-01",
          isActive: true,
        });
      });

      const order = await withTenant(orgAId, async (tx) => {
        const [o] = await tx
          .insert(paymentOrders)
          .values({
            organizationId: orgAId,
            branchId: branchAId,
            studentId: studentAId,
            membershipId: membershipAId,
            provider: "RAZORPAY",
            gatewayOrderId: `order_rzp_${Date.now()}`,
            amountPaise: 150000,
            status: "CREATED",
            idempotencyKey: `idemp_ord_${Date.now()}`,
          })
          .returning();
        return o;
      });

      const db = getAdminDb();
      const evtId = `evt_rzp_dup_${Date.now()}`;
      const [ins1] = await db
        .insert(paymentWebhookEvents)
        .values({
          provider: "RAZORPAY",
          providerEventId: evtId,
          eventType: "payment.captured",
          signatureValid: true,
          payload: { id: evtId },
          status: "PROCESSED",
        })
        .onConflictDoNothing()
        .returning();
      expect(ins1).toBeTruthy();

      // Duplicate webhook event with same providerEventId must deduplicate
      const ins2 = await db
        .insert(paymentWebhookEvents)
        .values({
          provider: "RAZORPAY",
          providerEventId: evtId,
          eventType: "payment.captured",
          signatureValid: true,
          payload: { id: evtId },
          status: "PROCESSED",
        })
        .onConflictDoNothing()
        .returning();
      expect(ins2).toHaveLength(0);

      // Renew via verified gateway settlement
      const renewal = await withTenant(orgAId, (tx) =>
        finalizeVerifiedPayment(tx, {
          organizationId: orgAId,
          branchId: branchAId,
          studentId: studentAId,
          amountPaise: 150000,
          paymentMethod: "RAZORPAY",
          verificationSource: "GATEWAY_VERIFIED",
          idempotencyKey: `order_RAZORPAY_${order.gatewayOrderId}`,
          externalReference: "pay_test_123",
          gatewayName: "RAZORPAY",
          gatewayEventId: evtId,
          paymentOrderId: order.id,
          allocations: [{ membershipId: membershipAId, allocatedPaise: 150000 }],
        })
      );

      expect(renewal.payment.gatewayFeePaise).toBe(3000);
      expect(renewal.payment.gatewayGstPaise).toBe(540);
      expect(renewal.payment.netSettlementPaise).toBe(146460);

      const rcptCount = await withTenant(orgAId, (tx) =>
        tx.select().from(receipts).where(and(eq(receipts.paymentId, renewal.payment.id)))
      );
      expect(rcptCount).toHaveLength(1);
    });
  }
);
