"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  MapPin,
  Search,
  IndianRupee,
  Compass,
  ArrowRight,
  Clock,
  Tag,
  Camera,
  ShieldCheck,
  Sparkles,
  RotateCcw,
  AlertCircle,
  Heart,
} from "lucide-react";
import { formatOpeningHoursLabel, isBranch24x7, type OpeningHoursMap } from "@/lib/timing";
import { FacilityBadges } from "@/components/facilities/FacilityUI";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { useIsNativeApp } from "@/lib/mobile-app-mode";
import { useSavedAndRecentLibraries } from "@/lib/student-preferences";

interface PublicLibraryCard {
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

const FALLBACK_GALLERY = [
  "/images/libraries/hero-study-hall.jpg",
  "/images/libraries/study-cabins.jpg",
  "/images/libraries/open-reading-lounge.jpg",
  "/images/libraries/cafe-break-zone.jpg",
];

export default function DiscoverLibrariesPage() {
  const isNativeApp = useIsNativeApp();
  const { isSaved, toggleSaved } = useSavedAndRecentLibraries();
  const [libraries, setLibraries] = useState<PublicLibraryCard[]>([]);
  const [q, setQ] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [maxPriceRupees, setMaxPriceRupees] = useState("");
  const [offersOnly, setOffersOnly] = useState(false);
  const [open24x7Only, setOpen24x7Only] = useState(false);
  const [freeDemoOnly, setFreeDemoOnly] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get("q");
    if (initialQ) setQ(initialQ);
    if (sp.get("open24x7") === "true") setOpen24x7Only(true);
    if (sp.get("freeDemoOnly") === "true") setFreeDemoOnly(true);
    if (sp.get("offersOnly") === "true") setOffersOnly(true);
  }, []);

  const fetchLibraries = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (pinCode.trim()) params.set("pinCode", pinCode.trim());
    if (maxPriceRupees) params.set("maxPricePaise", String(Number(maxPriceRupees) * 100));
    if (offersOnly) params.set("offersOnly", "true");
    if (open24x7Only) params.set("open24x7", "true");
    if (freeDemoOnly) params.set("freeDemoOnly", "true");
    if (coords) {
      params.set("lat", String(coords.lat));
      params.set("lng", String(coords.lng));
    }

    try {
      const res = await fetch(`/api/public/libraries?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Unable to load libraries right now.");
      }
      setLibraries(json.data.libraries ?? []);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "Unable to load libraries right now.");
    } finally {
      setLoading(false);
    }
  }, [coords, freeDemoOnly, maxPriceRupees, offersOnly, open24x7Only, pinCode, q]);

  useEffect(() => {
    fetchLibraries();
  }, [fetchLibraries]);

  function handleUseMyLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    });
  }

  function handleClearFilters() {
    setQ("");
    setPinCode("");
    setMaxPriceRupees("");
    setOffersOnly(false);
    setOpen24x7Only(false);
    setFreeDemoOnly(false);
    setCoords(null);
  }

  const hasActiveFilters = Boolean(
    q.trim() ||
      pinCode.trim() ||
      maxPriceRupees ||
      offersOnly ||
      open24x7Only ||
      freeDemoOnly ||
      coords
  );

  const fmtInr = (paise: number | null) =>
    paise === null
      ? "Contact Library"
      : new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(paise / 100);

  return (
    <div
      className={`relative min-h-screen overflow-x-clip ${
        isNativeApp
          ? "bg-[#F5F7FB] text-[#111827] pb-[calc(88px+env(safe-area-inset-bottom))]"
          : "bg-[#F7F7F5] text-[#171A23]"
      }`}
    >
      {!isNativeApp && <SculpturalWhiteBackdrop mode="rich" />}

      <div className="relative z-10 flex min-h-screen flex-col">
        {isNativeApp ? (
          <header className="sticky top-0 z-30 border-b border-[#EAEDF4] bg-white/95 backdrop-blur-xl pt-[max(10px,env(safe-area-inset-top))] shadow-[0_6px_22px_-16px_rgba(17,24,39,0.12)]">
            <div className="mx-auto max-w-lg px-4 pb-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/chapteratoz/icon-only.svg"
                    alt="ChapterAtoZ"
                    width={32}
                    height={32}
                    className="h-8 w-8 shrink-0 rounded-xl border border-[#E6E9F0] bg-white p-0.5"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold tracking-tight text-[#202B50] leading-tight">
                      Chapter<span className="text-[#365CFF]">AtoZ</span>{" "}
                      <span className="text-xs font-bold text-[#6B7280]">Explore</span>
                    </div>
                    <p className="text-[11px] font-medium text-[#6B7280] truncate">
                      {loading ? "Finding study halls..." : `${libraries.length} spaces available`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                    coords
                      ? "bg-[#365CFF] text-white"
                      : "border border-[#E5E7EB] bg-[#F8FAFC] text-[#111827]"
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  {coords ? "GPS On" : "Near Me"}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 focus-within:border-[#365CFF] focus-within:bg-white">
                  <Search className="h-4 w-4 shrink-0 text-[#365CFF]" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") fetchLibraries();
                    }}
                    placeholder="City, area, library name..."
                    className="w-full bg-transparent text-[13px] font-medium text-[#111827] placeholder:text-[#9CA3AF] outline-none"
                  />
                </div>
                <input
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  maxLength={6}
                  placeholder="PIN"
                  className="w-20 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-center text-[13px] font-medium text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:border-[#365CFF]"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setOpen24x7Only((v) => !v)}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                    open24x7Only ? "bg-[#365CFF] text-white" : "bg-[#F1F5F9] text-[#4B5563]"
                  }`}
                >
                  <Clock className="h-3 w-3" /> 24×7 Open
                </button>
                <button
                  type="button"
                  onClick={() => setFreeDemoOnly((v) => !v)}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                    freeDemoOnly ? "bg-[#7551E8] text-white" : "bg-[#F1F5F9] text-[#4B5563]"
                  }`}
                >
                  <Sparkles className="h-3 w-3" /> Free Demo
                </button>
                <button
                  type="button"
                  onClick={() => setOffersOnly((v) => !v)}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                    offersOnly ? "bg-[#059669] text-white" : "bg-[#F1F5F9] text-[#4B5563]"
                  }`}
                >
                  <Tag className="h-3 w-3" /> Offers
                </button>
                <button
                  type="button"
                  onClick={() => setMaxPriceRupees(maxPriceRupees === "1000" ? "" : "1000")}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                    maxPriceRupees === "1000" ? "bg-[#111827] text-white" : "bg-[#F1F5F9] text-[#4B5563]"
                  }`}
                >
                  Under ₹1,000
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-3 py-1.5 text-[11px] font-bold text-[#991B1B]"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset
                  </button>
                )}
              </div>
            </div>
          </header>
        ) : (
          <>
            <SculpturalHeader
              subtitle="Find Libraries"
              rightSecondaryHref="/student/login"
              rightSecondaryLabel="Student Login"
              rightPrimaryHref="/register"
              rightPrimaryLabel="List Your Library"
            />

            {/* Sculptural Hero + Floating Search Surface */}
            <section className="pt-8 pb-8 sm:pt-12 sm:pb-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/88 backdrop-blur-xl p-5 sm:p-8 lg:p-10 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.14)]">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
                <div className="max-w-2xl space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#F0F0EE] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                      <span className="h-2 w-2 rounded-full bg-[#C9EA45] ring-2 ring-[#365CFF]/25" />
                      Study Space Discovery
                    </div>
                    <Link
                      href="/student/login"
                      className="sm:hidden inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold text-[#171A23] hover:bg-[#F7F7F5]"
                    >
                      Student Login
                    </Link>
                  </div>
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-[#171A23] leading-[1.12]">
                    Find a Space That Helps You Focus.
                  </h1>
                  <p className="text-sm sm:text-base text-[#646A75] leading-relaxed">
                    Explore reading rooms and study libraries, compare facilities and timings, and find
                    a study space that fits your routine.
                  </p>
                </div>

                <div className="hidden lg:flex items-center gap-2.5 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-2.5 text-xs font-semibold text-[#171A23] shrink-0">
                  <ShieldCheck className="h-4 w-4 text-[#365CFF] shrink-0" />
                  <span>Private Student Accounts &amp; Direct Enquiries</span>
                </div>
              </div>

              {/* Prominent Floating Search Panel */}
              <div className="mt-7 rounded-2xl lg:rounded-full border border-[#E5E5E2] bg-[#FFFFFF] p-2 sm:p-2.5 shadow-[0_14px_34px_-18px_rgba(23,26,35,0.16)] grid gap-2 sm:grid-cols-2 lg:grid-cols-12 items-center">
                <div className="lg:col-span-4 flex items-center gap-2.5 rounded-xl lg:rounded-full px-3.5 py-2 hover:bg-[#F7F7F5] transition">
                  <Search className="h-4 w-4 text-[#365CFF] shrink-0" />
                  <div className="w-full min-w-0">
                    <label
                      htmlFor="discover-search-q"
                      className="block text-[10px] font-bold uppercase tracking-wider text-[#8A9099]"
                    >
                      City, Area or Library Name
                    </label>
                    <input
                      id="discover-search-q"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") fetchLibraries();
                      }}
                      placeholder="City, Area, or Library Name"
                      className="w-full text-sm font-medium text-[#171A23] placeholder:text-[#8A9099] outline-none bg-transparent"
                    />
                  </div>
                </div>

                <div className="lg:col-span-2 lg:border-l border-[#E5E5E2] px-3.5 py-2 hover:bg-[#F7F7F5] rounded-xl lg:rounded-none transition">
                  <label
                    htmlFor="discover-pin"
                    className="block text-[10px] font-bold uppercase tracking-wider text-[#8A9099]"
                  >
                    PIN Code
                  </label>
                  <input
                    id="discover-pin"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") fetchLibraries();
                    }}
                    maxLength={6}
                    placeholder="e.g. 462001"
                    className="w-full text-sm font-medium text-[#171A23] placeholder:text-[#8A9099] outline-none bg-transparent"
                  />
                </div>

                <div className="lg:col-span-3 lg:border-l border-[#E5E5E2] px-3.5 py-2 hover:bg-[#F7F7F5] rounded-xl lg:rounded-none transition">
                  <label
                    htmlFor="discover-budget"
                    className="block text-[10px] font-bold uppercase tracking-wider text-[#8A9099]"
                  >
                    Monthly Budget
                  </label>
                  <input
                    id="discover-budget"
                    type="number"
                    min={0}
                    value={maxPriceRupees}
                    onChange={(e) => setMaxPriceRupees(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") fetchLibraries();
                    }}
                    placeholder="Max Budget (₹ / mo)"
                    className="w-full text-sm font-medium text-[#171A23] placeholder:text-[#8A9099] outline-none bg-transparent"
                  />
                </div>

                <div className="lg:col-span-3 flex items-center justify-end gap-2 sm:col-span-2 lg:pl-2">
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    className={`inline-flex flex-1 lg:flex-initial items-center justify-center gap-1.5 rounded-full border px-3.5 py-2.5 text-xs font-semibold transition ${
                      coords
                        ? "border-[#365CFF] bg-[#365CFF]/10 text-[#365CFF]"
                        : "border-[#E5E5E2] bg-[#F7F7F5] text-[#171A23] hover:bg-[#E8E8E6]"
                    }`}
                  >
                    <Compass className="h-4 w-4 shrink-0" />
                    <span className="truncate">{coords ? "Location Active" : "Near My Location"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={fetchLibraries}
                    aria-label="Search libraries"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#171A23] px-4 sm:px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#365CFF] transition shrink-0"
                  >
                    <Search className="h-4 w-4" />
                    <span className="hidden sm:inline">Search</span>
                  </button>
                </div>
              </div>

              {/* Filter Chips + Live Count */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer transition ${
                      offersOnly
                        ? "border-[#F18B82] bg-[#F18B82]/15 text-[#171A23]"
                        : "border-[#E5E5E2] bg-[#FFFFFF] text-[#646A75] hover:border-[#C8C9CE]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={offersOnly}
                      onChange={(e) => setOffersOnly(e.target.checked)}
                      className="accent-[#365CFF]"
                    />
                    <Tag className="h-3.5 w-3.5 text-[#F18B82]" />
                    Special Offers Only
                  </label>

                  <label
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer transition ${
                      open24x7Only
                        ? "border-[#365CFF] bg-[#365CFF]/10 text-[#171A23]"
                        : "border-[#E5E5E2] bg-[#FFFFFF] text-[#646A75] hover:border-[#C8C9CE]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={open24x7Only}
                      onChange={(e) => setOpen24x7Only(e.target.checked)}
                      className="accent-[#365CFF]"
                    />
                    <Clock className="h-3.5 w-3.5 text-[#365CFF]" />
                    24/7 Open Only
                  </label>

                  <label
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold cursor-pointer transition ${
                      freeDemoOnly
                        ? "border-[#7551E8] bg-[#7551E8]/10 text-[#171A23]"
                        : "border-[#E5E5E2] bg-[#FFFFFF] text-[#646A75] hover:border-[#C8C9CE]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={freeDemoOnly}
                      onChange={(e) => setFreeDemoOnly(e.target.checked)}
                      className="accent-[#7551E8]"
                    />
                    <Sparkles className="h-3.5 w-3.5 text-[#7551E8]" />
                    Free Demo Available
                  </label>

                  <button
                    type="button"
                    onClick={() => setMaxPriceRupees(maxPriceRupees === "1000" ? "" : "1000")}
                    className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                      maxPriceRupees === "1000"
                        ? "border-[#171A23] bg-[#171A23] text-white"
                        : "border-[#E5E5E2] bg-[#FFFFFF] text-[#646A75] hover:border-[#C8C9CE]"
                    }`}
                  >
                    Budget Under ₹1,000
                  </button>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1 rounded-full border border-[#F18B82]/50 bg-[#F18B82]/10 px-3 py-2 text-xs font-semibold text-[#171A23] hover:bg-[#F18B82]/20 transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset
                    </button>
                  )}
                </div>

                <div className="font-mono text-xs font-medium text-[#646A75]">
                  {loading ? "Refreshing list..." : `${libraries.length} libraries found`}
                </div>
              </div>
            </div>
          </div>
        </section>
          </>
        )}

        {/* Main Listings Grid */}
        <main
          className={`mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 ${
            isNativeApp ? "pt-4 pb-6" : "pb-16"
          }`}
        >
          {fetchError && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F18B82] bg-[#FFFFFF] p-4 text-sm text-[#171A23] shadow-xs">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4 text-[#F18B82] shrink-0" />
                <span>{fetchError}</span>
              </div>
              <button
                type="button"
                onClick={fetchLibraries}
                className="rounded-full bg-[#171A23] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#365CFF] transition"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-[1.75rem] border border-[#E5E5E2] bg-[#FFFFFF] p-5 space-y-4 animate-pulse shadow-xs"
                >
                  <div className="h-52 rounded-2xl bg-[#F0F0EE]" />
                  <div className="h-5 w-2/3 rounded-lg bg-[#E8E8E6]" />
                  <div className="h-3.5 w-1/2 rounded-lg bg-[#F0F0EE]" />
                  <div className="grid grid-cols-2 gap-3">
                    <div className="h-14 rounded-xl bg-[#F0F0EE]" />
                    <div className="h-14 rounded-xl bg-[#F0F0EE]" />
                  </div>
                  <div className="h-10 rounded-full bg-[#E8E8E6]" />
                </div>
              ))}
            </div>
          ) : libraries.length === 0 ? (
            <div className="mx-auto max-w-2xl overflow-hidden rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] shadow-[0_20px_50px_-28px_rgba(23,26,35,0.16)]">
              <div className="relative h-48 w-full bg-[#F0F0EE]">
                <Image
                  src="/images/libraries/open-reading-lounge.jpg"
                  alt="Calm reading room lounge"
                  fill
                  sizes="(max-width: 768px) 100vw, 672px"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#171A23]/80 via-[#171A23]/30 to-transparent" />
                <div className="absolute bottom-5 left-6 right-6 text-white">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#C9EA45]">
                    Directory
                  </div>
                  <h2 className="mt-1 text-xl font-extrabold">
                    {hasActiveFilters
                      ? "No matching libraries found for this search filter."
                      : "No libraries published yet."}
                  </h2>
                </div>
              </div>
              <div className="p-8 text-center space-y-5">
                <p className="text-sm text-[#646A75]">
                  {hasActiveFilters
                    ? "Try clearing your filters, trying another PIN code, or increasing your monthly budget."
                    : "Library owners can register to publish branches, hall photos, shift pricing, and open seats."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#171A23] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#365CFF] transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Show All Libraries
                    </button>
                  )}
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#365CFF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2a4de0] transition"
                  >
                    List Your Library <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {libraries.map((lib, idx) => {
                const open24 = isBranch24x7(lib.openingHours);
                const timingLabel = formatOpeningHoursLabel(lib.openingHours);
                const topOffer = lib.activeOffers?.[0];
                const fallbackImg = FALLBACK_GALLERY[idx % FALLBACK_GALLERY.length];

                return (
                  <article
                    key={lib.branchId}
                    className="group flex flex-col justify-between overflow-hidden rounded-[1.75rem] border border-[#E5E5E2] bg-[#FFFFFF] shadow-[0_12px_32px_-20px_rgba(23,26,35,0.14)] hover:shadow-[0_24px_48px_-24px_rgba(54,92,255,0.22)] hover:-translate-y-1 transition-all duration-300"
                  >
                    <div>
                      {/* Cover Photo Frame */}
                      <div className="relative h-56 w-full overflow-hidden bg-[#F0F0EE]">
                        <Link
                          href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                          className="relative block h-full w-full"
                        >
                          {lib.coverPhotoUrl ? (
                            <Image
                              src={lib.coverPhotoUrl}
                              alt={lib.coverCaption || lib.name}
                              fill
                              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                              className="object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <>
                              <Image
                                src={fallbackImg}
                                alt={`${lib.name} reading hall preview`}
                                fill
                                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                                className="object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#171A23]/65 via-transparent to-transparent" />
                              <span className="absolute bottom-3 left-3 rounded-full bg-[#171A23]/70 backdrop-blur px-2.5 py-0.5 text-[10px] font-semibold text-white">
                                Space Preview Photo
                              </span>
                            </>
                          )}
                        </Link>

                        <button
                          type="button"
                          onClick={() =>
                            toggleSaved({
                              slug: lib.slug,
                              branchId: lib.branchId,
                              name: lib.name,
                              branchName: lib.branchName,
                              city: lib.city,
                              coverPhotoUrl: lib.coverPhotoUrl || fallbackImg,
                              availableSeats: lib.availableSeats,
                              totalSeats: lib.totalSeats,
                              minMonthlyRupees: lib.nonReservedMonthlyPaise
                                ? Math.round(lib.nonReservedMonthlyPaise / 100)
                                : lib.reservedMonthlyPaise
                                  ? Math.round(lib.reservedMonthlyPaise / 100)
                                  : null,
                            })
                          }
                          aria-label={isSaved(lib.branchId) ? "Remove saved library" : "Save library"}
                          className="absolute right-3 bottom-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#111827] shadow-md active:scale-90 transition"
                        >
                          <Heart
                            className={`h-4 w-4 ${
                              isSaved(lib.branchId) ? "fill-[#E11D48] text-[#E11D48]" : ""
                            }`}
                          />
                        </button>

                        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                          {topOffer ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#365CFF] px-3 py-1 text-[11px] font-bold text-white shadow-xs">
                              <Tag className="h-3 w-3" />
                              {topOffer.discountType === "PERCENTAGE"
                                ? `${topOffer.discountValue}% OFF`
                                : `₹${Math.round(topOffer.discountValue / 100)} OFF`}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFFFF]/92 backdrop-blur px-2.5 py-1 text-[11px] font-bold text-[#171A23] shadow-xs">
                              <ShieldCheck className="h-3 w-3 text-[#365CFF]" /> Verified
                            </span>
                          )}

                          {(lib.photoCount ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#171A23]/70 backdrop-blur px-2.5 py-1 text-[11px] font-semibold text-white">
                              <Camera className="h-3 w-3" /> {lib.photoCount} photos
                            </span>
                          )}
                        </div>

                        {lib.coverCaption && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#171A23]/75 via-[#171A23]/25 to-transparent px-3.5 pt-6 pb-2.5">
                            <div className="text-xs font-semibold text-white truncate">
                              {lib.coverCaption}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Card Body */}
                      <div className="p-5 space-y-3.5">
                        {topOffer && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C9EA45]/60 bg-[#C9EA45]/20 px-3 py-1.5 text-xs text-[#171A23]">
                            <span className="font-bold truncate">Offer: {topOffer.title}</span>
                            {topOffer.promoCode && (
                              <span className="shrink-0 rounded-md border border-[#E5E5E2] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-bold text-[#171A23]">
                                {topOffer.promoCode}
                              </span>
                            )}
                          </div>
                        )}

                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                              className="group/title min-w-0"
                            >
                              <h2 className="text-lg font-extrabold text-[#171A23] group-hover/title:text-[#365CFF] transition line-clamp-1">
                                {lib.name}
                              </h2>
                              <p className="text-xs font-semibold text-[#646A75] truncate">
                                {lib.branchName}
                              </p>
                            </Link>
                            {lib.distanceKm !== null && (
                              <span className="shrink-0 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-0.5 text-[11px] font-bold text-[#365CFF]">
                                {lib.distanceKm} km
                              </span>
                            )}
                          </div>

                          <p className="mt-2 flex items-start gap-1.5 text-xs text-[#646A75] leading-relaxed">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8A9099] mt-0.5" />
                            <span className="line-clamp-2">
                              {lib.addressLine}
                              {lib.areaLandmark ? `, ${lib.areaLandmark}` : ""}, {lib.city} -{" "}
                              {lib.pinCode}
                            </span>
                          </p>
                        </div>

                        {/* Shift Timings & Availability Badges */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                              open24
                                ? "border-[#365CFF]/30 bg-[#365CFF]/8 text-[#365CFF]"
                                : "border-[#E5E5E2] bg-[#F7F7F5] text-[#171A23]"
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {timingLabel}
                          </span>

                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-1 text-[11px] font-semibold text-[#171A23]">
                            <span className="h-2 w-2 rounded-full bg-[#C9EA45] ring-1 ring-[#171A23]/15" />
                            {lib.availableSeats} / {lib.totalSeats} seats open
                          </span>

                          {lib.demoEnabled && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#7551E8]/30 bg-[#7551E8]/10 px-2.5 py-1 text-[11px] font-semibold text-[#7551E8]">
                              <Sparkles className="h-3 w-3" />
                              {lib.demoIsFree
                                ? `Free Demo (${lib.demoDurationDays ?? 1}d)`
                                : `Demo: ₹${Math.round(Number(lib.demoFeePaise ?? 0) / 100)} (${lib.demoDurationDays ?? 1}d)`}
                            </span>
                          )}
                        </div>

                        {lib.facilities && lib.facilities.length > 0 && (
                          <FacilityBadges facilities={lib.facilities} maxVisible={5} />
                        )}

                        {/* Reserved / Non-Reserved Tariff Comparison */}
                        <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-3 text-xs">
                          <div className="rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] p-2.5">
                            <div className="text-[11px] font-medium text-[#646A75]">
                              Reserved Seat
                            </div>
                            <div className="mt-0.5 flex items-center gap-0.5 font-extrabold text-[#171A23] text-base">
                              <IndianRupee className="h-3.5 w-3.5 text-[#365CFF]" />
                              {fmtInr(lib.reservedMonthlyPaise).replace("₹", "")}
                              {lib.reservedMonthlyPaise !== null && (
                                <span className="text-[11px] font-medium text-[#8A9099]">/mo</span>
                              )}
                            </div>
                          </div>
                          <div className="rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] p-2.5">
                            <div className="text-[11px] font-medium text-[#646A75]">
                              Non-Reserved
                            </div>
                            <div className="mt-0.5 flex items-center gap-0.5 font-extrabold text-[#171A23] text-base">
                              <IndianRupee className="h-3.5 w-3.5 text-[#646A75]" />
                              {fmtInr(lib.nonReservedMonthlyPaise).replace("₹", "")}
                              {lib.nonReservedMonthlyPaise !== null && (
                                <span className="text-[11px] font-medium text-[#8A9099]">/mo</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* CTA Footer */}
                    <div className="px-5 pb-5 grid grid-cols-5 gap-2">
                      <Link
                        href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                        className="col-span-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#171A23] py-3 text-xs sm:text-sm font-semibold text-white group-hover:bg-[#365CFF] transition-colors shadow-xs"
                      >
                        View Library
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        href={`/libraries/${lib.slug}/onboard?branchId=${lib.branchId}`}
                        className="col-span-2 inline-flex items-center justify-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] py-3 text-xs font-semibold text-[#171A23] hover:bg-[#E8E8E6] transition"
                      >
                        Enquire
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
