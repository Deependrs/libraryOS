import { cookies } from "next/headers";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getAdminDb } from "@/db/client";
import { branches, organizations, platformReviews, students } from "@/db/schema";
import { AppError } from "@/lib/api-response";
import {
  resolveStudentSessionFromToken,
  resolveTenantSessionFromToken,
  SESSION_COOKIE_NAME,
  STUDENT_SESSION_COOKIE_NAME,
} from "@/server/auth/session";

export const reviewPayloadSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5, "Please share at least 5 characters").max(500),
});

export interface PublicReviewRecord {
  id: string;
  reviewerType: string;
  reviewerName: string;
  libraryName: string | null;
  city: string | null;
  rating: number;
  title: string | null;
  comment: string;
  isVerified: boolean;
  createdAt: string;
}

export async function listPublishedReviews(params?: {
  role?: "ALL" | "STUDENT" | "OWNER";
  limit?: number;
}) {
  const roleFilter = params?.role ?? "ALL";
  const limit = Math.min(24, Math.max(1, params?.limit ?? 12));
  const db = getAdminDb();

  const rows = await db
    .select({
      id: platformReviews.id,
      reviewerType: platformReviews.reviewerType,
      reviewerName: platformReviews.reviewerName,
      libraryName: platformReviews.libraryName,
      city: platformReviews.city,
      rating: platformReviews.rating,
      title: platformReviews.title,
      comment: platformReviews.comment,
      isVerified: platformReviews.isVerified,
      createdAt: platformReviews.createdAt,
    })
    .from(platformReviews)
    .where(
      and(
        eq(platformReviews.isPublished, true),
        eq(platformReviews.isVerified, true),
        roleFilter !== "ALL" ? eq(platformReviews.reviewerType, roleFilter) : undefined
      )
    )
    .orderBy(desc(platformReviews.createdAt))
    .limit(limit);

  const aggRows = await db.execute<{
    total_count: number;
    average_rating: string | null;
    student_count: number;
    owner_count: number;
  }>(sql`
    SELECT
      COUNT(*)::int AS total_count,
      ROUND(AVG(rating)::numeric, 1)::text AS average_rating,
      COUNT(*) FILTER (WHERE reviewer_type = 'STUDENT')::int AS student_count,
      COUNT(*) FILTER (WHERE reviewer_type = 'OWNER')::int AS owner_count
    FROM platform_reviews
    WHERE is_published = TRUE AND is_verified = TRUE
  `);

  const agg = aggRows[0];

  return {
    reviews: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    stats: {
      totalCount: Number(agg?.total_count ?? 0),
      averageRating: agg?.average_rating ? Number(agg.average_rating) : 0,
      studentCount: Number(agg?.student_count ?? 0),
      ownerCount: Number(agg?.owner_count ?? 0),
    },
  };
}

export async function getCurrentActorReview(preferredRole?: "STUDENT" | "OWNER") {
  const cookieStore = await cookies();
  const studentToken = cookieStore.get(STUDENT_SESSION_COOKIE_NAME)?.value;
  const tenantToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const db = getAdminDb();

  if (preferredRole !== "OWNER" && studentToken) {
    const stuCtx = await resolveStudentSessionFromToken(studentToken).catch(() => null);
    if (stuCtx) {
      const [existing] = await db
        .select()
        .from(platformReviews)
        .where(eq(platformReviews.studentId, stuCtx.studentId))
        .limit(1);
      return {
        eligible: true as const,
        reviewerType: "STUDENT" as const,
        existingReview: existing
          ? { ...existing, createdAt: existing.createdAt.toISOString() }
          : null,
      };
    }
  }

  if (preferredRole !== "STUDENT" && tenantToken) {
    const ownerCtx = await resolveTenantSessionFromToken(tenantToken).catch(() => null);
    if (ownerCtx && ownerCtx.isOrgOwner) {
      const [existing] = await db
        .select()
        .from(platformReviews)
        .where(eq(platformReviews.userId, ownerCtx.userId))
        .limit(1);
      return {
        eligible: true as const,
        reviewerType: "OWNER" as const,
        existingReview: existing
          ? { ...existing, createdAt: existing.createdAt.toISOString() }
          : null,
      };
    }
  }

  return {
    eligible: false as const,
    reviewerType: null,
    existingReview: null,
  };
}

