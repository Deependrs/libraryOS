"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  MapPin,
  Armchair,
  ShieldAlert,
  ArrowLeft,
  CheckCircle2,
  Camera,
  X,
  Lock,
  Clock,
  Tag,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Grid2x2,
  Heart,
} from "lucide-react";
import { formatOpeningHoursLabel, isBranch24x7, type OpeningHoursMap } from "@/lib/timing";
import { getEnabledShiftOptions, type ShiftPricingMap } from "@/lib/shifts";
import { FacilityBadges } from "@/components/facilities/FacilityUI";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { useIsNativeApp } from "@/lib/mobile-app-mode";
import {
  recordRecentlyViewedLibrary,
  useSavedAndRecentLibraries,
} from "@/lib/student-preferences";

interface BranchPhoto {
  id: string;
  category: string;
  caption: string;
  url: string;
}

interface BranchDetail {
  id: string;
  name: string;
  addressLine: string;
  areaLandmark: string | null;
  city: string;
  state: string;
  pinCode: string;
  totalSeats: number;
  availableSeats: number;
  openingHours?: OpeningHoursMap;
  facilities?: string[];
  demoEnabled?: boolean;
  demoIsFree?: boolean;
  demoFeePaise?: number;
  demoDurationDays?: number;
  shiftPricing?: ShiftPricingMap;
  categories: Array<{
    id: string;
    name: string;
    isReservedType: boolean;
    defaultMonthlyFeePaise: number | null;
  }>;
  photos: BranchPhoto[];
}

