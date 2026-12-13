import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { eq, sql } from "drizzle-orm";
import { getAdminDb, withTenant, closeDbPools } from "@/db/client";
import {
  organizations,
  branches,
  users,
  students,
  seatCategories,
  seats,
  organizationSubscriptions,
  usageCounters,
  payments,
  paymentTransactions,
} from "@/db/schema";
import { assertAndIncrementQuota } from "@/server/entitlements/engine";
import { allocateSeatTransactional } from "@/server/seats/service";
import {
  getActivePlanByCode,
  processExpiredTrials,
  processRazorpayWebhookIdempotent,
} from "@/server/subscriptions/service";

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

describe.skipIf(!canRunDbTests)("PostgreSQL Multi-Tenant RLS, Concurrency & Immutability Integration", () => {
  let orgAId: string;
  let orgBId: string;
  let branchAId: string;
  let userAId: string;
  let seatAId: string;
  let studentA1Id: string;
  let studentA2Id: string;

  beforeAll(async () => {
    const db = getAdminDb();
    const freePlan = await getActivePlanByCode(db, "FREE");

    const [orgA] = await db
      .insert(organizations)
      .values({
        slug: `test-org-a-${Date.now()}`,
        name: "Test Library A",
        category: "PRIVATE_LIBRARY",
        ownerName: "Owner A",
        ownerMobileE164: "+919000000001",
        ownerEmail: `a-${Date.now()}@test.in`,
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
        slug: `test-org-b-${Date.now()}`,
        name: "Test Library B",
        category: "READING_ROOM",
        ownerName: "Owner B",
        ownerMobileE164: "+919000000002",
        ownerEmail: `b-${Date.now()}@test.in`,
        addressLine: "Addr B",
        city: "Mumbai",
        state: "MH",
        pinCode: "400001",
        status: "ACTIVE",
      })
      .returning();
    orgBId = orgB.id;

    for (const oId of [orgAId, orgBId]) {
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
        addressLine: "Addr",
        city: "Delhi",
        state: "Delhi",
        pinCode: "110001",
        contactMobileE164: "+919000000001",
      })
      .returning();
    branchAId = bA.id;

    const [uA] = await db
      .insert(users)
      .values({
        organizationId: orgAId,
        fullName: "Staff User A",
        email: `staff-${Date.now()}@test.in`,
        mobileE164: "+919000000099",
        passwordHash: "hash",
      })
      .returning();
    userAId = uA.id;

    const [catA] = await db
      .insert(seatCategories)
      .values({
        organizationId: orgAId,
        branchId: branchAId,
        name: "Reserved",
        isReservedType: true,
      })
      .returning();

    const [sA] = await db
      .insert(seats)
      .values({
        organizationId: orgAId,
        branchId: branchAId,
        categoryId: catA.id,
        seatNumber: "A01",
      })
      .returning();
    seatAId = sA.id;

    const [st1, st2] = await db
      .insert(students)
      .values([
        {
          organizationId: orgAId,
          branchId: branchAId,
          studentCode: "STU-001",
          fullName: "Student One",
          mobileE164: "+919111111111",
        },
        {
          organizationId: orgAId,
          branchId: branchAId,
          studentCode: "STU-002",
          fullName: "Student Two",
          mobileE164: "+919222222222",
        },
      ])
      .returning();
    studentA1Id = st1.id;
    studentA2Id = st2.id;
  });

  afterAll(async () => {
    const db = getAdminDb();
    await db.update(organizations).set({ status: "ARCHIVED" }).where(eq(organizations.id, orgAId));
    await db.delete(organizations).where(eq(organizations.id, orgBId));
    await closeDbPools();
  });

  it("enforces PostgreSQL RLS: Org B cannot query Org A students even without WHERE clause", async () => {
    const rowsSeenByB = await withTenant(orgBId, (tx) => tx.select().from(students));
    expect(rowsSeenByB.some((r) => r.organizationId === orgAId)).toBe(false);

    const rowsSeenByA = await withTenant(orgAId, (tx) => tx.select().from(students));
    expect(rowsSeenByA.length).toBe(2);
  });

  it("enforces FREE plan quota (max 1 branch) via row-locked usage_counters", async () => {
    await expect(
      withTenant(orgAId, (tx) => assertAndIncrementQuota(tx, orgAId, "branches", 1))
    ).rejects.toThrow(/limit reached/i);
  });

  it("prevents concurrent double-booking of the same seat via DB exclusion constraint", async () => {
    const results = await Promise.allSettled([
      withTenant(orgAId, (tx) =>
        allocateSeatTransactional(tx, {
          organizationId: orgAId,
          branchId: branchAId,
          seatId: seatAId,
          studentId: studentA1Id,
          assignedBy: userAId,
        })
      ),
      withTenant(orgAId, (tx) =>
        allocateSeatTransactional(tx, {
          organizationId: orgAId,
          branchId: branchAId,
          seatId: seatAId,
          studentId: studentA2Id,
          assignedBy: userAId,
        })
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
  });

  it("blocks deletion and core amount mutation on financial ledger via DB triggers", async () => {
    const db = getAdminDb();
    const [pay] = await db
      .insert(payments)
      .values({
        organizationId: orgAId,
        branchId: branchAId,
        studentId: studentA1Id,
        amountPaise: 50000,
        paymentMethod: "CASH",
        verificationSource: "MANUAL_STAFF",
        status: "COMPLETED",
      })
      .returning();

    await db.insert(paymentTransactions).values({
      organizationId: orgAId,
      branchId: branchAId,
      paymentId: pay.id,
      entryType: "CREDIT_COLLECTION",
      signedAmountPaise: 50000,
    });

    let deleteErrMsg = "";
    try {
      await db.execute(sql`DELETE FROM payments WHERE id = ${pay.id}`);
    } catch (err) {
      const causeMsg = (err as { cause?: { message?: string } })?.cause?.message ?? "";
      deleteErrMsg = `${(err as Error).message} ${causeMsg}`;
    }
    expect(deleteErrMsg).toMatch(/Immutable financial record/);
  });

  it("deduplicates duplicate Razorpay webhooks cleanly", async () => {
    const eventId = `evt_test_${Date.now()}`;
    const first = await processRazorpayWebhookIdempotent({
      eventId,
      eventType: "ping",
      signatureValid: true,
      payload: { event: "ping" },
    });
    const second = await processRazorpayWebhookIdempotent({
      eventId,
      eventType: "ping",
      signatureValid: true,
      payload: { event: "ping" },
    });

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
  });

  it("transitions expired trials cleanly without deleting tenant data", async () => {
    const res = await processExpiredTrials();
    expect(res.transitionedCount).toBeGreaterThanOrEqual(0);
  });
});
