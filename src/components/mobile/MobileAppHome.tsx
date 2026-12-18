"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Clock,
  Compass,
  Gamepad2,
  IndianRupee,
  MapPin,
  PlusCircle,
  QrCode,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Timer,
  X,
} from "lucide-react";
import { FacilityBadges } from "@/components/facilities/FacilityUI";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { formatOpeningHoursLabel, isBranch24x7, type OpeningHoursMap } from "@/lib/timing";

interface AppLibraryCard {
  orgId: string;
  slug: string;
  name: string;
  category: string;
  branchId: string;
  branchName: string;
  addressLine: string;
  areaLandmark: string | null;
  city: string;
  state: string;
  pinCode: string;
  totalSeats: number;
  availableSeats: number;
  reservedMonthlyPaise: number | null;
  nonReservedMonthlyPaise: number | null;
  distanceKm: number | null;
  coverPhotoUrl?: string | null;
  coverCaption?: string | null;
  photoCount?: number;
  openingHours?: OpeningHoursMap;
  facilities?: string[];
  demoEnabled?: boolean;
  demoIsFree?: boolean;
  demoFeePaise?: number;
  demoDurationDays?: number;
  activeOffers?: Array<{
    id: string;
    title: string;
    promoCode: string | null;
    discountType: "PERCENTAGE" | "FLAT_PAISE";
    discountValue: number;
    validUntil: string;
  }>;
}

const FALLBACK_COVERS = [
  "/images/libraries/hero-study-hall.jpg",
  "/images/libraries/study-cabins.jpg",
  "/images/libraries/open-reading-lounge.jpg",
  "/images/libraries/cafe-break-zone.jpg",
];

function minPriceRupees(lib: AppLibraryCard): number | null {
  const candidates = [lib.nonReservedMonthlyPaise, lib.reservedMonthlyPaise].filter(
    (v): v is number => typeof v === "number" && v > 0
  );
  if (candidates.length === 0) return null;
  return Math.round(Math.min(...candidates) / 100);
}

