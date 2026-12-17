import { NextRequest } from "next/server";
import { and, asc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { organizations, branches, seats, seatCategories, branchPhotos, libraryOffers } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { extractBranchFacilities } from "@/lib/facilities";

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim();
    const city = sp.get("city")?.trim();
    const pinCode = sp.get("pinCode")?.trim();
    const maxPricePaise = sp.get("maxPricePaise") ? Number(sp.get("maxPricePaise")) : null;
    const lat = sp.get("lat") ? Number(sp.get("lat")) : null;
    const lng = sp.get("lng") ? Number(sp.get("lng")) : null;
    const offersOnly = sp.get("offersOnly") === "true";
    const open24x7Only = sp.get("open24x7") === "true";
    const freeDemoOnly = sp.get("freeDemoOnly") === "true";

    const db = getAdminDb();

    const rows = await db
      .select({
        organizationId: organizations.id,
        slug: organizations.slug,
        name: organizations.name,
        category: organizations.category,
        branchId: branches.id,
        branchName: branches.name,
        addressLine: branches.addressLine,
        areaLandmark: branches.areaLandmark,
        city: branches.city,
        state: branches.state,
        pinCode: branches.pinCode,
        latitude: branches.latitude,
        longitude: branches.longitude,
        openingHours: branches.openingHours,
        demoEnabled: branches.demoEnabled,
        demoIsFree: branches.demoIsFree,
        demoFeePaise: branches.demoFeePaise,
        demoDurationDays: branches.demoDurationDays,
        shiftPricing: branches.shiftPricing,
      })
      .from(organizations)
      .innerJoin(branches, eq(branches.organizationId, organizations.id))
      .where(
        and(
          eq(organizations.isPublicListed, true),
          inArray(organizations.status, ["ACTIVE", "TRIALING"]),
          eq(branches.status, "ACTIVE"),
          city ? ilike(branches.city, `%${city}%`) : undefined,
          pinCode ? eq(branches.pinCode, pinCode) : undefined,
          q
            ? or(
                ilike(organizations.name, `%${q}%`),
                ilike(branches.name, `%${q}%`),
                ilike(branches.city, `%${q}%`),
                ilike(branches.areaLandmark, `%${q}%`),
                ilike(branches.pinCode, `%${q}%`)
              )
            : undefined
        )
      )
      .limit(100);

    const branchIds = rows.map((r) => r.branchId);
    if (branchIds.length === 0) {
      return ok({ libraries: [] });
    }

    // Aggregate seat availability only (never expose student PII or seat numbers publicly)
    const seatCounts = await db
      .select({
        branchId: seats.branchId,
        totalSeats: sql<number>`count(*)::int`,
        availableSeats: sql<number>`count(*) FILTER (WHERE ${seats.status} = 'AVAILABLE')::int`,
      })
      .from(seats)
      .where(and(inArray(seats.branchId, branchIds), eq(seats.isArchived, false)))
      .groupBy(seats.branchId);

    const catPrices = await db
      .select({
        branchId: seatCategories.branchId,
        isReservedType: seatCategories.isReservedType,
        minFeePaise: sql<number>`MIN(${seatCategories.defaultMonthlyFeePaise})::bigint`,
      })
      .from(seatCategories)
      .where(inArray(seatCategories.branchId, branchIds))
      .groupBy(seatCategories.branchId, seatCategories.isReservedType);

    const photos = await db
      .select({
        id: branchPhotos.id,
        branchId: branchPhotos.branchId,
        category: branchPhotos.category,
        caption: branchPhotos.caption,
      })
      .from(branchPhotos)
      .where(inArray(branchPhotos.branchId, branchIds))
      .orderBy(asc(branchPhotos.sortOrder), asc(branchPhotos.createdAt));

    const orgIds = Array.from(new Set(rows.map((r) => r.organizationId)));
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeOffers =
      orgIds.length > 0
        ? await db
            .select({
              id: libraryOffers.id,
              organizationId: libraryOffers.organizationId,
              branchId: libraryOffers.branchId,
              title: libraryOffers.title,
              promoCode: libraryOffers.promoCode,
              discountType: libraryOffers.discountType,
              discountValue: libraryOffers.discountValue,
              validUntil: libraryOffers.validUntil,
            })
            .from(libraryOffers)
            .where(
              and(
                inArray(libraryOffers.organizationId, orgIds),
                eq(libraryOffers.isActive, true),
                inArray(libraryOffers.audience, ["NEW_STUDENTS", "ALL"]),
                lte(libraryOffers.validFrom, todayStr),
                gte(libraryOffers.validUntil, todayStr)
              )
            )
        : [];

    let result = rows.map((r) => {
      const sc = seatCounts.find((s) => s.branchId === r.branchId);
      const reservedPrice = catPrices.find((c) => c.branchId === r.branchId && c.isReservedType);
      const nonReservedPrice = catPrices.find((c) => c.branchId === r.branchId && !c.isReservedType);
      const bPhotos = photos.filter((p) => p.branchId === r.branchId);
      const cover = bPhotos.find((p) => p.category === "EXTERIOR") ?? bPhotos[0] ?? null;
      const libOffers = activeOffers.filter(
        (o) =>
          o.organizationId === r.organizationId &&
          (o.branchId === null || o.branchId === r.branchId)
      );

      const reservedMonthlyPaise = reservedPrice?.minFeePaise ? Number(reservedPrice.minFeePaise) : null;
      const nonReservedMonthlyPaise = nonReservedPrice?.minFeePaise
        ? Number(nonReservedPrice.minFeePaise)
        : null;

      const distanceKm =
        lat !== null &&
        lng !== null &&
        r.latitude !== null &&
        r.longitude !== null
          ? Math.round(haversineKm(lat, lng, r.latitude, r.longitude) * 10) / 10
          : null;

      return {
        slug: r.slug,
        name: r.name,
        category: r.category,
        branchId: r.branchId,
        branchName: r.branchName,
        addressLine: r.addressLine,
        areaLandmark: r.areaLandmark,
        city: r.city,
        state: r.state,
        pinCode: r.pinCode,
        openingHours: r.openingHours,
        facilities: extractBranchFacilities(r.openingHours),
        demoEnabled: r.demoEnabled,
        demoIsFree: r.demoIsFree,
        demoFeePaise: Number(r.demoFeePaise ?? 0),
        demoDurationDays: r.demoDurationDays,
        shiftPricing: r.shiftPricing,
        totalSeats: sc?.totalSeats ?? 0,
        availableSeats: sc?.availableSeats ?? 0,
        reservedMonthlyPaise,
        nonReservedMonthlyPaise,
        distanceKm,
        coverPhotoUrl: cover ? `/api/public/libraries/photos/${cover.id}` : null,
        coverCaption: cover?.caption ?? null,
        photoCount: bPhotos.length,
        activeOffers: libOffers,
      };
    });

    if (offersOnly) {
      result = result.filter((lib) => lib.activeOffers.length > 0);
    }

    if (open24x7Only) {
      result = result.filter((lib) => {
        const slot = lib.openingHours?.mon_sun ?? Object.values(lib.openingHours ?? {})[0];
        return Boolean(slot?.is24x7);
      });
    }

    if (freeDemoOnly) {
      result = result.filter((lib) => lib.demoEnabled && lib.demoIsFree);
    }

    if (maxPricePaise !== null && !Number.isNaN(maxPricePaise)) {
      result = result.filter((lib) => {
        const lowest = Math.min(
          lib.reservedMonthlyPaise ?? Number.MAX_SAFE_INTEGER,
          lib.nonReservedMonthlyPaise ?? Number.MAX_SAFE_INTEGER
        );
        return lowest <= maxPricePaise;
      });
    }

    if (lat !== null && lng !== null) {
      result.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
    }

    return ok({ libraries: result });
  } catch (error) {
    return fail(error);
  }
}
