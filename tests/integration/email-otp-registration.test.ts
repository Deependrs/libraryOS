import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { and, desc, eq, sql } from "drizzle-orm";
import { getAdminDb, withTenant, closeDbPools } from "@/db/client";
import {
  branches,
  organizationSettings,
  organizationSubscriptions,
  organizations,
  otpVerifications,
  seatCategories,
  students,
  usageCounters,
} from "@/db/schema";
import { getActivePlanByCode } from "@/server/subscriptions/service";
import { issueOtp, verifyOtpCode } from "@/server/auth/otp";
import { POST as sendOtpRoute } from "@/app/api/auth/send-otp/route";
import { POST as verifyOtpRoute } from "@/app/api/auth/verify-otp/route";
import { POST as checkEmailRoute } from "@/app/api/public/libraries/[slug]/check-email/route";
import { POST as registerStudentRoute } from "@/app/api/public/libraries/[slug]/register-student/route";
import { POST as studentLoginRoute } from "@/app/api/student/login/route";
import { hmacSha256Hex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
  }),
  headers: async () => new Headers(),
}));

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

function createSampleJpegFile(): File {
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
  return new File([bytes], "student-photo.jpg", { type: "image/jpeg" });
}

describe.skipIf(!canRunDbTests)(
  "Email OTP Verification & Multi-Tenant Member Registration Tests",
  () => {
    let orgAId = "";
    let orgASlug = "";
    let branchAId = "";
    let orgBId = "";
    let orgBSlug = "";
    let branchBId = "";

    beforeAll(async () => {
      const db = getAdminDb();
      const freePlan = await getActivePlanByCode(db, "FREE");
      const ts = Date.now();
      orgASlug = `email-otp-a-${ts}`;
      orgBSlug = `email-otp-b-${ts}`;

      const [orgA] = await db
        .insert(organizations)
        .values({
          name: `Email OTP Library A ${ts}`,
          slug: orgASlug,
          category: "PRIVATE_LIBRARY",
          ownerName: "Owner A",
          ownerMobileE164: `+9191111${String(ts).slice(-5)}`,
          ownerEmail: `ownera-${ts}@example.com`,
          addressLine: "10 Civil Lines",
          city: "Bhopal",
          state: "MP",
          pinCode: "462001",
          status: "ACTIVE",
          isPublicListed: true,
        })
        .returning();
      orgAId = orgA.id;

      await db.insert(organizationSettings).values({ organizationId: orgAId });
      await db.insert(organizationSubscriptions).values({
        organizationId: orgAId,
        planId: freePlan.id,
        billingCycle: "FREE",
        status: "ACTIVE",
        currentPeriodStart: new Date(ts - 86400_000),
        currentPeriodEnd: new Date("2099-12-31T23:59:59Z"),
        isCurrent: true,
      });
      await db.insert(usageCounters).values([
        { organizationId: orgAId, metricKey: "branches", periodKey: "LIFETIME", currentCount: 1 },
        { organizationId: orgAId, metricKey: "active_students", periodKey: "LIFETIME", currentCount: 0 },
      ]);

      const [brA] = await db
        .insert(branches)
        .values({
          organizationId: orgAId,
          name: "Main Hall A",
          code: "MAIN",
          addressLine: "10 Civil Lines",
          city: "Bhopal",
          state: "MP",
          pinCode: "462001",
          contactMobileE164: "+919111100001",
          declaredCapacity: 50,
          status: "ACTIVE",
        })
        .returning();
      branchAId = brA.id;

      await db.insert(seatCategories).values({
        organizationId: orgAId,
        branchId: branchAId,
        name: "Reserved",
        isReservedType: true,
        defaultMonthlyFeePaise: 100000,
      });

      const [orgB] = await db
        .insert(organizations)
        .values({
          name: `Email OTP Library B ${ts}`,
          slug: orgBSlug,
          category: "STUDY_HALL",
          ownerName: "Owner B",
          ownerMobileE164: `+9192222${String(ts).slice(-5)}`,
          ownerEmail: `ownerb-${ts}@example.com`,
          addressLine: "22 Boring Rd",
          city: "Patna",
          state: "BR",
          pinCode: "800001",
          status: "ACTIVE",
          isPublicListed: true,
        })
        .returning();
      orgBId = orgB.id;

      await db.insert(organizationSettings).values({ organizationId: orgBId });
      await db.insert(organizationSubscriptions).values({
        organizationId: orgBId,
        planId: freePlan.id,
        billingCycle: "FREE",
        status: "ACTIVE",
        currentPeriodStart: new Date(ts - 86400_000),
        currentPeriodEnd: new Date("2099-12-31T23:59:59Z"),
        isCurrent: true,
      });
      await db.insert(usageCounters).values([
        { organizationId: orgBId, metricKey: "branches", periodKey: "LIFETIME", currentCount: 1 },
        { organizationId: orgBId, metricKey: "active_students", periodKey: "LIFETIME", currentCount: 0 },
      ]);

      const [brB] = await db
        .insert(branches)
        .values({
          organizationId: orgBId,
          name: "Main Hall B",
          code: "MAIN",
          addressLine: "22 Boring Rd",
          city: "Patna",
          state: "BR",
          pinCode: "800001",
          contactMobileE164: "+919222200001",
          declaredCapacity: 50,
          status: "ACTIVE",
        })
        .returning();
      branchBId = brB.id;

      await db.insert(seatCategories).values({
        organizationId: orgBId,
        branchId: branchBId,
        name: "Reserved",
        isReservedType: true,
        defaultMonthlyFeePaise: 90000,
      });
    });

    afterAll(async () => {
      if (canRunDbTests) {
        const db = getAdminDb();
        if (orgAId) {
          await db.delete(organizations).where(eq(organizations.id, orgAId)).catch(() => undefined);
        }
        if (orgBId) {
          await db.delete(organizations).where(eq(organizations.id, orgBId)).catch(() => undefined);
        }
      }
      await closeDbPools();
    });

    it("stores 6-digit OTP hashed with 5-minute TTL, enforces 30-60s resend cooldown, 5 wrong attempts, and expiry", async () => {
      const db = getAdminDb();
      const email = `otp-policy-${Date.now()}@example.com`;

      const issued = await issueOtp("MEMBER_REGISTRATION", email, {
        organizationId: orgAId,
        organizationName: "Email OTP Library A",
      });
      expect(issued.channel).toBe("email");
      expect(issued.cooldownSeconds).toBeGreaterThanOrEqual(30);
      expect(issued.cooldownSeconds).toBeLessThanOrEqual(60);
      expect(issued.devCode).toMatch(/^\d{6}$/);

      const ttlMs = issued.expiresAt.getTime() - Date.now();
      expect(ttlMs).toBeGreaterThan(4 * 60 * 1000);
      expect(ttlMs).toBeLessThanOrEqual(5 * 60 * 1000 + 2000);

      const [row] = await db
        .select()
        .from(otpVerifications)
        .where(
          and(
            eq(otpVerifications.targetValue, email),
            eq(otpVerifications.purpose, "MEMBER_REGISTRATION")
          )
        )
        .orderBy(desc(otpVerifications.createdAt))
        .limit(1);

      expect(row.channel).toBe("email");
      expect(row.maxAttempts).toBe(5);
      expect(row.otpHash).not.toBe(issued.devCode);
      expect(row.otpHash).toMatch(/^[0-9a-f]{64}$/);

      // Immediate resend must be blocked by 45s cooldown
      await expect(issueOtp("MEMBER_REGISTRATION", email)).rejects.toThrow(/wait \d+ seconds/i);

      // 5 wrong attempts must lock out even if correct code is supplied on the 6th attempt
      const wrongCode = issued.devCode === "000000" ? "111111" : "000000";
      for (let i = 1; i <= 5; i++) {
        await expect(verifyOtpCode("MEMBER_REGISTRATION", email, wrongCode)).rejects.toThrow();
      }
      await expect(verifyOtpCode("MEMBER_REGISTRATION", email, issued.devCode!)).rejects.toThrow(
        /Maximum 5 incorrect OTP attempts exceeded/i
      );

      // Expired OTP test
      const expEmail = `otp-expired-${Date.now()}@example.com`;
      const env = getEnv();
      const expCode = "778899";
      await db.insert(otpVerifications).values({
        channel: "email",
        purpose: "MEMBER_REGISTRATION",
        targetValue: expEmail,
        otpHash: hmacSha256Hex(env.OTP_HMAC_SECRET, `MEMBER_REGISTRATION:${expEmail}:${expCode}`),
        expiresAt: new Date(Date.now() - 10_000),
      });
      await expect(verifyOtpCode("MEMBER_REGISTRATION", expEmail, expCode)).rejects.toThrow(/expired/i);
    });

    it("rejects Mobile OTP requests on /api/auth/send-otp when Mobile OTP is disabled", async () => {
      const req = new NextRequest("http://localhost:3000/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.1" },
        body: JSON.stringify({ purpose: "MOBILE_LOGIN", target: "9876543210" }),
      });
      const res = await sendOtpRoute(req);
      const json = await res.json();
      expect(res.status).toBe(403);
      expect(json.success).toBe(false);
      expect(json.error?.message).toMatch(/disabled/i);
    });

    it("activates member only after Email OTP verification, blocks duplicate email per library, preserves mobile field & cross-tenant email reuse", async () => {
      const memberEmail = `Student.Verify.${Date.now()}@Example.com`;
      const normalizedEmail = memberEmail.trim().toLowerCase();

      // 1) Attempting registration WITHOUT verified email OTP fails & leaves 0 rows
      const unverifiedFd = new FormData();
      unverifiedFd.append("branchId", branchAId);
      unverifiedFd.append("fullName", "Unverified Member");
      unverifiedFd.append("mobile", "9811111111");
      unverifiedFd.append("email", normalizedEmail);
      unverifiedFd.append("password", "StrongPass123");
      unverifiedFd.append("acceptedTerms", "true");
      unverifiedFd.append("photoFile", createSampleJpegFile());

      const blockedRes = await registerStudentRoute(
        new NextRequest(`http://localhost:3000/api/public/libraries/${orgASlug}/register-student`, {
          method: "POST",
          body: unverifiedFd,
        }),
        { params: Promise.resolve({ slug: orgASlug }) }
      );
      expect(blockedRes.status).toBe(400);

      const zeroStudents = await withTenant(orgAId, (tx) =>
        tx
          .select({ id: students.id })
          .from(students)
          .where(sql`lower(${students.email}) = ${normalizedEmail}`)
      );
      expect(zeroStudents.length).toBe(0);

      // 2) Send 6-digit Email OTP via /api/auth/send-otp
      const sendRes = await sendOtpRoute(
        new NextRequest("http://localhost:3000/api/auth/send-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.2" },
          body: JSON.stringify({
            purpose: "MEMBER_REGISTRATION",
            target: memberEmail,
            organizationSlug: orgASlug,
          }),
        })
      );
      const sendJson = await sendRes.json();
      expect(sendRes.status).toBe(200);
      expect(sendJson.data.channel).toBe("email");
      expect(sendJson.data.cooldownSeconds).toBe(45);
      const otpCode = sendJson.data.devOtp as string;
      expect(otpCode).toMatch(/^\d{6}$/);

      // 3) Verify Email OTP via /api/auth/verify-otp
      const verifyRes = await verifyOtpRoute(
        new NextRequest("http://localhost:3000/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.2" },
          body: JSON.stringify({
            purpose: "MEMBER_REGISTRATION",
            target: memberEmail,
            code: otpCode,
          }),
        })
      );
      const verifyJson = await verifyRes.json();
      expect(verifyRes.status).toBe(200);
      const proof = verifyJson.data.verificationProof as string;

      // 4) Complete Member Registration on Org A
      const validFd = new FormData();
      validFd.append("branchId", branchAId);
      validFd.append("fullName", "Verified Member A");
      validFd.append("mobile", "9811111111");
      validFd.append("email", normalizedEmail);
      validFd.append("otpProof", proof);
      validFd.append("password", "StrongPass123");
      validFd.append("acceptedTerms", "true");
      validFd.append("photoFile", createSampleJpegFile());

      const regRes = await registerStudentRoute(
        new NextRequest(`http://localhost:3000/api/public/libraries/${orgASlug}/register-student`, {
          method: "POST",
          body: validFd,
        }),
        { params: Promise.resolve({ slug: orgASlug }) }
      );
      const regJson = await regRes.json();
      expect(regRes.status).toBe(201);
      expect(regJson.data.student.mobileE164).toBe("+919811111111");

      const [savedStudent] = await withTenant(orgAId, (tx) =>
        tx.select().from(students).where(eq(students.id, regJson.data.student.id)).limit(1)
      );
      expect(savedStudent.status).toBe("ACTIVE");
      expect(savedStudent.email).toBe(normalizedEmail);
      expect(savedStudent.emailVerifiedAt).toBeTruthy();
      expect(savedStudent.mobileE164).toBe("+919811111111");

      // 5) check-email detects duplicate in Org A, NOT in Org B
      const checkARes = await checkEmailRoute(
        new NextRequest(`http://localhost:3000/api/public/libraries/${orgASlug}/check-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.3" },
          body: JSON.stringify({ email: normalizedEmail }),
        }),
        { params: Promise.resolve({ slug: orgASlug }) }
      );
      expect((await checkARes.json()).data.exists).toBe(true);

      const checkBRes = await checkEmailRoute(
        new NextRequest(`http://localhost:3000/api/public/libraries/${orgBSlug}/check-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.3" },
          body: JSON.stringify({ email: normalizedEmail }),
        }),
        { params: Promise.resolve({ slug: orgBSlug }) }
      );
      expect((await checkBRes.json()).data.exists).toBe(false);

      // 6) Sending OTP for same email in Org A rejects duplicate with 409; Org B succeeds (multi-tenant isolation)
      const dupSendRes = await sendOtpRoute(
        new NextRequest("http://localhost:3000/api/auth/send-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.4" },
          body: JSON.stringify({
            purpose: "MEMBER_REGISTRATION",
            target: normalizedEmail,
            organizationSlug: orgASlug,
          }),
        })
      );
      expect(dupSendRes.status).toBe(409);

      // Same email across Org B is blocked within the 45s spam cooldown, then succeeds after cooldown
      const db = getAdminDb();
      await db
        .update(otpVerifications)
        .set({ createdAt: new Date(Date.now() - 60_000) })
        .where(
          and(
            eq(otpVerifications.targetValue, normalizedEmail),
            eq(otpVerifications.purpose, "MEMBER_REGISTRATION")
          )
        );

      const sendOrgBRes = await sendOtpRoute(
        new NextRequest("http://localhost:3000/api/auth/send-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.6" },
          body: JSON.stringify({
            purpose: "MEMBER_REGISTRATION",
            target: normalizedEmail,
            organizationSlug: orgBSlug,
          }),
        })
      );
      expect(sendOrgBRes.status).toBe(200);

      // 7) Student login works with BOTH preserved mobile number AND verified email
      const loginMobileRes = await studentLoginRoute(
        new NextRequest("http://localhost:3000/api/student/login", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.5" },
          body: JSON.stringify({ mobile: "9811111111", password: "StrongPass123" }),
        })
      );
      expect(loginMobileRes.status).toBe(200);

      const loginEmailRes = await studentLoginRoute(
        new NextRequest("http://localhost:3000/api/student/login", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "10.10.0.5" },
          body: JSON.stringify({ identifier: normalizedEmail, password: "StrongPass123" }),
        })
      );
      expect(loginEmailRes.status).toBe(200);
    });
  }
);