export async function submitVerifiedReview(params: {
  rating: number;
  comment: string;
  preferredRole?: "STUDENT" | "OWNER";
}) {
  const parsed = reviewPayloadSchema.parse({
    rating: params.rating,
    comment: params.comment,
  });

  const cookieStore = await cookies();
  const studentToken = cookieStore.get(STUDENT_SESSION_COOKIE_NAME)?.value;
  const tenantToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const db = getAdminDb();

  if (params.preferredRole !== "OWNER" && studentToken) {
    const stuCtx = await resolveStudentSessionFromToken(studentToken).catch(() => null);
    if (stuCtx) {
      const [stuRow] = await db
        .select({
          studentId: students.id,
          fullName: students.fullName,
          orgName: organizations.name,
          city: branches.city,
        })
        .from(students)
        .innerJoin(organizations, eq(students.organizationId, organizations.id))
        .innerJoin(branches, eq(students.branchId, branches.id))
        .where(eq(students.id, stuCtx.studentId))
        .limit(1);

      if (!stuRow) {
        throw new AppError("FORBIDDEN_ROLE", "Joined student record not found", 403);
      }

      const [existing] = await db
        .select({ id: platformReviews.id })
        .from(platformReviews)
        .where(eq(platformReviews.studentId, stuCtx.studentId))
        .limit(1);

      if (existing) {
        const [updated] = await db
          .update(platformReviews)
          .set({
            rating: parsed.rating,
            comment: parsed.comment,
            reviewerName: stuRow.fullName,
            libraryName: stuRow.orgName,
            city: stuRow.city,
            isVerified: true,
            isPublished: true,
          })
          .where(eq(platformReviews.id, existing.id))
          .returning();
        return { ...updated, createdAt: updated.createdAt.toISOString() };
      }

      const [inserted] = await db
        .insert(platformReviews)
        .values({
          reviewerType: "STUDENT",
          reviewerName: stuRow.fullName,
          libraryName: stuRow.orgName,
          city: stuRow.city,
          rating: parsed.rating,
          title: null,
          comment: parsed.comment,
          organizationId: stuCtx.organizationId,
          studentId: stuCtx.studentId,
          userId: null,
          isVerified: true,
          isPublished: true,
        })
        .returning();
      return { ...inserted, createdAt: inserted.createdAt.toISOString() };
    }
  }

  if (params.preferredRole !== "STUDENT" && tenantToken) {
    const ownerCtx = await resolveTenantSessionFromToken(tenantToken).catch(() => null);
    if (ownerCtx) {
      if (!ownerCtx.isOrgOwner) {
        throw new AppError(
          "FORBIDDEN_ROLE",
          "Only verified Library Owners can submit an Owner review",
          403
        );
      }
      const [orgRow] = await db
        .select({ name: organizations.name, city: organizations.city })
        .from(organizations)
        .where(eq(organizations.id, ownerCtx.organizationId))
        .limit(1);

      if (!orgRow) {
        throw new AppError("NOT_FOUND", "Library organization not found", 404);
      }

      const [existing] = await db
        .select({ id: platformReviews.id })
        .from(platformReviews)
        .where(eq(platformReviews.userId, ownerCtx.userId))
        .limit(1);

      if (existing) {
        const [updated] = await db
          .update(platformReviews)
          .set({
            rating: parsed.rating,
            comment: parsed.comment,
            reviewerName: ownerCtx.fullName,
            libraryName: orgRow.name,
            city: orgRow.city,
            isVerified: true,
            isPublished: true,
          })
          .where(eq(platformReviews.id, existing.id))
          .returning();
        return { ...updated, createdAt: updated.createdAt.toISOString() };
      }

      const [inserted] = await db
        .insert(platformReviews)
        .values({
          reviewerType: "OWNER",
          reviewerName: ownerCtx.fullName,
          libraryName: orgRow.name,
          city: orgRow.city,
          rating: parsed.rating,
          title: null,
          comment: parsed.comment,
          organizationId: ownerCtx.organizationId,
          studentId: null,
          userId: ownerCtx.userId,
          isVerified: true,
          isPublished: true,
        })
        .returning();
      return { ...inserted, createdAt: inserted.createdAt.toISOString() };
    }
  }

  throw new AppError(
    "UNAUTHORIZED",
    "Reviews can only be submitted after joining as a Student or signing in as a Library Owner.",
    401
  );
}
