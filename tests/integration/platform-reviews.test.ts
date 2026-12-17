import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import postgres from "postgres";
import { eq, inArray } from "drizzle-orm";
import { getAdminDb, closeDbPools } from "@/db/client";
import {
  branches,
  organizations,
  platformReviews,
  roles,
  students,
  userRoles,
  users,
} from "@/db/schema";
import {
  createStudentSession,
  createTenantSession,
  SESSION_COOKIE_NAME,
  STUDENT_SESSION_COOKIE_NAME,
} from "@/server/auth/session";
import { GET as getPublicReviewsRoute, POST as postPublicReviewRoute } from "@/app/api/public/reviews/route";
import { GET as getMyReviewRoute, POST as postVerifiedReviewRoute } from "@/app/api/reviews/route";
import { hashPassword } from "@/lib/crypto";

const mockCookieMap = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (k: string, v: string) => mockCookieMap.set(k, v),
    get: (k: string) => {
      const val = mockCookieMap.get(k);
      return val ? { value: val } : undefined;
    },
    delete: (k: string) => mockCookieMap.delete(k),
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

describe.skipIf(!canRunDbTests)("Verified Student & Owner Reviews Integration", () => {
  let orgId = "";
  let studentToken = "";
  let ownerToken = "";
  const createdReviewIds: string[] = [];

  beforeAll(async () => {
    const db = getAdminDb();
    const ts = Date.now();

    const [org] = await db
      .insert(organizations)
      .values({
        name: `Verified Review Hall ${ts}`,
        slug: `rev-hall-${ts}`,
        category: "PRIVATE_LIBRARY",
        ownerName: "Owner Reviewer",
        ownerMobileE164: `+9193333${String(ts).slice(-5)}`,
        ownerEmail: `revowner-${ts}@example.com`,
        addressLine: "15 Zone 2",
        city: "Bhopal",
        state: "MP",
        pinCode: "462011",
        status: "ACTIVE",
        isPublicListed: true,
      })
      .returning();
    orgId = org.id;

    const [br] = await db
      .insert(branches)
      .values({
        organizationId: orgId,
        name: "Main Hall",
        code: "MAIN",
        addressLine: "15 Zone 2",
        city: "Bhopal",
        state: "MP",
        pinCode: "462011",
        contactMobileE164: "+919333300001",
        declaredCapacity: 40,
        status: "ACTIVE",
      })
      .returning();

    const pwHash = await hashPassword("Pass12345!");
    const [ownerRole] = await db.select().from(roles).where(eq(roles.code, "ORG_OWNER")).limit(1);
    const [ownerUser] = await db
      .insert(users)
      .values({
        organizationId: orgId,
        fullName: "Owner Reviewer",
        email: `revowner-${ts}@example.com`,
        mobileE164: `+9193333${String(ts).slice(-5)}`,
        passwordHash: pwHash,
      })
      .returning();
    await db.insert(userRoles).values({
      organizationId: orgId,
      userId: ownerUser.id,
      roleId: ownerRole.id,
    });

    const [stu] = await db
      .insert(students)
      .values({
        organizationId: orgId,
        branchId: br.id,
        studentCode: `STU-${String(ts).slice(-5)}`,
        fullName: "Joined Student Reviewer",
        mobileE164: `+9194444${String(ts).slice(-5)}`,
        email: `revstu-${ts}@example.com`,
        status: "ACTIVE",
      })
      .returning();

    const stuSess = await createStudentSession({ studentId: stu.id, organizationId: orgId });
    studentToken = stuSess.rawToken;

    const ownSess = await createTenantSession({ userId: ownerUser.id, organizationId: orgId });
    ownerToken = ownSess.rawToken;
  });

  afterAll(async () => {
    mockCookieMap.clear();
    if (canRunDbTests) {
      const db = getAdminDb();
      if (createdReviewIds.length > 0) {
        await db.delete(platformReviews).where(inArray(platformReviews.id, createdReviewIds));
      }
      if (orgId) {
        await db.delete(organizations).where(eq(organizations.id, orgId));
      }
    }
    await closeDbPools();
  });

  it("blocks unauthenticated visitors from submitting reviews", async () => {
    mockCookieMap.clear();

    const pubPost = await postPublicReviewRoute();
    expect(pubPost.status).toBe(401);

    const authPost = await postVerifiedReviewRoute(
      new NextRequest("http://localhost:3000/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.30.0.1" },
        body: JSON.stringify({ rating: 5, comment: "Random stranger review attempt" }),
      })
    );
    expect(authPost.status).toBe(401);
  });

  it("allows joined students and library owners to post separated verified reviews without duplicates", async () => {
    // 1) Student submits verified review
    mockCookieMap.clear();
    mockCookieMap.set(STUDENT_SESSION_COOKIE_NAME, studentToken);

    const stuPost = await postVerifiedReviewRoute(
      new NextRequest("http://localhost:3000/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.30.0.2" },
        body: JSON.stringify({
          role: "STUDENT",
          rating: 5,
          comment: "Joined this study hall last week, very peaceful environment and clean desks.",
        }),
      })
    );
    const stuJson = await stuPost.json();
    expect(stuPost.status).toBe(201);
    expect(stuJson.data.review.isVerified).toBe(true);
    expect(stuJson.data.review.reviewerType).toBe("STUDENT");
    expect(stuJson.data.review.reviewerName).toBe("Joined Student Reviewer");
    expect(stuJson.data.review.city).toBe("Bhopal");
    createdReviewIds.push(stuJson.data.review.id);

    // Updating review reuses the same review row
    const stuUpdate = await postVerifiedReviewRoute(
      new NextRequest("http://localhost:3000/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.30.0.2" },
        body: JSON.stringify({
          role: "STUDENT",
          rating: 4,
          comment: "Updated review: good Wi-Fi and shift management after joining.",
        }),
      })
    );
    const stuUpdJson = await stuUpdate.json();
    expect(stuUpdJson.data.review.id).toBe(stuJson.data.review.id);
    expect(stuUpdJson.data.review.rating).toBe(4);

    // 2) Owner submits verified review
    mockCookieMap.clear();
    mockCookieMap.set(SESSION_COOKIE_NAME, ownerToken);

    const ownGet = await getMyReviewRoute(
      new NextRequest("http://localhost:3000/api/reviews?role=OWNER")
    );
    expect((await ownGet.json()).data.eligible).toBe(true);

    const ownPost = await postVerifiedReviewRoute(
      new NextRequest("http://localhost:3000/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.30.0.3" },
        body: JSON.stringify({
          role: "OWNER",
          rating: 5,
          comment: "Managing seats, staff roles, and cash drop box records across branches is smooth.",
        }),
      })
    );
    const ownJson = await ownPost.json();
    expect(ownPost.status).toBe(201);
    expect(ownJson.data.review.isVerified).toBe(true);
    expect(ownJson.data.review.reviewerType).toBe("OWNER");
    createdReviewIds.push(ownJson.data.review.id);

    // 3) Public GET returns Student and Owner reviews separated cleanly
    const stuOnly = await getPublicReviewsRoute(
      new NextRequest("http://localhost:3000/api/public/reviews?role=STUDENT")
    );
    const stuList = await stuOnly.json();
    expect(stuOnly.status).toBe(200);
    expect(stuList.data.reviews.every((r: { reviewerType: string }) => r.reviewerType === "STUDENT")).toBe(
      true
    );

    const ownOnly = await getPublicReviewsRoute(
      new NextRequest("http://localhost:3000/api/public/reviews?role=OWNER")
    );
    const ownList = await ownOnly.json();
    expect(ownOnly.status).toBe(200);
    expect(ownList.data.reviews.every((r: { reviewerType: string }) => r.reviewerType === "OWNER")).toBe(
      true
    );
  });
});
