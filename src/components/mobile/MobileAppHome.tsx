"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Building2,
  Clock,
  Compass,
  Gamepad2,
  Heart,
  IndianRupee,
  MapPin,
  PlusCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Timer,
  X,
} from "lucide-react";
import { FacilityBadges } from "@/components/facilities/FacilityUI";
import { AppLaunch3DSplash } from "@/components/mobile/AppLaunch3DSplash";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import {
  AppBottomSheet,
  AppButton,
  AppEmptyState,
  AppSectionHeader,
  AppToast,
  LibraryCardSkeleton,
} from "@/components/ui/DesignSystem";
import { useSavedAndRecentLibraries } from "@/lib/student-preferences";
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

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function MobileAppHome() {
  const router = useRouter();
  const { saved, recent, isSaved, toggleSaved } = useSavedAndRecentLibraries();

  const [libraries, setLibraries] = useState<AppLibraryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [greeting, setGreeting] = useState("Welcome back");

  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const [open24x7Only, setOpen24x7Only] = useState(false);
  const [freeDemoOnly, setFreeDemoOnly] = useState(false);
  const [offersOnly, setOffersOnly] = useState(false);
  const [maxBudgetRupees, setMaxBudgetRupees] = useState<"" | "999" | "1500">("");
  const [pinFilter, setPinFilter] = useState("");
  const [showFiltersSheet, setShowFiltersSheet] = useState(false);
  const [showSavedSheet, setShowSavedSheet] = useState(false);

  useEffect(() => {
    setGreeting(getTimeGreeting());
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2600);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const fetchFeed = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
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
        setRefreshing(false);
      }
    },
    [appliedQuery, coords, freeDemoOnly, maxBudgetRupees, offersOnly, open24x7Only, pinFilter]
  );

  useEffect(() => {
    fetchFeed(false);
  }, [fetchFeed]);

  // Request GPS location automatically at app startup (after optional 3D launch splash finishes)
  useEffect(() => {
    if (typeof window === "undefined" || !navigator.geolocation) return;
    if (window.sessionStorage.getItem("chapteratoz_geo_prompted") === "1") return;

    const triggerStartupGeo = () => {
      try {
        if (window.sessionStorage.getItem("chapteratoz_geo_prompted") === "1") return;
        window.sessionStorage.setItem("chapteratoz_geo_prompted", "1");
      } catch {
        // continue cleanly
      }
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocating(false);
        },
        () => {
          setLocating(false);
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    };

    const splashDone = window.sessionStorage.getItem("chapteratoz_launch_3d_done") === "1";
    if (splashDone) {
      const t = window.setTimeout(triggerStartupGeo, 450);
      return () => window.clearTimeout(t);
    }

    const onLaunchDone = () => triggerStartupGeo();
    window.addEventListener("chapteratoz:launch-done", onLaunchDone);
    const fallbackTimer = window.setTimeout(triggerStartupGeo, 2300);
    return () => {
      window.removeEventListener("chapteratoz:launch-done", onLaunchDone);
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  function handleLocateMe() {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
        setToastMsg("Sorted study halls near your location.");
      },
      () => {
        setLocating(false);
        setErrorMsg("Location permission declined. Search by city or PIN code.");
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

  function handleBookmark(lib: AppLibraryCard, cover: string) {
    const added = toggleSaved({
      slug: lib.slug,
      branchId: lib.branchId,
      name: lib.name,
      branchName: lib.branchName,
      city: lib.city,
      coverPhotoUrl: cover,
      availableSeats: lib.availableSeats,
      totalSeats: lib.totalSeats,
      minMonthlyRupees: minPriceRupees(lib),
    });
    setToastMsg(added ? `Saved ${lib.name} to bookmarks.` : `Removed ${lib.name} from bookmarks.`);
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

  const searchSuggestions = useMemo(() => {
    const citySet = Array.from(new Set(libraries.map((l) => l.city).filter(Boolean))).slice(0, 5);
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return citySet;
    const matchingLibs = libraries
      .filter(
        (l) =>
          l.name.toLowerCase().includes(trimmed) ||
          l.city.toLowerCase().includes(trimmed) ||
          (l.areaLandmark || "").toLowerCase().includes(trimmed)
      )
      .slice(0, 4)
      .map((l) => l.name);
    return Array.from(new Set([...matchingLibs, ...citySet])).slice(0, 5);
  }, [libraries, query]);

  const detectedCity = libraries[0]?.city || "India";

  return (
    <div className="min-h-dvh bg-[#F7F8FA] text-[#111827] pb-[calc(92px+env(safe-area-inset-bottom))] overflow-x-clip">
      <AppLaunch3DSplash />
      {/* Native Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-[#E6E9F0] pt-[max(10px,env(safe-area-inset-top))] shadow-[0_6px_22px_-16px_rgba(17,24,39,0.12)]">
        <div className="mx-auto max-w-lg px-4 pb-3 space-y-2.5">
          {/* Brand Logo + Company Name & Location Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/chapteratoz/icon-only.svg"
                alt="ChapterAtoZ logo"
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 rounded-xl border border-[#E6E9F0] bg-white p-0.5 shadow-2xs"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[15px] font-extrabold tracking-tight text-[#202B50]">
                    Chapter<span className="text-[#365CFF]">AtoZ</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleLocateMe}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition active:scale-95 ${
                      coords
                        ? "bg-[#EEF2FF] text-[#365CFF]"
                        : "bg-[#F1F4F9] text-[#4B5563]"
                    }`}
                  >
                    <MapPin className="h-2.5 w-2.5 shrink-0 text-[#365CFF]" />
                    <span className="max-w-[92px] truncate">
                      {coords ? "Near You" : locating ? "Locating..." : detectedCity}
                    </span>
                  </button>
                </div>
                <p className="text-[11px] font-medium text-[#6B7280] truncate">
                  {greeting} · Discover &amp; reserve study seats
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowSavedSheet(true)}
                aria-label="Open saved libraries"
                className="relative flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#E6E9F0] bg-white text-[#111827] active:scale-95 transition"
              >
                <Bookmark className={`h-3.5 w-3.5 ${saved.length > 0 ? "fill-[#365CFF] text-[#365CFF]" : ""}`} />
                {saved.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#365CFF] px-1 text-[9px] font-extrabold text-white">
                    {saved.length}
                  </span>
                )}
              </button>
              <Link
                href="/student"
                className="inline-flex h-8.5 items-center gap-1 rounded-full bg-[#111827] px-2.5 text-[11px] font-bold text-white active:scale-95 transition"
              >
                <QrCode className="h-3.5 w-3.5 text-[#C9EA45]" />
                <span>Pass</span>
              </Link>
            </div>
          </div>

          {/* Search Bar + Suggestions */}
          <div className="relative">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedQuery(query);
                setSearchFocused(false);
              }}
              className="flex items-center gap-2"
            >
              <div className="flex flex-1 items-center gap-2.5 rounded-2xl border border-[#E6E9F0] bg-[#F7F8FA] px-3.5 py-2.5 focus-within:border-[#365CFF] focus-within:bg-white transition">
                <Search className="h-4 w-4 shrink-0 text-[#365CFF]" />
                <input
                  type="search"
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search study hall, city, area or PIN..."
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
                    : "border-[#E6E9F0] bg-white text-[#111827]"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {hasActiveFilter && (
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#C9EA45] ring-2 ring-white" />
                )}
              </button>
            </form>

            {searchFocused && searchSuggestions.length > 0 && (
              <div className="absolute left-0 right-12 top-full mt-1.5 z-40 rounded-2xl border border-[#E6E9F0] bg-white p-2 shadow-xl space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                  Suggested Searches
                </div>
                {searchSuggestions.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onMouseDown={() => {
                      setQuery(item);
                      setAppliedQuery(item);
                      setSearchFocused(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#111827] hover:bg-[#F7F8FA]"
                  >
                    <Search className="h-3.5 w-3.5 text-[#365CFF]" />
                    <span className="truncate">{item}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Horizontal Quick Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={resetAllFilters}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                !hasActiveFilter ? "bg-[#111827] text-white" : "bg-[#F1F4F9] text-[#4B5563]"
              }`}
            >
              All Spaces
            </button>
            <button
              type="button"
              onClick={handleLocateMe}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                coords ? "bg-[#365CFF] text-white" : "bg-[#F1F4F9] text-[#4B5563]"
              }`}
            >
              <Compass className="h-3 w-3" />
              Near Me
            </button>
            <button
              type="button"
              onClick={() => setOpen24x7Only((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                open24x7Only ? "bg-[#365CFF] text-white" : "bg-[#F1F4F9] text-[#4B5563]"
              }`}
            >
              <Clock className="h-3 w-3" />
              24×7 Open
            </button>
            <button
              type="button"
              onClick={() => setFreeDemoOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                freeDemoOnly ? "bg-[#7551E8] text-white" : "bg-[#F1F4F9] text-[#4B5563]"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Free Demo
            </button>
            <button
              type="button"
              onClick={() => setOffersOnly((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                offersOnly ? "bg-[#059669] text-white" : "bg-[#F1F4F9] text-[#4B5563]"
              }`}
            >
              <Tag className="h-3 w-3" />
              Offers{activeOfferCount > 0 ? ` (${activeOfferCount})` : ""}
            </button>
            <button
              type="button"
              onClick={() => setMaxBudgetRupees((v) => (v === "999" ? "" : "999"))}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                maxBudgetRupees === "999" ? "bg-[#111827] text-white" : "bg-[#F1F4F9] text-[#4B5563]"
              }`}
            >
              Under ₹999
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 pt-4 space-y-6">
        {toastMsg && <AppToast message={toastMsg} tone="success" onDismiss={() => setToastMsg(null)} />}
        {errorMsg && <AppToast message={errorMsg} tone="error" onDismiss={() => setErrorMsg(null)} />}

        {/* Quick Action Story Bubbles */}
        <section aria-label="Quick app actions">
          <div className="flex items-start gap-3.5 overflow-x-auto pb-1 no-scrollbar">
            <Link
              href="/student"
              className="flex flex-col items-center gap-1.5 shrink-0 w-[64px] active:scale-95 transition"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#365CFF] to-[#7551E8] p-[2.5px] shadow-xs">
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
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#7551E8] to-[#E9A8C9] p-[2.5px] shadow-xs">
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
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#0EA5E9] to-[#22D3EE] p-[2.5px] shadow-xs">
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
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#10B981] to-[#34D399] p-[2.5px] shadow-xs">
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
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#F59E0B] to-[#FBBF24] p-[2.5px] shadow-xs">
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
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-[#202B50] to-[#365CFF] p-[2.5px] shadow-xs">
                <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-[#202B50]">
                  <Clock className="h-6 w-6" />
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#1F2937] text-center leading-tight">
                24×7 Halls
              </span>
            </button>
          </div>
        </section>

        {/* Action Spotlight Carousel */}
        <section aria-label="Featured spotlights">
          <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
            <Link
              href="/student"
              className="snap-start shrink-0 w-[85%] rounded-3xl bg-[#202B50] p-4.5 text-white shadow-[0_14px_28px_-14px_rgba(32,43,80,0.45)] active:scale-[0.98] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C9EA45]">
                  Student Wallet
                </span>
                <QrCode className="h-5 w-5 text-white/80" />
              </div>
              <h2 className="mt-2.5 text-base font-extrabold tracking-tight">
                Digital Library Pass &amp; Dues
              </h2>
              <p className="mt-1 text-xs text-white/80 leading-relaxed">
                Seat allocation, extension requests, UPI fee checkout &amp; bilingual PDF receipts.
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#C9EA45]">
                Open My Pass <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>

            <Link
              href="/app"
              className="snap-start shrink-0 w-[85%] rounded-3xl bg-[#065F46] p-4.5 text-white shadow-[0_14px_28px_-14px_rgba(5,150,105,0.4)] active:scale-[0.98] transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  Partner Studio
                </span>
                <Building2 className="h-5 w-5 text-white/85" />
              </div>
              <h2 className="mt-2.5 text-base font-extrabold tracking-tight">
                Seats, Shifts &amp; Collections
              </h2>
              <p className="mt-1 text-xs text-white/85 leading-relaxed">
                Manage enquiries, visual seat maps, cash/UPI ledgers &amp; WhatsApp reminders.
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-white">
                Launch Owner Studio <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          </div>
        </section>

        {/* Recently Viewed Shelf */}
        {recent.length > 0 && !hasActiveFilter && (
          <section className="space-y-2.5">
            <AppSectionHeader
              title="Recently Viewed"
              subtitle="Pick up right where you left off"
            />
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar">
              {recent.map((item, idx) => (
                <Link
                  key={item.branchId}
                  href={`/libraries/${item.slug}?branchId=${item.branchId}`}
                  className="snap-start shrink-0 w-[200px] rounded-2xl border border-[#E6E9F0] bg-white p-2.5 flex items-center gap-2.5 active:scale-[0.98] transition shadow-2xs"
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#E5E7EB]">
                    <Image
                      src={item.coverPhotoUrl || FALLBACK_COVERS[idx % FALLBACK_COVERS.length]}
                      alt={item.name}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#111827] truncate">{item.name}</div>
                    <div className="text-[10px] font-medium text-[#6B7280] truncate">{item.city}</div>
                    {typeof item.minMonthlyRupees === "number" && (
                      <div className="text-[11px] font-bold text-[#365CFF]">
                        ₹{item.minMonthlyRupees.toLocaleString("en-IN")}/mo
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Featured Horizontal Picks */}
        {!loading && featuredLibraries.length > 0 && !hasActiveFilter && (
          <section className="space-y-3">
            <AppSectionHeader
              title="Top Picks Near You"
              subtitle="Verified reading rooms with live seat status"
              action={
                <Link
                  href="/libraries"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#365CFF]"
                >
                  See all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />

            <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory pb-2 no-scrollbar">
              {featuredLibraries.map((lib, idx) => {
                const cover = lib.coverPhotoUrl || FALLBACK_COVERS[idx % FALLBACK_COVERS.length];
                const price = minPriceRupees(lib);
                const open24 = lib.openingHours ? isBranch24x7(lib.openingHours) : false;
                const savedNow = isSaved(lib.branchId);
                return (
                  <div
                    key={`${lib.branchId}-feat`}
                    className="snap-start shrink-0 w-[262px] rounded-3xl bg-white border border-[#E6E9F0] overflow-hidden shadow-[0_8px_24px_-12px_rgba(17,24,39,0.12)]"
                  >
                    <div className="relative h-36 w-full bg-[#E5E7EB]">
                      <Link href={`/libraries/${lib.slug}?branchId=${lib.branchId}`} className="block h-full w-full">
                        <Image src={cover} alt={lib.name} fill sizes="262px" className="object-cover" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleBookmark(lib, cover)}
                        aria-label={savedNow ? "Remove from saved libraries" : "Save library"}
                        className="absolute right-2.5 bottom-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#111827] shadow-sm active:scale-90 transition"
                      >
                        <Heart className={`h-4 w-4 ${savedNow ? "fill-[#E11D48] text-[#E11D48]" : ""}`} />
                      </button>

                      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5">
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

                    <Link
                      href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                      className="block p-3.5 space-y-1.5 active:bg-[#F8FAFC]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-[#111827] truncate">{lib.name}</h3>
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
                          <span className="text-[11px] font-semibold text-[#6B7280]">View plans</span>
                        )}
                        <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[10px] font-bold text-[#365CFF]">
                          Reserve →
                        </span>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Main Study Space Feed */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold tracking-tight text-[#111827]">
              {hasActiveFilter
                ? `Matching Libraries (${libraries.length})`
                : `Explore Study Spaces (${libraries.length})`}
            </h2>
            <div className="flex items-center gap-2">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#365CFF]"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchFeed(true)}
                aria-label="Refresh study spaces"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E6E9F0] bg-white text-[#6B7280] active:scale-95 transition"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#365CFF]" : ""}`} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-4">
              <LibraryCardSkeleton />
              <LibraryCardSkeleton />
            </div>
          ) : libraries.length === 0 ? (
            <AppEmptyState
              icon={Compass}
              title="No study libraries match right now"
              description="Try clearing your search filters, searching another city or PIN code, or register a new reading room."
              action={
                <>
                  {hasActiveFilter && (
                    <AppButton size="sm" onClick={resetAllFilters}>
                      Clear Filters
                    </AppButton>
                  )}
                  <Link
                    href="/register"
                    className="inline-flex min-h-[36px] items-center rounded-xl border border-[#E6E9F0] bg-white px-3.5 text-xs font-bold text-[#111827]"
                  >
                    List Your Library
                  </Link>
                </>
              }
            />
          ) : (
            <div className="space-y-4">
              {libraries.map((lib, idx) => {
                const cover = lib.coverPhotoUrl || FALLBACK_COVERS[idx % FALLBACK_COVERS.length];
                const open24 = lib.openingHours ? isBranch24x7(lib.openingHours) : false;
                const timing = lib.openingHours
                  ? formatOpeningHoursLabel(lib.openingHours)
                  : "6 AM – 11 PM";
                const price = minPriceRupees(lib);
                const savedNow = isSaved(lib.branchId);

                return (
                  <article
                    key={lib.branchId}
                    className="rounded-3xl bg-white border border-[#E6E9F0] overflow-hidden shadow-[0_10px_28px_-14px_rgba(17,24,39,0.12)]"
                  >
                    <div className="relative h-48 w-full bg-[#E5E7EB]">
                      <Link href={`/libraries/${lib.slug}?branchId=${lib.branchId}`} className="block h-full w-full">
                        <Image
                          src={cover}
                          alt={`${lib.name} - ${lib.branchName}`}
                          fill
                          sizes="(max-width: 640px) 100vw, 512px"
                          className="object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
                      </Link>

                      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {open24 && (
                            <span className="rounded-full bg-[#365CFF] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs">
                              24×7
                            </span>
                          )}
                          {lib.demoEnabled && (
                            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#111827] shadow-xs">
                              {lib.demoIsFree
                                ? "Free Demo"
                                : `Demo ₹${Math.round(Number(lib.demoFeePaise ?? 0) / 100)}`}
                            </span>
                          )}
                        </div>

                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold shadow-xs ${
                            lib.availableSeats > 0
                              ? "bg-[#ECFDF5] text-[#065F46]"
                              : "bg-[#FEF2F2] text-[#991B1B]"
                          }`}
                        >
                          {lib.availableSeats}/{lib.totalSeats} seats open
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleBookmark(lib, cover)}
                        aria-label={savedNow ? "Remove from saved libraries" : "Save library"}
                        className="absolute right-3 bottom-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#111827] shadow-md active:scale-90 transition"
                      >
                        <Heart className={`h-4 w-4 ${savedNow ? "fill-[#E11D48] text-[#E11D48]" : ""}`} />
                      </button>

                      {lib.activeOffers && lib.activeOffers[0] && (
                        <div className="pointer-events-none absolute left-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[#C9EA45] px-2.5 py-1 text-[10px] font-extrabold text-[#111827] shadow-xs">
                          <Tag className="h-3 w-3" />
                          {lib.activeOffers[0].discountType === "PERCENTAGE"
                            ? `${lib.activeOffers[0].discountValue}% OFF`
                            : `₹${Math.round(lib.activeOffers[0].discountValue / 100)} OFF`}
                          {lib.activeOffers[0].promoCode ? ` • ${lib.activeOffers[0].promoCode}` : ""}
                        </div>
                      )}
                    </div>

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
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F1F4F9] px-2 py-1">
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
                          className="flex-1 inline-flex items-center justify-center rounded-2xl border border-[#E6E9F0] bg-[#F7F8FA] py-2.5 text-xs font-bold text-[#111827] active:scale-[0.98] transition"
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

        {/* Owner Quick Card */}
        <section className="rounded-3xl border border-[#E6E9F0] bg-white p-4.5 shadow-2xs flex items-center justify-between gap-3">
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
            Start Trial
          </Link>
        </section>
      </main>

      {/* Filter Bottom Sheet */}
      <AppBottomSheet
        open={showFiltersSheet}
        onClose={() => setShowFiltersSheet(false)}
        title="Filter Study Libraries"
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#374151] mb-1">PIN Code</label>
            <input
              type="text"
              maxLength={6}
              value={pinFilter}
              onChange={(e) => setPinFilter(e.target.value)}
              placeholder="e.g. 462023"
              className="w-full rounded-2xl border border-[#E6E9F0] px-3.5 py-2.5 text-sm outline-none focus:border-[#365CFF]"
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
                      ? "border-[#365CFF] bg-[#EEF2FF] text-[#365CFF]"
                      : "border-[#E6E9F0] bg-white text-[#4B5563]"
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
                open24x7Only ? "border-[#365CFF] bg-[#365CFF] text-white" : "border-[#E6E9F0] text-[#374151]"
              }`}
            >
              24×7 Open
            </button>
            <button
              type="button"
              onClick={() => setFreeDemoOnly((v) => !v)}
              className={`rounded-full px-3.5 py-2 text-xs font-bold border ${
                freeDemoOnly ? "border-[#7551E8] bg-[#7551E8] text-white" : "border-[#E6E9F0] text-[#374151]"
              }`}
            >
              Free Demo Available
            </button>
            <button
              type="button"
              onClick={() => setOffersOnly((v) => !v)}
              className={`rounded-full px-3.5 py-2 text-xs font-bold border ${
                offersOnly ? "border-[#059669] bg-[#059669] text-white" : "border-[#E6E9F0] text-[#374151]"
              }`}
            >
              Active Deals Only
            </button>
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <AppButton
            variant="secondary"
            className="flex-1"
            onClick={() => {
              resetAllFilters();
              setShowFiltersSheet(false);
            }}
          >
            Reset
          </AppButton>
          <AppButton
            variant="primary"
            className="flex-[2]"
            onClick={() => {
              setAppliedQuery(query);
              setShowFiltersSheet(false);
            }}
          >
            Apply Filters
          </AppButton>
        </div>
      </AppBottomSheet>

      {/* Saved Libraries Bottom Sheet */}
      <AppBottomSheet
        open={showSavedSheet}
        onClose={() => setShowSavedSheet(false)}
        title={`Saved Study Spaces (${saved.length})`}
      >
        {saved.length === 0 ? (
          <p className="text-xs text-[#6B7280] py-4 text-center">
            Tap the heart icon on any study hall to bookmark it here for quick comparison.
          </p>
        ) : (
          <div className="space-y-2.5">
            {saved.map((item, idx) => (
              <div
                key={item.branchId}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6E9F0] p-2.5"
              >
                <Link
                  href={`/libraries/${item.slug}?branchId=${item.branchId}`}
                  onClick={() => setShowSavedSheet(false)}
                  className="flex items-center gap-3 min-w-0 flex-1"
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#E5E7EB]">
                    <Image
                      src={item.coverPhotoUrl || FALLBACK_COVERS[idx % FALLBACK_COVERS.length]}
                      alt={item.name}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#111827] truncate">{item.name}</div>
                    <div className="text-[11px] text-[#6B7280] truncate">
                      {item.branchName} · {item.city}
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => toggleSaved(item)}
                  aria-label="Remove bookmark"
                  className="p-2 text-[#E11D48] hover:bg-[#FEF2F2] rounded-xl transition"
                >
                  <Heart className="h-4 w-4 fill-[#E11D48]" />
                </button>
              </div>
            ))}
          </div>
        )}
      </AppBottomSheet>

      <MobileBottomTabBar forceShow />
    </div>
  );
}
