import { NextRequest } from "next/server";
import { and, asc, eq, gt, gte, inArray, isNotNull, lte } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  organizations,
  branches,
  seats,
  seatCategories,
  membershipPlans,
  branchPhotos,
  libraryOffers,
  cashPaymentRequests,
  seatHolds,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { todayIST } from "@/lib/timing";
import { extractBranchFacilities } from "@/lib/facilities";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const db = getAdminDb();

    const [org] = await db
      .select({
        id: organizations.id,
        slug: organizations.slug,
        name: organizations.name,
        category: organizations.category,
        city: organizations.city,
        state: organizations.state,
        status: organizations.status,
        isPublicListed: organizations.isPublicListed,
        termsAndConditions: organizations.termsAndConditions,
      })
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    if (!org || !org.isPublicListed || !["ACTIVE", "TRIALING"].includes(org.status)) {
      throw new AppError("NOT_FOUND", "Library not found or not publicly listed", 404);
    }

    const branchRows = await db
      .select({
        id: branches.id,
        name: branches.name,
        code: branches.code,
        addressLine: branches.addressLine,
        areaLandmark: branches.areaLandmark,
        city: branches.city,
        state: branches.state,
        pinCode: branches.pinCode,
        openingHours: branches.openingHours,
        demoEnabled: branches.demoEnabled,
        demoIsFree: branches.demoIsFree,
        demoFeePaise: branches.demoFeePaise,
        demoDurationDays: branches.demoDurationDays,
        shiftPricing: branches.shiftPricing,
        walkthroughVideoKey: branches.walkthroughVideoKey,
      })
      .from(branches)
      .where(and(eq(branches.organizationId, org.id), eq(branches.status, "ACTIVE")));

    const branchIds = branchRows.map((b) => b.id);

    const now = new Date();
    const pendingHeldRows =
      branchIds.length > 0
        ? await db
            .select({ seatId: cashPaymentRequests.seatId })
            .from(cashPaymentRequests)
            .where(
              and(
                inArray(cashPaymentRequests.branchId, branchIds),
                inArray(cashPaymentRequests.status, ["CASH_PENDING", "CASH_UNDER_VERIFICATION"]),
                isNotNull(cashPaymentRequests.seatId),
                gt(cashPaymentRequests.expiresAt, now)
              )
            )
        : [];
    const activeHoldRows =
      branchIds.length > 0
        ? await db
            .select({ seatId: seatHolds.seatId })
            .from(seatHolds)
            .where(
              and(
                inArray(seatHolds.branchId, branchIds),
                eq(seatHolds.status, "ACTIVE"),
                gt(seatHolds.expiresAt, now)
              )
            )
        : [];
    const heldSeatIds = new Set(
      [...pendingHeldRows.map((r) => r.seatId), ...activeHoldRows.map((r) => r.seatId)].filter(Boolean)
    );

    const categories =
      branchIds.length > 0
        ? await db
            .select({
              id: seatCategories.id,
              branchId: seatCategories.branchId,
              name: seatCategories.name,
              isReservedType: seatCategories.isReservedType,
              defaultMonthlyFeePaise: seatCategories.defaultMonthlyFeePaise,
            })
            .from(seatCategories)
            .where(inArray(seatCategories.branchId, branchIds))
        : [];

    const plans =
      branchIds.length > 0
        ? await db
            .select({
              id: membershipPlans.id,
              branchId: membershipPlans.branchId,
              name: membershipPlans.name,
              durationType: membershipPlans.durationType,
              durationDays: membershipPlans.durationDays,
              feePaise: membershipPlans.feePaise,
            })
            .from(membershipPlans)
            .where(
              and(
                inArray(membershipPlans.branchId, branchIds),
                eq(membershipPlans.isActive, true)
              )
            )
        : [];

    // Expose ONLY anonymous seat layout (seatNumber, category, AVAILABLE vs OCCUPIED/UNAVAILABLE) - ZERO student PII
    const allBranchSeats =
      branchIds.length > 0
        ? await db
            .select({
              id: seats.id,
              branchId: seats.branchId,
              seatNumber: seats.seatNumber,
              floorZone: seats.floorZone,
              gridRow: seats.gridRow,
              gridCol: seats.gridCol,
              status: seats.status,
              occupantGender: seats.occupantGender,
              videoTimestampSec: seats.videoTimestampSec,
              categoryId: seats.categoryId,
              categoryName: seatCategories.name,
              isReservedType: seatCategories.isReservedType,
            })
            .from(seats)
            .innerJoin(seatCategories, eq(seats.categoryId, seatCategories.id))
            .where(and(inArray(seats.branchId, branchIds), eq(seats.isArchived, false)))
            .orderBy(asc(seats.gridRow), asc(seats.gridCol), asc(seats.seatNumber))
        : [];

    const photoRows =
      branchIds.length > 0
        ? await db
            .select({
              id: branchPhotos.id,
              branchId: branchPhotos.branchId,
              category: branchPhotos.category,
              caption: branchPhotos.caption,
            })
            .from(branchPhotos)
            .where(inArray(branchPhotos.branchId, branchIds))
            .orderBy(asc(branchPhotos.sortOrder), asc(branchPhotos.createdAt))
        : [];

    const enrichedBranches = branchRows.map((b) => {
      const bCats = categories.filter((c) => c.branchId === b.id);
      const bPlans = plans.filter((p) => p.branchId === b.id);
      const bSeats = allBranchSeats
        .filter((s) => s.branchId === b.id)
        .map((s) => ({
          ...s,
          status:
            s.status === "AVAILABLE" && heldSeatIds.has(s.id) ? "OCCUPIED" : s.status,
        }));
      const bAvailSeats = bSeats.filter((s) => s.status === "AVAILABLE");
      const bPhotos = photoRows
        .filter((p) => p.branchId === b.id)
        .map((p) => ({
          id: p.id,
          category: p.category,
          caption: p.caption,
          url: `/api/public/libraries/photos/${p.id}`,
        }));

      const { walkthroughVideoKey, ...safeBranch } = b;
      return {
        ...safeBranch,
        facilities: extractBranchFacilities(b.openingHours),
        walkthroughVideoUrl: walkthroughVideoKey ? `/api/public/libraries/video/${b.id}` : null,
        demoFeePaise: Number(b.demoFeePaise ?? 0),
        totalSeats: bSeats.length,
        availableSeats: bAvailSeats.length,
        categories: bCats,
        membershipPlans: bPlans,
        availableSeatOptions: bAvailSeats,
        virtualSeatMap: bSeats,
        photos: bPhotos,
      };
    });

    const todayStr = todayIST();
    const activeOffers = await db
      .select({
        id: libraryOffers.id,
        branchId: libraryOffers.branchId,
        title: libraryOffers.title,
        description: libraryOffers.description,
        promoCode: libraryOffers.promoCode,
        discountType: libraryOffers.discountType,
        discountValue: libraryOffers.discountValue,
        validFrom: libraryOffers.validFrom,
        validUntil: libraryOffers.validUntil,
      })
      .from(libraryOffers)
      .where(
        and(
          eq(libraryOffers.organizationId, org.id),
          eq(libraryOffers.isActive, true),
          inArray(libraryOffers.audience, ["NEW_STUDENTS", "ALL"]),
          lte(libraryOffers.validFrom, todayStr),
          gte(libraryOffers.validUntil, todayStr)
        )
      );

    return ok({
      library: {
        slug: org.slug,
        name: org.name,
        category: org.category,
        city: org.city,
        state: org.state,
        termsAndConditions: org.termsAndConditions,
      },
      branches: enrichedBranches,
      activeOffers,
    });
  } catch (error) {
    return fail(error);
  }
}
