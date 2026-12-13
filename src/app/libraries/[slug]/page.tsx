"use client";

import { useEffect, useState } from "react";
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
} from "lucide-react";
import { formatOpeningHoursLabel, isBranch24x7, type OpeningHoursMap } from "@/lib/timing";
import { getEnabledShiftOptions, type ShiftPricingMap } from "@/lib/shifts";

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
  const [library, setLibrary] = useState<{
    slug: string;
    name: string;
    category: string;
    city: string;
    state: string;
    termsAndConditions: string;
  } | null>(null);
  const [branches, setBranches] = useState<BranchDetail[]>([]);
  const [activeOffers, setActiveOffers] = useState<Array<{
    id: string;
    title: string;
    description: string | null;
    promoCode: string | null;
    discountType: "PERCENTAGE" | "FLAT_PAISE";
    discountValue: number;
    validUntil: string;
  }>>([]);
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
          setBranches(matched.length > 0 ? matched : allBranches);
          setActiveOffers(j.data.activeOffers ?? []);
        }
      });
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center airbnb-shadow max-w-md w-full">
          <p className="text-sm font-medium text-rose-600">{error}</p>
          <Link
            href="/libraries"
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Libraries
          </Link>
        </div>
      </div>
    );
  }

  if (!library) {
    return (
      <div className="min-h-screen bg-white p-8">
        <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
          <div className="h-6 w-40 rounded bg-slate-200" />
          <div className="h-10 w-80 rounded bg-slate-200" />
          <div className="h-96 rounded-3xl bg-slate-100" />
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
    <div className="min-h-screen bg-white text-slate-900">
      {/* Sticky Airbnb Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3.5">
          <Link
            href="/libraries"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Directory
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/student/login"
              className="hidden sm:inline-block rounded-full px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Student Login
            </Link>
            <Link
              href={`/libraries/${library.slug}/join${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition"
            >
              Join / Book Seat
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
        {/* Listing Title Block */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-bold text-[#E31C5F]">
              {library.category.replace("_", " ")}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" /> Verified Reading Room
            </span>
            {primaryBranch && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                  isBranch24x7(primaryBranch.openingHours)
                    ? "bg-blue-50 border border-blue-200 text-blue-800"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {formatOpeningHoursLabel(primaryBranch.openingHours)}
              </span>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            {library.name}
          </h1>
          <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <MapPin className="h-4 w-4 text-[#FF385C]" />
              {library.city}, {library.state}
            </span>
            <span>•</span>
            <span className="font-semibold text-emerald-700">
              {totalAvailable} seats currently open out of {totalSeats}
            </span>
          </div>
        </section>

        {/* Adaptive Airbnb Photo Bento Gallery */}
        {allPhotos.length > 0 ? (
          <section className="relative">
            <div
              className={`grid gap-2.5 h-72 sm:h-[420px] overflow-hidden rounded-3xl ${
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
                className={`relative h-full w-full overflow-hidden group text-left ${
                  allPhotos.length === 3
                    ? "sm:row-span-2"
                    : allPhotos.length >= 4
                      ? "sm:col-span-2 sm:row-span-2"
                      : ""
                }`}
              >
                <img
                  src={allPhotos[0].url}
                  alt={allPhotos[0].caption}
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4">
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
                  className={`relative hidden sm:block h-full w-full overflow-hidden group text-left ${
                    allPhotos.length === 4 && idx === 0 ? "sm:col-span-2" : ""
                  }`}
                >
                  <img
                    src={photo.url}
                    alt={photo.caption}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3">
                    <span className="text-[10px] font-bold uppercase text-rose-200">
                      {photo.category.replace("_", " ")}
                    </span>
                    <div className="text-xs font-semibold text-white truncate">{photo.caption}</div>
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setGalleryModalPhotos(allPhotos)}
              className="mt-3 sm:mt-0 sm:absolute sm:bottom-4 sm:right-4 inline-flex items-center gap-2 rounded-xl border border-slate-900/15 bg-white/95 backdrop-blur px-4 py-2 text-xs font-bold text-slate-900 shadow-md hover:bg-white transition"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              Show all {allPhotos.length} photos (Exterior, Rooms, Lunch Space)
            </button>
          </section>
        ) : (
          <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-900">
            <div className="grid grid-cols-1 sm:grid-cols-4 sm:grid-rows-2 gap-1.5 h-[300px] sm:h-[360px]">
              <div className="relative sm:col-span-2 sm:row-span-2 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/libraries/hero-study-hall.jpg"
                  alt="Study hall interior preview"
                  className="h-full w-full object-cover opacity-90"
                />
              </div>
              <div className="relative hidden sm:block overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/libraries/study-cabins.jpg"
                  alt="Study cabin preview"
                  className="h-full w-full object-cover opacity-90"
                />
              </div>
              <div className="relative hidden sm:block overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/libraries/open-reading-lounge.jpg"
                  alt="Open reading hall preview"
                  className="h-full w-full object-cover opacity-90"
                />
              </div>
              <div className="relative hidden sm:col-span-2 sm:block overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/libraries/cafe-break-zone.jpg"
                  alt="Tea and lunch break zone preview"
                  className="h-full w-full object-cover opacity-90"
                />
              </div>
            </div>
            <div className="absolute bottom-3 left-3 right-3 sm:right-auto inline-flex items-center gap-2 rounded-full bg-slate-950/75 backdrop-blur px-3.5 py-1.5 text-xs font-semibold text-white">
              <Camera className="h-3.5 w-3.5 text-[#16A6A1]" />
              Architectural Space Preview — Owner custom photos not uploaded yet
            </div>
          </section>
        )}

        {/* Airbnb 2-Column Content + Sticky Booking Summary */}
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Left 8 Columns: Offers, Branches, Seat Map, House Rules */}
          <div className="lg:col-span-8 min-w-0 space-y-8">
            {/* OYO-Style Active Offers */}
            {activeOffers.length > 0 && (
              <section className="rounded-3xl border border-amber-300/80 bg-gradient-to-r from-amber-50 via-orange-50/70 to-rose-50/60 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                  <Sparkles className="h-4 w-4 text-[#FF385C]" />
                  Special Offers for New Students
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {activeOffers.map((off) => (
                    <div
                      key={off.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-amber-400 bg-white p-3.5 shadow-2xs"
                    >
                      <div>
                        <div className="text-sm font-extrabold text-slate-900">
                          {off.title} (
                          {off.discountType === "PERCENTAGE"
                            ? `${off.discountValue}% OFF`
                            : `₹${Math.round(off.discountValue / 100)} OFF`}
                          )
                        </div>
                        {off.description && (
                          <div className="mt-0.5 text-xs text-slate-600">{off.description}</div>
                        )}
                        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                          {off.promoCode && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold text-amber-950">
                              {off.promoCode}
                            </span>
                          )}
                          <span>Valid till {off.validUntil}</span>
                        </div>
                      </div>
                      <Link
                        href={`/libraries/${library.slug}/join${off.promoCode ? `?promo=${off.promoCode}` : ""}`}
                        className="shrink-0 rounded-full bg-[#FF385C] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#E61E4D] transition"
                      >
                        Claim Offer
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Branches + Pricing + Interactive Floorplan Seat Map */}
            <div className="space-y-6">
              {branches.map((b) => (
                <section
                  key={b.id}
                  className="rounded-3xl border border-slate-200 bg-white p-6 space-y-6 airbnb-card-shadow"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <h2 className="text-xl font-extrabold text-slate-900">{b.name}</h2>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                        <MapPin className="h-4 w-4 text-slate-400" />
                        {b.addressLine}
                        {b.areaLandmark ? `, ${b.areaLandmark}` : ""}, {b.city} - {b.pinCode}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                          isBranch24x7(b.openingHours)
                            ? "bg-blue-100 text-blue-800"
                            : "bg-slate-100 text-slate-800"
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {formatOpeningHoursLabel(b.openingHours)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                        <Armchair className="h-3.5 w-3.5" />
                        {b.availableSeats} Available / {b.totalSeats} Total Seats
                      </span>
                      {b.demoEnabled && (
                        <Link
                          href={`/libraries/${library.slug}/demo?branchId=${b.id}`}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                            b.demoIsFree
                              ? "bg-violet-100 text-violet-900 hover:bg-violet-200"
                              : "bg-amber-100 text-amber-900 hover:bg-amber-200"
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {b.demoIsFree
                            ? `Book Free Demo (${b.demoDurationDays ?? 1}d)`
                            : `Book Demo: ₹${Math.round(Number(b.demoFeePaise ?? 0) / 100)} (${b.demoDurationDays ?? 1}d)`}
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* OYO Tariff Cards */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {b.categories.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 flex items-center justify-between"
                      >
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            {c.isReservedType ? "Reserved Seat" : "Non-Reserved Seat"}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">{c.name}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-extrabold text-slate-900">
                            {fmtInr(c.defaultMonthlyFeePaise)}
                          </div>
                          {c.defaultMonthlyFeePaise !== null && (
                            <div className="text-[11px] font-medium text-slate-500">per month</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Study Shifts Pricing (Full Time, Half Time, Morning, Evening, Night) */}
                  {(() => {
                    const shifts = getEnabledShiftOptions(b.shiftPricing);
                    if (shifts.length === 0) return null;
                    return (
                      <div className="space-y-2.5">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                          Study Shifts &amp; Monthly Fees (Tap to Join)
                        </div>
                        <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 md:grid-cols-5">
                          {shifts.map((sh) => (
                            <Link
                              key={sh.code}
                              href={`/libraries/${library.slug}/join?branchId=${b.id}&shift=${sh.code}`}
                              className="rounded-2xl border border-slate-200 bg-white p-3 hover:border-[#FF385C] hover:bg-rose-50/40 transition"
                            >
                              <div className="text-xs font-bold text-slate-800">{sh.label}</div>
                              <div className="mt-1 text-base font-extrabold text-slate-900">
                                {fmtInr(sh.feePaise)}
                                <span className="text-[10px] font-medium text-slate-500">/mo</span>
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

            {/* House Rules / Library Terms & Conditions */}
            <section className="rounded-3xl border border-amber-200 bg-amber-50/70 p-6">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-amber-950">
                <ShieldAlert className="h-5 w-5 text-amber-700" />
                House Rules &amp; Library Terms &amp; Conditions
              </h3>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-xs sm:text-sm text-amber-900 leading-relaxed">
                {library.termsAndConditions}
              </pre>
              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-white/80 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Students can submit Membership Extension or Renewal Grace requests with reason from their
                portal for owner approval.
              </div>
            </section>
          </div>

          {/* Right 4 Columns: Sticky Airbnb/OYO Booking Card */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 airbnb-shadow space-y-5">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Monthly Membership
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-slate-900">
                    {startingPrice !== null ? fmtInr(startingPrice) : "Ask Desk"}
                  </span>
                  {startingPrice !== null && (
                    <span className="text-sm text-slate-500 font-medium">/ month starting</span>
                  )}
                </div>
              </div>

              {primaryBranch && (
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-200 text-xs">
                  <div className="flex items-center justify-between p-3">
                    <span className="font-semibold text-slate-600">Opening Hours</span>
                    <span className="font-bold text-slate-900">
                      {formatOpeningHoursLabel(primaryBranch.openingHours)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3">
                    <span className="font-semibold text-slate-600">Seats Open</span>
                    <span className="font-bold text-emerald-700">
                      {totalAvailable} of {totalSeats} available
                    </span>
                  </div>
                  {activeOffers[0] && (
                    <div className="flex items-center justify-between p-3 bg-amber-50/70">
                      <span className="inline-flex items-center gap-1 font-bold text-amber-900">
                        <Tag className="h-3.5 w-3.5" /> Active Deal
                      </span>
                      <span className="font-mono font-extrabold text-amber-950">
                        {activeOffers[0].promoCode || activeOffers[0].title}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <Link
                href={`/libraries/${library.slug}/join${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF385C] to-[#E61E4D] py-3.5 text-sm font-extrabold text-white shadow-md hover:opacity-95 transition"
              >
                Join / Register as Student
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href={`/libraries/${library.slug}/onboard${primaryBranch ? `?branchId=${primaryBranch.id}` : ""}`}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
              >
                Visitor Onboarding / Enquire First
              </Link>

              {branches.some((b) => b.demoEnabled) && (() => {
                const demoB = branches.find((b) => b.demoEnabled)!;
                return (
                  <Link
                    href={`/libraries/${library.slug}/demo?branchId=${demoB.id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 bg-white py-3 text-sm font-extrabold text-slate-900 hover:bg-slate-50 transition"
                  >
                    <Sparkles className="h-4 w-4 text-violet-600" />
                    {demoB.demoIsFree
                      ? `Book Free Demo (${demoB.demoDurationDays ?? 1} Day)`
                      : `Book Demo Pass (₹${Math.round(Number(demoB.demoFeePaise ?? 0) / 100)})`}
                  </Link>
                );
              })()}

              <div className="space-y-2 text-[11px] text-slate-500 pt-1">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  Private student profile — hidden from other members.
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  Instant seat reservation with concurrency protection.
                </div>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Airbnb Fullscreen Photo Tour Lightbox */}
      {galleryModalPhotos && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 p-4 sm:p-8 overflow-y-auto">
          <div className="mx-auto max-w-5xl space-y-6">
            <div className="sticky top-0 z-10 flex items-center justify-between rounded-2xl bg-slate-900/90 backdrop-blur px-5 py-3 text-white border border-slate-800">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold">{library.name} — Photo Tour</h2>
                <p className="text-xs text-slate-400">{galleryModalPhotos.length} verified photos</p>
              </div>
              <button
                type="button"
                onClick={() => setGalleryModalPhotos(null)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-bold hover:bg-white/20 transition"
              >
                <X className="h-4 w-4" /> Close
              </button>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              {galleryModalPhotos.map((p) => (
                <div key={p.id} className="overflow-hidden rounded-3xl bg-slate-900 border border-slate-800">
                  <img src={p.url} alt={p.caption} className="h-72 w-full object-cover" />
                  <div className="p-4">
                    <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                      {p.category.replace("_", " ")}
                    </span>
                    <div className="mt-1.5 text-sm font-semibold text-white">{p.caption}</div>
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