export default function LibraryDetailPage() {
  const params = useParams<{ slug: string }>();
  const isNativeApp = useIsNativeApp();
  const { isSaved, toggleSaved } = useSavedAndRecentLibraries();
  const [library, setLibrary] = useState<{
    slug: string;
    name: string;
    category: string;
    city: string;
    state: string;
    termsAndConditions: string;
  } | null>(null);
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [activeOffers, setActiveOffers] = useState<
    Array<{
      id: string;
      title: string;
      description: string | null;
      promoCode: string | null;
      discountType: "PERCENTAGE" | "FLAT_PAISE";
      discountValue: number;
      validUntil: string;
    }>
  >([]);
  const [galleryModalPhotos, setGalleryModalPhotos] = useState<BranchPhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const requestedBranchId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("branchId")
        : null;
    fetch(`/api/public/libraries/${params.slug}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) setError(j.error?.message || "Library not found");
        else {
          setLibrary(j.data.library);
          const allBranches: BranchDetail[] = j.data.branches ?? [];
          const matched = requestedBranchId
            ? allBranches.filter((b) => b.id === requestedBranchId)
            : [];
          const resolvedBranches = matched.length > 0 ? matched : allBranches;
          setBranches(resolvedBranches);
          setActiveOffers(j.data.activeOffers ?? []);
          const first = resolvedBranches[0];
          if (first) {
            const feeList = (first.categories ?? [])
              .map((c) => c.defaultMonthlyFeePaise)
              .filter((f): f is number => typeof f === "number" && f > 0);
            recordRecentlyViewedLibrary({
              slug: j.data.library.slug,
              branchId: first.id,
              name: j.data.library.name,
              branchName: first.name,
              city: first.city || j.data.library.city,
              coverPhotoUrl: first.photos?.[0]?.url || null,
              availableSeats: first.availableSeats,
              totalSeats: first.totalSeats,
              minMonthlyRupees: feeList.length > 0 ? Math.round(Math.min(...feeList) / 100) : null,
            });
          }
        }
      })
      .catch(() => setError("Unable to load library details right now."));
  }, [params.slug]);

  const fmtInr = (paise: number | null) =>
    paise === null
      ? "Contact Library"
      : new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(paise / 100);

  if (error) {
    return (
      <div className="relative min-h-screen bg-[#F7F7F5] flex items-center justify-center p-6">
        <SculpturalWhiteBackdrop mode="subtle" />
        <div className="relative z-10 rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-8 text-center shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)] max-w-md w-full">
          <p className="text-sm font-semibold text-[#F18B82]">{error}</p>
          <Link
            href="/libraries"
            className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#171A23] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#365CFF] transition"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Libraries
          </Link>
        </div>
      </div>
    );
  }

  if (!library) {
    return (
      <div className="relative min-h-screen bg-[#F7F7F5] p-6 sm:p-8">
        <SculpturalWhiteBackdrop mode="rich" />
        <div className="relative z-10 mx-auto max-w-6xl space-y-6 animate-pulse pt-8">
          <div className="h-7 w-40 rounded-full bg-[#E8E8E6]" />
          <div className="h-11 w-80 rounded-2xl bg-[#E8E8E6]" />
          <div className="h-80 rounded-[2rem] bg-[#FFFFFF] border border-[#E5E5E2]" />
        </div>
      </div>
    );
  }

  const allPhotos = branches.flatMap((b) => b.photos);
  const primaryBranch = branches[0];
  const allFees = (primaryBranch?.categories ?? [])
    .map((c) => c.defaultMonthlyFeePaise)
    .filter((f): f is number => typeof f === "number");
  const startingPrice = allFees.length > 0 ? Math.min(...allFees) : null;
  const totalAvailable = branches.reduce((acc, b) => acc + b.availableSeats, 0);
  const totalSeats = branches.reduce((acc, b) => acc + b.totalSeats, 0);

  return (
    <div
      className={`relative min-h-screen overflow-x-clip ${
        isNativeApp
          ? "bg-[#F5F7FB] text-[#111827] pb-[calc(92px+env(safe-area-inset-bottom))]"
          : "bg-[#F7F7F5] text-[#171A23]"
      }`}
    >
      {!isNativeApp && <SculpturalWhiteBackdrop mode="rich" />}

      <div className="relative z-10 flex min-h-screen flex-col">
        {isNativeApp ? (
          <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#EAEDF4] bg-white/95 backdrop-blur-xl px-4 pb-3 pt-[max(10px,env(safe-area-inset-top))]">
            <Link
              href="/libraries"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-xs font-bold text-[#111827] active:scale-95 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Explore</span>
            </Link>
            <span className="truncate text-sm font-extrabold text-[#111827]">
              {library.name}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {primaryBranch && (
                <button
                  type="button"
                  onClick={() =>
                    toggleSaved({
                      slug: library.slug,
                      branchId: primaryBranch.id,
                      name: library.name,
                      branchName: primaryBranch.name,
                      city: primaryBranch.city || library.city,
                      coverPhotoUrl: allPhotos[0]?.url || null,
                      availableSeats: primaryBranch.availableSeats,
                      totalSeats: primaryBranch.totalSeats,
                      minMonthlyRupees: startingPrice !== null ? Math.round(startingPrice / 100) : null,
                    })
                  }
                  aria-label={isSaved(primaryBranch.id) ? "Remove saved library" : "Save library"}
                  className="flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#F8FAFC] text-[#111827]"
                >
                  <Heart
                    className={`h-4 w-4 ${
                      isSaved(primaryBranch.id) ? "fill-[#E11D48] text-[#E11D48]" : ""
                    }`}
                  />
                </button>
              )}
              <Link
                href={`/libraries/${library.slug}/onboard${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
                className="shrink-0 rounded-full bg-[#EEF2FF] px-3 py-1.5 text-[11px] font-bold text-[#365CFF]"
              >
                Enquire
              </Link>
            </div>
          </div>
        ) : (
          <SculpturalHeader
            backHref="/libraries"
            backLabel="Back to Directory"
            rightSecondaryHref="/student/login"
            rightSecondaryLabel="Student Login"
            rightPrimaryHref={`/libraries/${library.slug}/join${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
            rightPrimaryLabel="Join This Library"
          />
        )}

        <main className={`mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 lg:px-8 ${isNativeApp ? "py-4 space-y-5" : "py-8 sm:py-10 space-y-8"}`}>
          {/* Editorial Title Block */}
          <section className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/90 backdrop-blur-xl p-6 sm:p-8 shadow-[0_20px_50px_-30px_rgba(23,26,35,0.14)] space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#E5E5E2] bg-[#F0F0EE] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                {library.category.replace("_", " ")}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-xs font-semibold text-[#171A23]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#365CFF]" /> Verified Reading Room
              </span>
              {primaryBranch && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    isBranch24x7(primaryBranch.openingHours)
                      ? "border-[#365CFF]/30 bg-[#365CFF]/8 text-[#365CFF]"
                      : "border-[#E5E5E2] bg-[#F7F7F5] text-[#646A75]"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {formatOpeningHoursLabel(primaryBranch.openingHours)}
                </span>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight text-[#171A23] leading-tight">
              {library.name}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#646A75]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#171A23]">
                <MapPin className="h-4 w-4 text-[#365CFF]" />
                {library.city}, {library.state}
              </span>
              <span aria-hidden="true" className="text-[#8A9099]">•</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#171A23]">
                <span className="h-2 w-2 rounded-full bg-[#C9EA45] ring-1 ring-[#171A23]/15" />
                {totalAvailable} seats currently open out of {totalSeats}
              </span>
            </div>
          </section>

          {/* Editorial Photo Bento Gallery */}
          {allPhotos.length > 0 ? (
            <section className="relative">
              <div
                className={`grid gap-3 h-72 sm:h-[420px] overflow-hidden rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-2 shadow-[0_20px_50px_-30px_rgba(23,26,35,0.16)] ${
                  allPhotos.length === 1
                    ? "grid-cols-1"
                    : allPhotos.length === 2
                      ? "grid-cols-1 sm:grid-cols-2"
                      : allPhotos.length === 3
                        ? "grid-cols-1 sm:grid-cols-2 sm:grid-rows-2"
                        : "grid-cols-1 sm:grid-cols-4 sm:grid-rows-2"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setGalleryModalPhotos(allPhotos)}
                  className={`relative h-full w-full overflow-hidden rounded-[1.4rem] group text-left ${
                    allPhotos.length === 3
                      ? "sm:row-span-2"
                      : allPhotos.length >= 4
                        ? "sm:col-span-2 sm:row-span-2"
                        : ""
                  }`}
                >
                  <Image
                    src={allPhotos[0].url}
                    alt={allPhotos[0].caption}
                    fill
                    sizes="(max-width: 640px) 100vw, 60vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#171A23]/80 via-[#171A23]/30 to-transparent p-4">
                    <span className="inline-block rounded-full bg-white/25 backdrop-blur px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                      {allPhotos[0].category.replace("_", " ")}
                    </span>
                    <div className="mt-1.5 text-sm font-bold text-white">{allPhotos[0].caption}</div>
                  </div>
                </button>

                {allPhotos.slice(1, 5).map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setGalleryModalPhotos(allPhotos)}
                    className={`relative hidden sm:block h-full w-full overflow-hidden rounded-[1.4rem] group text-left ${
                      allPhotos.length === 4 && idx === 0 ? "sm:col-span-2" : ""
                    }`}
                  >
                    <Image
                      src={photo.url}
                      alt={photo.caption}
                      fill
                      sizes="(max-width: 640px) 50vw, 25vw"
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#171A23]/80 to-transparent p-3">
                      <span className="text-[10px] font-bold uppercase text-[#C9EA45]">
                        {photo.category.replace("_", " ")}
                      </span>
                      <div className="text-xs font-semibold text-white truncate">
                        {photo.caption}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setGalleryModalPhotos(allPhotos)}
                className="mt-3 sm:mt-0 sm:absolute sm:bottom-5 sm:right-5 inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#FFFFFF]/95 backdrop-blur px-4 py-2 text-xs font-bold text-[#171A23] shadow-md hover:bg-[#F7F7F5] transition"
              >
                <Grid2x2 className="h-3.5 w-3.5 text-[#365CFF]" />
                Show all {allPhotos.length} photos
              </button>
            </section>
          ) : (
            <section className="relative overflow-hidden rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-2 shadow-[0_20px_50px_-30px_rgba(23,26,35,0.16)]">
              <div className="grid grid-cols-1 sm:grid-cols-4 sm:grid-rows-2 gap-2 h-[280px] sm:h-[360px] rounded-[1.45rem] overflow-hidden">
                <div className="relative sm:col-span-2 sm:row-span-2 overflow-hidden">
                  <Image
                    src="/images/libraries/hero-study-hall.jpg"
                    alt="Study hall interior preview"
                    fill
                    sizes="(max-width: 640px) 100vw, 50vw"
                    className="object-cover"
                  />
                </div>
                <div className="relative hidden sm:block overflow-hidden">
                  <Image
                    src="/images/libraries/study-cabins.jpg"
                    alt="Study cabin preview"
                    fill
                    sizes="25vw"
                    className="object-cover"
                  />
                </div>
                <div className="relative hidden sm:block overflow-hidden">
                  <Image
                    src="/images/libraries/open-reading-lounge.jpg"
                    alt="Open reading hall preview"
                    fill
                    sizes="25vw"
                    className="object-cover"
                  />
                </div>
                <div className="relative hidden sm:col-span-2 sm:block overflow-hidden">
                  <Image
                    src="/images/libraries/cafe-break-zone.jpg"
                    alt="Tea and lunch break zone preview"
                    fill
                    sizes="50vw"
                    className="object-cover"
                  />
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-2 px-3 pb-1 text-xs font-semibold text-[#646A75]">
                <Camera className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
                Space Preview — Owner custom hall photos will appear here once uploaded
              </div>
            </section>
          )}

          {/* Main 2-Column Details + Sticky Booking Surface */}
          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-8 min-w-0 space-y-6">
              {/* Active Offers */}
              {activeOffers.length > 0 && (
                <section className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 shadow-[0_14px_34px_-22px_rgba(23,26,35,0.12)] space-y-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#365CFF]">
                    <Sparkles className="h-4 w-4 text-[#7551E8]" />
                    Active Offers for New Members
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {activeOffers.map((off) => (
                      <div
                        key={off.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-[#171A23]">
                            {off.title} (
                            {off.discountType === "PERCENTAGE"
                              ? `${off.discountValue}% OFF`
                              : `₹${Math.round(off.discountValue / 100)} OFF`}
                            )
                          </div>
                          {off.description && (
                            <div className="mt-0.5 text-xs text-[#646A75]">{off.description}</div>
                          )}
                          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#646A75]">
                            {off.promoCode && (
                              <span className="rounded-md border border-[#E5E5E2] bg-[#FFFFFF] px-2 py-0.5 font-mono font-bold text-[#171A23]">
                                {off.promoCode}
                              </span>
                            )}
                            <span>Valid till {off.validUntil}</span>
                          </div>
                        </div>
                        <Link
                          href={`/libraries/${library.slug}/join${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}${off.promoCode ? `${primaryBranch ? "&" : "?"}promo=${off.promoCode}` : ""}`}
                          className="shrink-0 rounded-full bg-[#365CFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2a4de0] transition"
                        >
                          Claim Offer
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Branches, Categories & Shifts */}
              <div className="space-y-6">
                {branches.map((b) => (
                  <section
                    key={b.id}
                    className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-7 space-y-6 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.14)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E5E5E2]">
                      <div>
                        <h2 className="text-xl font-extrabold text-[#171A23]">{b.name}</h2>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#646A75]">
                          <MapPin className="h-4 w-4 text-[#8A9099] shrink-0" />
                          <span>
                            {b.addressLine}
                            {b.areaLandmark ? `, ${b.areaLandmark}` : ""}, {b.city} - {b.pinCode}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                            isBranch24x7(b.openingHours)
                              ? "border-[#365CFF]/30 bg-[#365CFF]/8 text-[#365CFF]"
                              : "border-[#E5E5E2] bg-[#F7F7F5] text-[#171A23]"
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          {formatOpeningHoursLabel(b.openingHours)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-xs font-semibold text-[#171A23]">
                          <Armchair className="h-3.5 w-3.5 text-[#365CFF]" />
                          {b.availableSeats} Available / {b.totalSeats} Seats
                        </span>
                        {b.demoEnabled && (
                          <Link
                            href={`/libraries/${library.slug}/demo?branchId=${b.id}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#7551E8]/30 bg-[#7551E8]/10 px-3 py-1 text-xs font-bold text-[#7551E8] hover:bg-[#7551E8]/15 transition"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            {b.demoIsFree
                              ? `Book Free Demo (${b.demoDurationDays ?? 1}d)`
                              : `Book Demo: ₹${Math.round(Number(b.demoFeePaise ?? 0) / 100)} (${b.demoDurationDays ?? 1}d)`}
                          </Link>
                        )}
                      </div>
                    </div>

                    {b.facilities && b.facilities.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                          Included Facilities
                        </div>
                        <FacilityBadges facilities={b.facilities} maxVisible={10} />
                      </div>
                    )}

                    {/* Tariff Categories */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {b.categories.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 flex items-center justify-between"
                        >
                          <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                              {c.isReservedType ? "Reserved Seat" : "Non-Reserved Seat"}
                            </div>
                            <div className="text-sm font-semibold text-[#171A23] mt-0.5">
                              {c.name}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-extrabold text-[#171A23]">
                              {fmtInr(c.defaultMonthlyFeePaise)}
                            </div>
                            {c.defaultMonthlyFeePaise !== null && (
                              <div className="text-[11px] font-medium text-[#8A9099]">per month</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Study Shifts Pricing */}
                    {(() => {
                      const shifts = getEnabledShiftOptions(b.shiftPricing);
                      if (shifts.length === 0) return null;
                      return (
                        <div className="space-y-3">
                          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                            Study Shifts &amp; Monthly Fees (Select to Join)
                          </div>
                          <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 md:grid-cols-5">
                            {shifts.map((sh) => (
                              <Link
                                key={sh.code}
                                href={`/libraries/${library.slug}/join?branchId=${b.id}&shift=${sh.code}`}
                                className="rounded-2xl border border-[#E5E5E2] bg-[#FFFFFF] p-3.5 hover:border-[#365CFF] hover:bg-[#365CFF]/[0.03] transition"
                              >
                                <div className="text-xs font-bold text-[#171A23]">{sh.label}</div>
                                <div className="mt-1 text-base font-extrabold text-[#365CFF]">
                                  {fmtInr(sh.feePaise)}
                                  <span className="text-[10px] font-medium text-[#8A9099]">/mo</span>
                                </div>
                              </Link>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </section>
                ))}
              </div>

              {/* House Rules & Terms + Transparent Renewal/Cancellation Clarity */}
              <section className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-7 space-y-3 shadow-[0_14px_34px_-22px_rgba(23,26,35,0.12)]">
                <h3 className="flex items-center gap-2 text-base font-extrabold text-[#171A23]">
                  <ShieldAlert className="h-5 w-5 text-[#F18B82]" />
                  House Rules, Billing &amp; Cancellation Policy
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                  <div className="rounded-2xl border border-[#E6E9F0] bg-[#F7F8FA] p-3.5 space-y-1">
                    <div className="font-bold text-[#111827]">Manual Monthly Renewals</div>
                    <p className="text-[#6B7280] leading-relaxed">
                      Zero automatic UPI/card debits. Renew manually each month or pay via branch receipt.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E6E9F0] bg-[#F7F8FA] p-3.5 space-y-1">
                    <div className="font-bold text-[#111827]">Cancellation &amp; Seat Vacating</div>
                    <p className="text-[#6B7280] leading-relaxed">
                      Fee refunds and mid-cycle adjustments follow the library&apos;s branch policy below.
                    </p>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[#646A75] leading-relaxed">
                  {library.termsAndConditions}
                </pre>
                <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-3 text-xs font-semibold text-[#171A23]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#365CFF]" />
                  Students can submit Membership Extension or Renewal Grace requests from their portal
                  for owner approval.
                </div>
              </section>
            </div>

            {/* Right 4 Columns: Sticky Summary & Primary/Secondary CTAs */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24">
              <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.18)] space-y-5">
                <div>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                    Monthly Membership
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-[#171A23]">
                      {startingPrice !== null ? fmtInr(startingPrice) : "Ask Desk"}
                    </span>
                    {startingPrice !== null && (
                      <span className="text-sm text-[#646A75] font-medium">/ month starting</span>
                    )}
                  </div>
                </div>

                {primaryBranch && (
                  <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] divide-y divide-[#E5E5E2] text-xs">
                    <div className="flex items-center justify-between p-3.5">
                      <span className="font-medium text-[#646A75]">Opening Hours</span>
                      <span className="font-bold text-[#171A23]">
                        {formatOpeningHoursLabel(primaryBranch.openingHours)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-3.5">
                      <span className="font-medium text-[#646A75]">Seats Open</span>
                      <span className="font-bold text-[#365CFF]">
                        {totalAvailable} of {totalSeats} available
                      </span>
                    </div>
                    {activeOffers[0] && (
                      <div className="flex items-center justify-between p-3.5 bg-[#C9EA45]/20">
                        <span className="inline-flex items-center gap-1 font-bold text-[#171A23]">
                          <Tag className="h-3.5 w-3.5 text-[#365CFF]" /> Active Deal
                        </span>
                        <span className="font-mono font-bold text-[#171A23]">
                          {activeOffers[0].promoCode || activeOffers[0].title}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  <Link
                    href={`/libraries/${library.slug}/join${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-[#365CFF] py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.5)] hover:bg-[#2a4de0] transition"
                  >
                    Join This Library
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <Link
                    href={`/libraries/${library.slug}/onboard${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
                    className="flex w-full items-center justify-center gap-2 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] py-3 text-xs font-bold text-[#171A23] hover:bg-[#E8E8E6] transition"
                  >
                    Enquire Now
                  </Link>

                  {branches.some((b) => b.demoEnabled) &&
                    (() => {
                      const demoB = branches.find((b) => b.demoEnabled)!;
                      return (
                        <Link
                          href={`/libraries/${library.slug}/demo?branchId=${demoB.id}`}
                          className="flex w-full items-center justify-center gap-2 rounded-full border border-[#171A23] bg-[#FFFFFF] py-3 text-xs font-bold text-[#171A23] hover:bg-[#F0F0EE] transition"
                        >
                          <Sparkles className="h-4 w-4 text-[#7551E8]" />
                          {demoB.demoIsFree
                            ? `Book Free Demo (${demoB.demoDurationDays ?? 1} Day)`
                            : `Book Demo Pass (₹${Math.round(Number(demoB.demoFeePaise ?? 0) / 100)})`}
                        </Link>
                      );
                    })()}
                </div>

                <div className="space-y-2 text-[11px] text-[#646A75] pt-1">
                  <div className="flex items-center gap-2">
                    <Lock className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
                    Private student profile — isolated from other members.
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
                    Instant seat reservation with concurrency protection.
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </main>
      </div>

      {/* Native Mobile Sticky Airbnb/OYO Bottom Booking Bar */}
      {isNativeApp && (
        <div className="fixed bottom-0 inset-x-0 z-40 border-t border-[#E6EAF2] bg-white/95 backdrop-blur-2xl px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-10px_28px_-14px_rgba(17,24,39,0.18)]">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#111827] truncate">
                {startingPrice !== null
                  ? `₹${Math.round(startingPrice / 100).toLocaleString("en-IN")}/mo`
                  : "Flexible Plans"}
              </div>
              <div className="text-[11px] font-semibold text-[#059669] truncate">
                {totalAvailable > 0 ? `${totalAvailable} seats open now` : "Enquire for slot"}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {branches.some((b) => b.demoEnabled) &&
                (() => {
                  const demoB = branches.find((b) => b.demoEnabled)!;
                  return (
                    <Link
                      href={`/libraries/${library.slug}/demo?branchId=${demoB.id}`}
                      className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-bold text-[#111827] active:scale-95 transition"
                    >
                      {demoB.demoIsFree ? "Free Demo" : "Demo"}
                    </Link>
                  );
                })()}
              <Link
                href={`/libraries/${library.slug}/join${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-[#365CFF] px-4 py-2.5 text-xs font-bold text-white shadow-[0_8px_20px_-8px_rgba(54,92,255,0.6)] active:scale-95 transition"
              >
                Join &amp; Pick Seat
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Photo Tour Lightbox */}
      {galleryModalPhotos && (
        <div className="fixed inset-0 z-50 bg-[#171A23]/92 backdrop-blur-md p-4 sm:p-8 overflow-y-auto overscroll-contain">
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="sticky top-0 z-10 flex items-center justify-between rounded-2xl bg-[#FFFFFF]/95 backdrop-blur px-5 py-3.5 text-[#171A23] border border-[#E5E5E2] shadow-lg">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold">{library.name} — Photo Tour</h2>
                <p className="text-xs text-[#646A75]">{galleryModalPhotos.length} photos</p>
              </div>
              <button
                type="button"
                onClick={() => setGalleryModalPhotos(null)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#171A23] px-4 py-2 text-xs font-bold text-white hover:bg-[#365CFF] transition"
              >
                <X className="h-4 w-4" /> Close
              </button>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              {galleryModalPhotos.map((p) => (
                <div
                  key={p.id}
                  className="overflow-hidden rounded-[1.75rem] bg-[#FFFFFF] border border-[#E5E5E2]"
                >
                  <div className="relative h-72 w-full">
                    <Image
                      src={p.url}
                      alt={p.caption}
                      fill
                      sizes="(max-width: 640px) 100vw, 512px"
                      className="object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <span className="rounded-full bg-[#F0F0EE] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#365CFF]">
                      {p.category.replace("_", " ")}
                    </span>
                    <div className="mt-1.5 text-sm font-semibold text-[#171A23]">{p.caption}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
