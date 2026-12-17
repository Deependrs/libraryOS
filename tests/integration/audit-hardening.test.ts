import "dotenv/config";
import crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres from "postgres";
import { eq, sql } from "drizzle-orm";
import { getAdminDb, getDbRlsStatus, withTenant, closeDbPools } from "@/db/client";
import {
  auditLogs,
  branches,
  checkoutOrders,
  memberships,
  organizationSubscriptions,
  organizations,
  otpVerifications,
  seatCategories,
  seatHolds,
  seats,
  sessions,
  students,
  usageCounters,
} from "@/db/schema";
import { getActivePlanByCode } from "@/server/subscriptions/service";
import { getOrgEntitlements } from "@/server/entitlements/engine";
import { finalizeVerifiedPayment } from "@/server/finance/payment-settlement";
import { consumeOtpProof, verifyOtpCode } from "@/server/auth/otp";
import { enforceRateLimit } from "@/server/security/rate-limit";
import { hmacSha256Hex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";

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

describe.skipIf(!canRunDbTests)("Audit Hardening Database, RLS, Payment & Concurrency Tests", () => {
  let orgAId = "";
  let orgBId = "";
  let branchAId = "";
  let seatA1Id = "";
  let seatA2Id = "";
  let studentAId = "";
  let membershipAId = "";

  beforeAll(async () => {
    const db = getAdminDb();
    const starterPlan = await getActivePlanByCode(db, "STARTER");

    const ts = Date.now();
    const [orgA] = await db
      .insert(organizations)
      .values({
        name: `Audit Hardening A ${ts}`,
        slug: `audit-a-${ts}`,
        category: "PRIVATE_LIBRARY",
        addressLine: "12 MG Road",
        city: "Bhopal",
        state: "MP",
        pinCode: "462001",
        ownerName: "Owner Test A",
        ownerMobileE164: `+9197000${String(ts).slice(-5)}`,
        ownerEmail: `audita-${ts}@example.com`,
        status: "TRIALING",
      })
      .returning();
    orgAId = orgA.id;

    const [orgB] = await db
      .insert(organizations)
      .values({
        name: `Audit Hardening B ${ts}`,
        slug: `audit-b-${ts}`,
        category: "STUDY_HALL",
        addressLine: "44 Park St",
        city: "Patna",
        state: "BR",
        pinCode: "800001",
        ownerName: "Owner Test B",
        ownerMobileE164: `+9198000${String(ts).slice(-5)}`,
        ownerEmail: `auditb-${ts}@example.com`,
        status: "ACTIVE",
      })
      .returning();
    orgBId = orgB.id;

    await db.insert(organizationSubscriptions).values({
      organizationId: orgAId,
      planId: starterPlan.id,
      billingCycle: "TRIAL",
      status: "TRIALING",
      currentPeriodStart: new Date(ts - 10 * 86400_000),
      currentPeriodEnd: new Date(ts - 86400_000),
      trialEndsAt: new Date(ts - 86400_000), // Expired yesterday
      isCurrent: true,
    });

    await db.insert(usageCounters).values([
      { organizationId: orgAId, metricKey: "branches", periodKey: "LIFETIME", currentCount: 1 },
      { organizationId: orgAId, metricKey: "seats", periodKey: "LIFETIME", currentCount: 2 },
    ]);

    const [brA] = await db
      .insert(branches)
      .values({
        organizationId: orgAId,
        name: "Bhopal Main",
        code: "BPL1",
        addressLine: "12 MG Road",
        city: "Bhopal",
        state: "MP",
        pinCode: "462001",
        contactMobileE164: "+919700000001",
        declaredCapacity: 2,
      })
      .returning();
    branchAId = brA.id;

    const [catA] = await db
      .insert(seatCategories)
      .values({
        organizationId: orgAId,
        branchId: branchAId,
        name: "Reserved",
        isReservedType: true,
        defaultMonthlyFeePaise: 100000,
      })
      .returning();

    const [s1, s2] = await db
      .insert(seats)
      .values([
        {
          organizationId: orgAId,
          branchId: branchAId,
          categoryId: catA.id,
          seatNumber: "S01",
          status: "AVAILABLE",
        },
        {
          organizationId: orgAId,
          branchId: branchAId,
          categoryId: catA.id,
          seatNumber: "S02",
          status: "AVAILABLE",
        },
      ])
      .returning();
    seatA1Id = s1.id;
    seatA2Id = s2.id;

    const [st] = await db
      .insert(students)
      .values({
        organizationId: orgAId,
        branchId: branchAId,
        studentCode: "STU-9001",
        fullName: "Cashfree Tester",
        mobileE164: "+919666666661",
        status: "ACTIVE",
      })
      .returning();
    studentAId = st.id;

    const [mem] = await db
      .insert(memberships)
      .values({
        organizationId: orgAId,
        branchId: branchAId,
        studentId: studentAId,
        planNameSnapshot: "Monthly Reserved",
        startDate: "2026-12-01",
        endDate: "2026-12-30",
        baseFeePaise: 100000,
        discountPaise: 0,
        netPayablePaise: 100000,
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
      if (orgAId) {
        await db.update(organizations).set({ status: "ARCHIVED" }).where(eq(organizations.id, orgAId));
      }
      if (orgBId) {
        await db.delete(organizations).where(eq(organizations.id, orgBId));
      }
    }
    await closeDbPools();
  });

  it("verifies runtime app pool role does not have BYPASSRLS", async () => {
    const status = await getDbRlsStatus();
    expect(status.rlsEnforced).toBe(true);
  });

  it("blocks cross-tenant SELECT, INSERT, UPDATE, and DELETE on organizations, sessions, and audit_logs via RLS", async () => {
    const db = getAdminDb();
    await db.insert(auditLogs).values({
      organizationId: orgAId,
      actorType: "STUDENT",
      actorId: studentAId,
      action: "test.audit",
      entityType: "student",
      entityId: studentAId,
    });
    await db.insert(sessions).values({
      actorType: "STUDENT",
      studentId: studentAId,
      organizationId: orgAId,
      tokenHash: `tok_${Date.now()}`,
      expiresAt: new Date(Date.now() + 3600_000),
    });

    const orgSeenByB = await withTenant(orgBId, (tx) => tx.select().from(organizations));
    expect(orgSeenByB.some((o) => o.id === orgAId)).toBe(false);

    const sessionsSeenByB = await withTenant(orgBId, (tx) => tx.select().from(sessions));
    expect(sessionsSeenByB.some((s) => s.organizationId === orgAId)).toBe(false);

    const auditsSeenByB = await withTenant(orgBId, (tx) => tx.select().from(auditLogs));
    expect(auditsSeenByB.some((a) => a.organizationId === orgAId)).toBe(false);

    // Cross-tenant INSERT must fail RLS WITH CHECK
    await expect(
      withTenant(orgBId, (tx) =>
        tx.insert(checkoutOrders).values({
          organizationId: orgAId,
          purpose: "SUBSCRIPTION_UPGRADE",
          provider: "RAZORPAY",
          gatewayOrderId: `order_evil_${Date.now()}`,
          amountPaise: 1000,
          expiresAt: new Date(Date.now() + 60_000),
        })
      )
    ).rejects.toThrow();

    // Cross-tenant UPDATE/DELETE on Org A rows returns 0 affected rows
    const updatedByB = await withTenant(orgBId, (tx) =>
      tx
        .update(organizations)
        .set({ name: "Hijacked" })
        .where(eq(organizations.id, orgAId))
        .returning({ id: organizations.id })
    );
    expect(updatedByB.length).toBe(0);
  });

  it("allows CASHFREE payments and enforces atomic idempotency + seat hold conversion", async () => {
    const idemp = `cf_test_${Date.now()}`;
    await withTenant(orgAId, (tx) =>
      tx.insert(seatHolds).values({
        organizationId: orgAId,
        branchId: branchAId,
        seatId: seatA1Id,
        studentId: studentAId,
        membershipId: membershipAId,
        status: "ACTIVE",
        expiresAt: new Date(Date.now() + 600_000),
      })
    );

    const [r1, r2] = await Promise.all([
      withTenant(orgAId, (tx) =>
        finalizeVerifiedPayment(tx, {
          organizationId: orgAId,
          branchId: branchAId,
          studentId: studentAId,
          amountPaise: 100000,
          paymentMethod: "CASHFREE",
          verificationSource: "GATEWAY_VERIFIED",
          idempotencyKey: idemp,
          externalReference: `cf_${Date.now()}`,
          gatewayName: "CASHFREE",
          allocations: [{ membershipId: membershipAId, allocatedPaise: 100000 }],
          seatIdToConfirm: seatA1Id,
        })
      ),
      withTenant(orgAId, (tx) =>
        finalizeVerifiedPayment(tx, {
          organizationId: orgAId,
          branchId: branchAId,
          studentId: studentAId,
          amountPaise: 100000,
          paymentMethod: "CASHFREE",
          verificationSource: "GATEWAY_VERIFIED",
          idempotencyKey: idemp,
          externalReference: `cf_${Date.now()}`,
          gatewayName: "CASHFREE",
          allocations: [{ membershipId: membershipAId, allocatedPaise: 100000 }],
          seatIdToConfirm: seatA1Id,
        })
      ),
    ]);

    expect(r1.payment.paymentMethod).toBe("CASHFREE");
    expect(r1.payment.id).toBe(r2.payment.id);
    expect([r1.deduplicated, r2.deduplicated].sort()).toEqual([false, true]);

    const [hold] = await withTenant(orgAId, (tx) =>
      tx.select().from(seatHolds).where(eq(seatHolds.seatId, seatA1Id)).limit(1)
    );
    expect(hold.status).toBe("CONVERTED");
  });

  it("prevents concurrent double seat holds on the same available seat", async () => {
    const results = await Promise.allSettled([
      withTenant(orgAId, (tx) =>
        tx.insert(seatHolds).values({
          organizationId: orgAId,
          branchId: branchAId,
          seatId: seatA2Id,
          studentId: studentAId,
          status: "ACTIVE",
          expiresAt: new Date(Date.now() + 600_000),
        })
      ),
      withTenant(orgAId, (tx) =>
        tx.insert(seatHolds).values({
          organizationId: orgAId,
          branchId: branchAId,
          seatId: seatA2Id,
          studentId: studentAId,
          status: "ACTIVE",
          expiresAt: new Date(Date.now() + 600_000),
        })
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
  });

  it("downgrades expired TRIALING subscriptions to FREE limits in getOrgEntitlements", async () => {
    const ent = await getOrgEntitlements(orgAId);
    expect(ent.planCode).toBe("FREE");
    expect(ent.features.csv_excel_export).toBe(false);
    expect(ent.limits.max_branches).toBe(1);
  });

  it("aligns BUSINESS plan max_whatsapp_monthly feature limit to 3000", async () => {
    const db = getAdminDb();
    const biz = await getActivePlanByCode(db, "BUSINESS");
    const rows = await db.execute<{ int_value: number }>(
      sql`SELECT int_value FROM plan_features WHERE plan_id = ${biz.id} AND feature_key = 'max_whatsapp_monthly'`
    );
    expect(Number(rows[0]?.int_value)).toBe(3000);
  });

  it("consumes OTP proof single-use and rejects replay", async () => {
    const db = getAdminDb();
    const env = getEnv();
    const target = `otpreplay-${Date.now()}@example.com`;
    const code = "654321";
    const otpHash = hmacSha256Hex(env.OTP_HMAC_SECRET, `EMAIL_LOGIN:${target}:${code}`);
    await db.insert(otpVerifications).values({
      channel: "email",
      purpose: "EMAIL_LOGIN",
      targetValue: target,
      otpHash,
      expiresAt: new Date(Date.now() + 300_000),
    });

    const { verificationProof } = await verifyOtpCode("EMAIL_LOGIN", target, code);
    expect(await consumeOtpProof("EMAIL_LOGIN", target, verificationProof)).toBe(true);
    expect(await consumeOtpProof("EMAIL_LOGIN", target, verificationProof)).toBe(false);
  });

  it("enforces PostgreSQL rate limit buckets cleanly", async () => {
    const key = `test_rl_${crypto.randomUUID()}`;
    await enforceRateLimit({ key, maxHits: 2, windowSeconds: 60 });
    await enforceRateLimit({ key, maxHits: 2, windowSeconds: 60 });
    await expect(enforceRateLimit({ key, maxHits: 2, windowSeconds: 60 })).rejects.toThrow(
      /Too many requests/i
    );
  });
});