export function MobileAppHome() {
  const router = useRouter();
  const [libraries, setLibraries] = useState<AppLibraryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const [open24x7Only, setOpen24x7Only] = useState(false);
  const [freeDemoOnly, setFreeDemoOnly] = useState(false);
  const [offersOnly, setOffersOnly] = useState(false);
  const [maxBudgetRupees, setMaxBudgetRupees] = useState<"" | "999" | "1500">("");
  const [pinFilter, setPinFilter] = useState("");
  const [showFiltersSheet, setShowFiltersSheet] = useState(false);

  const fetchFeed = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const sp = new URLSearchParams();
      if (appliedQuery.trim()) sp.set("q", appliedQuery.trim());
      if (pinFilter.trim()) sp.set("pinCode", pinFilter.trim());
      if (maxBudgetRupees) sp.set("maxPricePaise", String(Number(maxBudgetRupees) * 100));
      if (offersOnly) sp.set("offersOnly", "true");
      if (open24x7Only) sp.set("open24x7", "true");
      if (freeDemoOnly) sp.set("freeDemoOnly", "true");
      if (coords) {
        sp.set("lat", String(coords.lat));
        sp.set("lng", String(coords.lng));
      }

      const res = await fetch(`/api/public/libraries?${sp.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Unable to load study spaces.");
      }
      setLibraries(json.data.libraries ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to load study spaces.");
    } finally {
      setLoading(false);
    }
  }, [appliedQuery, coords, freeDemoOnly, maxBudgetRupees, offersOnly, open24x7Only, pinFilter]);

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  function handleLocateMe() {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  }

  function resetAllFilters() {
    setQuery("");
    setAppliedQuery("");
    setPinFilter("");
    setMaxBudgetRupees("");
    setOpen24x7Only(false);
    setFreeDemoOnly(false);
    setOffersOnly(false);
    setCoords(null);
  }

  const hasActiveFilter = Boolean(
    appliedQuery || pinFilter || maxBudgetRupees || open24x7Only || freeDemoOnly || offersOnly || coords
  );

  const featuredLibraries = useMemo(() => {
    return [...libraries]
      .sort((a, b) => (b.availableSeats > 0 ? 1 : 0) - (a.availableSeats > 0 ? 1 : 0))
      .slice(0, 6);
  }, [libraries]);

  const activeOfferCount = useMemo(
    () => libraries.reduce((acc, lib) => acc + (lib.activeOffers?.length ?? 0), 0),
    [libraries]
  );

  const detectedCity = libraries[0]?.city || "India";

  return (
    <div className="min-h-dvh bg-[#F5F7FB] text-[#111827] pb-[calc(88px+env(safe-area-inset-bottom))] overflow-x-clip">
      {/* Native Top App Header (OYO / Zomato / Blinkit inspired) */}
      <header className="sticky top-0 z-30 bg-white/94 backdrop-blur-xl border-b border-[#EAEDF4] pt-[max(10px,env(safe-area-inset-top))] shadow-[0_6px_24px_-16px_rgba(17,24,39,0.12)]">
        <div className="mx-auto max-w-lg px-4 pb-3 space-y-2.5">
          {/* Location & Brand Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleLocateMe}
              className="flex items-center gap-2 min-w-0 text-left group active:scale-[0.98] transition"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#365CFF]/10 text-[#365CFF]">
                <MapPin className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-xs font-extrabold text-[#111827] truncate">
                  <span className="truncate">
                    {coords ? "Near Your Location" : locating ? "Locating..." : detectedCity}
                  </span>
                  <span className="rounded-full bg-[#EEF2FF] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#365CFF]">
                    {coords ? "GPS" : "LIVE"}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-[#6B7280] truncate">
                  {coords ? "Sorted by distance" : "Tap to find closest study halls"}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <LanguageSwitcher variant="pearl" />
              <Link
                href="/student"
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-[#111827] px-3 text-[11px] font-bold text-white shadow-xs active:scale-95 transition"
              >
                <QrCode className="h-3.5 w-3.5 text-[#C9EA45]" />
                <span>Pass</span>
              </Link>
            </div>
          </div>

          {/* Airbnb / Zomato Floating Search Pill */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedQuery(query);
            }}
            className="flex items-center gap-2"
          >
            <div className="flex flex-1 items-center gap-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 focus-within:border-[#365CFF] focus-within:bg-white transition">
              <Search className="h-4 w-4 shrink-0 text-[#365CFF]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search library, area, city or PIN..."
                className="w-full bg-transparent text-[13px] font-medium text-[#111827] placeholder:text-[#9CA3AF] outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setAppliedQuery("");
                  }}
                  aria-label="Clear search"
                  className="text-[#9CA3AF] hover:text-[#111827]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFiltersSheet(true)}
              aria-label="Open filters"
              className={`relative flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 ${
                hasActiveFilter
                  ? "border-[#365CFF] bg-[#365CFF] text-white"
                  : "border-[#E2E8F0] bg-white text-[#111827]"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              {hasActiveFilter && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#C9EA45] ring-2 ring-white" />
              )}
            </button>
          </form>

          {/* Horizontal Quick Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={resetAllFilters}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                !hasActiveFilter
                  ? "bg-[#111827] text-white"
                  : "bg-[#F1F5F9] text-[#4B5563]"
              }`}
            >
              All Spaces
            </button>
            <button
              type="button"
              onClick={handleLocateMe}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                coords
                  ? "bg-[#365CFF] text-white"
                  : "bg-[#F1F5F9] text-[#4B5563]"
              }`}
            >
              <Compass className="h-3 w-3" />
              Near Me
            </button>
            <button
              type="button"
              onClick={() => setOpen24x7Only((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                open24x7Only
                  ? "bg-[#365CFF] text-white"
                  : "bg-[#F1F5F9] text-[#4B5563]"
              }`}
            >
              <Clock className="h-3 w-3" />
              24×7 Open
            </button>
            <button
              type="button"
              onClick={() => setFreeDemoOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                freeDemoOnly
                  ? "bg-[#7551E8] text-white"
                  : "bg-[#F1F5F9] text-[#4B5563]"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Free Demo
            </button>
            <button
              type="button"
              onClick={() => setOffersOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                offersOnly
                  ? "bg-[#059669] text-white"
                  : "bg-[#F1F5F9] text-[#4B5563]"
              }`}
            >
              <Tag className="h-3 w-3" />
              Offers{activeOfferCount > 0 ? ` (${activeOfferCount})` : ""}
            </button>
            <button
              type="button"
              onClick={() => setMaxBudgetRupees((v) => (v === "999" ? "" : "999"))}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                maxBudgetRupees === "999"
                  ? "bg-[#111827] text-white"
                  : "bg-[#F1F5F9] text-[#4B5563]"
              }`}
            >
              Under ₹999
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 pt-4 space-y-6">
        {/* Instagram / Zepto Story-Style Quick Actions */}
        <section aria-label="Quick app actions">
          <div className="flex items-start gap-3.5 overflow-x-auto pb-1 no-scrollbar">
            <Link
              href="/student"
              className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] active:scale-95 transition"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#365CFF] to-[#7551E8] p-[2.5px] shadow-sm">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#365CFF]">
                  <QrCode className="h-6 w-6" />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#1F2937] text-center leading-tight">
                My Pass
              </span>
            </Link>

            <Link
              href="/student/timer"
              className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] active:scale-95 transition"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#7551E8] to-[#E9A8C9] p-[2.5px] shadow-sm">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#7551E8]">
                  <Timer className="h-6 w-6" />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#1F2937] text-center leading-tight">
                Focus Timer
              </span>
            </Link>

            <Link
              href="/student/games/water-ring-toss"
              className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] active:scale-95 transition"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#0EA5E9] to-[#22D3EE] p-[2.5px] shadow-sm">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#0284C7]">
                  <Gamepad2 className="h-6 w-6" />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#1F2937] text-center leading-tight">
                Break Game
              </span>
            </Link>

            <Link
              href="/app"
              className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] active:scale-95 transition"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#10B981] to-[#34D399] p-[2.5px] shadow-sm">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#059669]">
                  <Building2 className="h-6 w-6" />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#1F2937] text-center leading-tight">
                Owner Hub
              </span>
            </Link>

            <Link
              href="/register"
              className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] active:scale-95 transition"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#F59E0B] to-[#FBBF24] p-[2.5px] shadow-sm">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#D97706]">
                  <PlusCircle className="h-6 w-6" />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#1F2937] text-center leading-tight">
                Add Library
              </span>
            </Link>

            <button
              type="button"
              onClick={() => router.push("/libraries?open24x7=true")}
              className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] active:scale-95 transition"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#142B49] to-[#365CFF] p-[2.5px] shadow-sm">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#142B49]">
                  <Clock className="h-6 w-6" />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#1F2937] text-center leading-tight">
                24×7 Halls
              </span>
            </button>
          </div>
        </section>

        {/* Blinkit / Zepto Vibrant Action Banner Carousel */}
        <section aria-label="Featured spotlights">
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
            <Link
              href="/student"
              className="snap-start shrink-0 w-[85%] rounded-3xl bg-gradient-to-br from-[#142B49] via-[#1E3A8A] to-[#365CFF] p-4.5 text-white shadow-[0_14px_30px_-14px_rgba(20,43,73,0.55)] active:scale-[0.98] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C9EA45]">
                  Student Wallet
                </span>
                <QrCode className="h-5 w-5 text-white/80" />
              </div>
              <h2 className="mt-2.5 text-base font-extrabold tracking-tight">
                Digital Library Pass &amp; Fee Dues
              </h2>
              <p className="mt-1 text-xs text-white/80 leading-relaxed">
                Check your seat allocation, extend renewals, pay via UPI and download PDF receipts.
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#C9EA45]">
                Open My Pass <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>

            <Link
              href="/app"
              className="snap-start shrink-0 w-[85%] rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#10B981] p-4.5 text-white shadow-[0_14px_30px_-14px_rgba(5,150,105,0.45)] active:scale-[0.98] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  Partner Studio
                </span>
                <Building2 className="h-5 w-5 text-white/85" />
              </div>
              <h2 className="mt-2.5 text-base font-extrabold tracking-tight">
                Manage Seats, Shifts &amp; Collections
              </h2>
              <p className="mt-1 text-xs text-white/85 leading-relaxed">
                Track morning/evening/night slots, student enquiries, cash/UPI ledgers &amp; reminders.
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-white">
                Launch Owner Studio <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          </div>
        </section>

        {/* Horizontal Featured Spaces (Airbnb / OYO Top Picks) */}
        {!loading && featuredLibraries.length > 0 && !hasActiveFilter && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold tracking-tight text-[#111827]">
                  Top Picks Near You
                </h2>
                <p className="text-[11px] font-medium text-[#6B7280]">
                  Verified reading rooms with live seat status
                </p>
              </div>
              <Link
                href="/libraries"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#365CFF]"
              >
                See all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-2 no-scrollbar">
              {featuredLibraries.map((lib, idx) => {
                const cover = lib.coverPhotoUrl || FALLBACK_COVERS[idx % FALLBACK_COVERS.length];
                const price = minPriceRupees(lib);
                const open24 = lib.openingHours ? isBranch24x7(lib.openingHours) : false;
                return (
                  <Link
                    key={`${lib.branchId}-feat`}
                    href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                    className="snap-start shrink-0 w-[260px] rounded-3xl bg-white border border-[#E5E7EB] overflow-hidden shadow-[0_8px_24px_-12px_rgba(17,24,39,0.14)] active:scale-[0.98] transition"
                  >
                    <div className="relative h-36 w-full bg-[#E5E7EB]">
                      <Image
                        src={cover}
                        alt={lib.name}
                        fill
                        sizes="260px"
                        className="object-cover"
                      />
                      <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5">
                        {lib.demoEnabled ? (
                          <span className="rounded-full bg-[#111827]/85 backdrop-blur px-2.5 py-1 text-[10px] font-bold text-white">
                            {lib.demoIsFree ? "Free Demo" : "Demo Pass"}
                          </span>
                        ) : open24 ? (
                          <span className="rounded-full bg-[#365CFF]/90 backdrop-blur px-2.5 py-1 text-[10px] font-bold text-white">
                            24×7
                          </span>
                        ) : (
                          <span />
                        )}

                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold backdrop-blur ${
                            lib.availableSeats > 0
                              ? "bg-[#ECFDF5]/95 text-[#065F46]"
                              : "bg-[#FEF2F2]/95 text-[#991B1B]"
                          }`}
                        >
                          {lib.availableSeats > 0 ? `${lib.availableSeats} open` : "Full"}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-[#111827] truncate">
                          {lib.name}
                        </h3>
                        {lib.distanceKm !== null && (
                          <span className="shrink-0 text-[11px] font-bold text-[#365CFF]">
                            {lib.distanceKm.toFixed(1)} km
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-medium text-[#6B7280] truncate">
                        {lib.branchName} · {lib.city}
                      </p>
                      <div className="pt-1 flex items-center justify-between">
                        {price !== null ? (
                          <div className="text-xs font-extrabold text-[#111827]">
                            ₹{price.toLocaleString("en-IN")}
                            <span className="text-[10px] font-medium text-[#6B7280]">/mo</span>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#6B7280]">
                            View plans
                          </span>
                        )}
                        <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[10px] font-bold text-[#365CFF]">
                          Reserve →
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Main Vertical Study Space Feed */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold tracking-tight text-[#111827]">
              {hasActiveFilter
                ? `Matching Libraries (${libraries.length})`
                : `Explore Study Spaces (${libraries.length})`}
            </h2>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#365CFF]"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs font-medium text-[#991B1B] flex items-center justify-between gap-3">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={fetchFeed}
                className="shrink-0 rounded-full bg-[#991B1B] px-3 py-1 text-[11px] font-bold text-white"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className="rounded-3xl bg-white border border-[#E5E7EB] overflow-hidden animate-pulse"
                >
                  <div className="h-44 bg-[#E5E7EB]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 w-2/3 rounded bg-[#E5E7EB]" />
                    <div className="h-3 w-1/2 rounded bg-[#F3F4F6]" />
                    <div className="h-9 w-full rounded-2xl bg-[#F3F4F6]" />
                  </div>
                </div>
              ))}
            </div>
          ) : libraries.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#E5E7EB] p-7 text-center space-y-3">
              <Compass className="mx-auto h-9 w-9 text-[#365CFF]" />
              <div className="text-sm font-extrabold text-[#111827]">
                No study libraries match right now
              </div>
              <p className="text-xs text-[#6B7280]">
                Try clearing filters, searching another city/PIN, or list your own reading room.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="rounded-full bg-[#365CFF] px-4 py-2 text-xs font-bold text-white"
                  >
                    Clear Filters
                  </button>
                )}
                <Link
                  href="/register"
                  className="rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-xs font-bold text-[#111827]"
                >
                  List Your Library
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {libraries.map((lib, idx) => {
                const cover = lib.coverPhotoUrl || FALLBACK_COVERS[idx % FALLBACK_COVERS.length];
                const open24 = lib.openingHours ? isBranch24x7(lib.openingHours) : false;
                const timing = lib.openingHours ? formatOpeningHoursLabel(lib.openingHours) : "6 AM – 11 PM";
                const price = minPriceRupees(lib);

                return (
                  <article
                    key={lib.branchId}
                    className="rounded-3xl bg-white border border-[#E5E7EB] overflow-hidden shadow-[0_10px_28px_-14px_rgba(17,24,39,0.14)]"
                  >
                    <Link href={`/libraries/${lib.slug}?branchId=${lib.branchId}`} className="block">
                      <div className="relative h-48 w-full bg-[#E5E7EB]">
                        <Image
                          src={cover}
                          alt={`${lib.name} - ${lib.branchName}`}
                          fill
                          sizes="(max-width: 640px) 100vw, 512px"
                          className="object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />

                        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {open24 && (
                              <span className="rounded-full bg-[#365CFF] px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
                                24×7
                              </span>
                            )}
                            {lib.demoEnabled && (
                              <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#111827] shadow-sm">
                                {lib.demoIsFree ? "Free Demo" : `Demo ₹${Math.round(Number(lib.demoFeePaise ?? 0) / 100)}`}
                              </span>
                            )}
                          </div>

                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm ${
                              lib.availableSeats > 0
                                ? "bg-[#ECFDF5] text-[#065F46]"
                                : "bg-[#FEF2F2] text-[#991B1B]"
                            }`}
                          >
                            {lib.availableSeats}/{lib.totalSeats} seats open
                          </span>
                        </div>

                        {lib.activeOffers && lib.activeOffers[0] && (
                          <div className="absolute left-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#C9EA45] px-2.5 py-1 text-[10px] font-extrabold text-[#111827] shadow-sm">
                            <Tag className="h-3 w-3" />
                            {lib.activeOffers[0].discountType === "PERCENTAGE"
                              ? `${lib.activeOffers[0].discountValue}% OFF`
                              : `₹${Math.round(lib.activeOffers[0].discountValue / 100)} OFF`}
                            {lib.activeOffers[0].promoCode ? ` • ${lib.activeOffers[0].promoCode}` : ""}
                          </div>
                        )}
                      </div>
                    </Link>

                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                            className="text-base font-extrabold text-[#111827] leading-snug line-clamp-1"
                          >
                            {lib.name}
                          </Link>
                          <p className="mt-0.5 text-xs font-medium text-[#6B7280] line-clamp-1">
                            {lib.branchName} · {lib.areaLandmark || lib.city}, {lib.pinCode}
                          </p>
                        </div>

                        {price !== null && (
                          <div className="shrink-0 text-right">
                            <div className="inline-flex items-center text-base font-extrabold text-[#111827]">
                              <IndianRupee className="h-3.5 w-3.5" />
                              {price.toLocaleString("en-IN")}
                            </div>
                            <div className="text-[10px] font-medium text-[#6B7280]">onwards/mo</div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#4B5563]">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F3F4F6] px-2 py-1">
                          <Clock className="h-3 w-3 text-[#365CFF]" />
                          {timing}
                        </span>
                        {lib.distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#EEF2FF] px-2 py-1 text-[#365CFF]">
                            <MapPin className="h-3 w-3" />
                            {lib.distanceKm.toFixed(1)} km away
                          </span>
                        )}
                      </div>

                      {lib.facilities && lib.facilities.length > 0 && (
                        <FacilityBadges facilities={lib.facilities} maxVisible={4} />
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <Link
                          href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                          className="flex-1 inline-flex items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] py-2.5 text-xs font-bold text-[#111827] active:scale-[0.98] transition"
                        >
                          View Details
                        </Link>
                        <Link
                          href={`/libraries/${lib.slug}/join?branchId=${lib.branchId}`}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-2xl bg-[#365CFF] py-2.5 text-xs font-bold text-white shadow-[0_8px_18px_-8px_rgba(54,92,255,0.6)] active:scale-[0.98] transition"
                        >
                          Join &amp; Seat <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Owner Quick Onboarding Card */}
        <section className="rounded-3xl border border-[#E5E7EB] bg-white p-4.5 shadow-xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[#111827]">
              Own or manage a study library?
            </div>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              Plans start ₹999/mo · Manage seats, UPI/Cash &amp; reminders.
            </p>
          </div>
          <Link
            href="/register"
            className="shrink-0 rounded-full bg-[#111827] px-3.5 py-2 text-[11px] font-bold text-white active:scale-95 transition"
          >
            Start Free
          </Link>
        </section>
      </main>

      {/* Mobile Bottom Sheet for Extra Filters */}
      {showFiltersSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/40 backdrop-blur-xs"
          onClick={() => setShowFiltersSheet(false)}
        >
          <div
            className="w-full max-w-lg mx-auto rounded-t-3xl bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#111827]">Filter Study Libraries</h3>
              <button
                type="button"
                onClick={() => setShowFiltersSheet(false)}
                className="h-8 w-8 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#111827]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#374151] mb-1">PIN Code</label>
                <input
                  type="text"
                  maxLength={6}
                  value={pinFilter}
                  onChange={(e) => setPinFilter(e.target.value)}
                  placeholder="e.g. 462023"
                  className="w-full rounded-2xl border border-[#E5E7EB] px-3.5 py-2.5 text-sm outline-none focus:border-[#365CFF]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#374151] mb-1.5">Monthly Budget</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: "" as const, label: "Any" },
                    { value: "999" as const, label: "≤ ₹999" },
                    { value: "1500" as const, label: "≤ ₹1,500" },
                  ].map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => setMaxBudgetRupees(b.value)}
                      className={`rounded-2xl py-2.5 text-xs font-bold border transition ${
                        maxBudgetRupees === b.value
                          ? "border-[#365CFF] bg-[#365CFF]/10 text-[#365CFF]"
                          : "border-[#E5E7EB] bg-white text-[#4B5563]"
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOpen24x7Only((v) => !v)}
                  className={`rounded-full px-3.5 py-2 text-xs font-bold border ${
                    open24x7Only ? "border-[#365CFF] bg-[#365CFF] text-white" : "border-[#E5E7EB] text-[#374151]"
                  }`}
                >
                  24×7 Open
                </button>
                <button
                  type="button"
                  onClick={() => setFreeDemoOnly((v) => !v)}
                  className={`rounded-full px-3.5 py-2 text-xs font-bold border ${
                    freeDemoOnly ? "border-[#7551E8] bg-[#7551E8] text-white" : "border-[#E5E7EB] text-[#374151]"
                  }`}
                >
                  Free Demo Available
                </button>
                <button
                  type="button"
                  onClick={() => setOffersOnly((v) => !v)}
                  className={`rounded-full px-3.5 py-2 text-xs font-bold border ${
                    offersOnly ? "border-[#059669] bg-[#059669] text-white" : "border-[#E5E7EB] text-[#374151]"
                  }`}
                >
                  Active Deals Only
                </button>
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  resetAllFilters();
                  setShowFiltersSheet(false);
                }}
                className="flex-1 rounded-2xl border border-[#E5E7EB] py-3 text-xs font-bold text-[#111827]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppliedQuery(query);
                  setShowFiltersSheet(false);
                }}
                className="flex-[2] rounded-2xl bg-[#365CFF] py-3 text-xs font-bold text-white shadow-lg"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      <MobileBottomTabBar forceShow />
    </div>
  );
}
