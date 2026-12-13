"use client";

import { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import { formatOpeningHoursLabel, isBranch24x7, type OpeningHoursMap } from "@/lib/timing";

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
  const [libraries, setLibraries] = useState<PublicLibraryCard[]>([]);
  const [q, setQ] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [maxPriceRupees, setMaxPriceRupees] = useState("");
  const [offersOnly, setOffersOnly] = useState(false);
  const [open24x7Only, setOpen24x7Only] = useState(false);
  const [freeDemoOnly, setFreeDemoOnly] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get("q");
    if (initialQ) setQ(initialQ);
  }, []);

  const fetchLibraries = useCallback(async () => {
    setLoading(true);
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

    const res = await fetch(`/api/public/libraries?${params.toString()}`);
    const json = await res.json();
    if (json.success) setLibraries(json.data.libraries);
    setLoading(false);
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
    <div className="min-h-screen bg-slate-50/40 text-slate-900">
      {/* Sticky Airbnb-style Glass Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF385C] to-[#E31C5F] text-white font-extrabold shadow-xs">
              L
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
                LibraryOS
              </span>
              <span className="hidden sm:inline text-xs font-semibold text-slate-500">
                Find Libraries
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 text-sm font-semibold">
            <Link
              href="/student/login"
              className="rounded-full px-3.5 py-2 text-slate-700 hover:bg-slate-100 transition"
            >
              Student Login
            </Link>
            <Link
              href="/register"
              className="rounded-full bg-slate-900 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition shadow-2xs"
            >
              List Your Library
            </Link>
          </div>
        </div>
      </header>

      {/* Hero + Floating Airbnb Search Pill */}
      <section className="border-b border-slate-200/70 bg-gradient-to-b from-rose-50/60 via-white to-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 pb-7">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200/80 px-3 py-1 text-[11px] font-bold text-[#E31C5F]">
                <Sparkles className="h-3.5 w-3.5" /> Verified Reading Rooms &amp; Study Halls Across India
              </div>
              <h1 className="mt-3 text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                Find Affordable Libraries &amp; Study Halls Near You
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Compare Reserved &amp; Non-Reserved fees, preview interior photos &amp; timings, check open seats,
                and book privately.
              </p>
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-2">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              100% Private Student Accounts — zero peer visibility
            </div>
          </div>

          {/* Airbnb Floating Pill Search Bar */}
          <div className="mt-6 rounded-3xl lg:rounded-full border border-slate-200 bg-white p-2.5 airbnb-shadow grid gap-2 sm:grid-cols-2 lg:grid-cols-12 items-center">
            <div className="lg:col-span-4 flex items-center gap-2.5 rounded-2xl lg:rounded-full px-4 py-2 hover:bg-slate-50 transition">
              <Search className="h-4 w-4 text-[#FF385C] shrink-0" />
              <div className="w-full">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Where</div>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="City, Area, or Library Name"
                  className="w-full text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
                />
              </div>
            </div>

            <div className="lg:col-span-2 lg:border-l border-slate-200 px-4 py-2 hover:bg-slate-50 rounded-2xl lg:rounded-none transition">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">PIN Code</div>
              <input
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                maxLength={6}
                placeholder="PIN Code (e.g. 800001)"
                className="w-full text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
              />
            </div>

            <div className="lg:col-span-3 lg:border-l border-slate-200 px-4 py-2 hover:bg-slate-50 rounded-2xl lg:rounded-none transition">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Monthly Budget</div>
              <input
                type="number"
                value={maxPriceRupees}
                onChange={(e) => setMaxPriceRupees(e.target.value)}
                placeholder="Max Monthly Budget (₹)"
                className="w-full text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
              />
            </div>

            <div className="lg:col-span-3 flex items-center justify-end gap-2 pl-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                className={`inline-flex flex-1 lg:flex-initial items-center justify-center gap-1.5 rounded-full border px-3.5 py-2.5 text-xs font-bold transition ${
                  coords
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Compass className="h-4 w-4" />
                {coords ? "Location Active" : "Near My Location"}
              </button>
              <button
                type="button"
                onClick={fetchLibraries}
                aria-label="Search libraries"
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 transition shrink-0"
              >
                <Search className="h-4 w-4" />
                <span className="hidden sm:inline">Search</span>
              </button>
            </div>
          </div>

          {/* Airbnb Category & Filter Chips Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold cursor-pointer transition ${
                  offersOnly
                    ? "border-amber-500 bg-amber-50 text-amber-950 shadow-2xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={offersOnly}
                  onChange={(e) => setOffersOnly(e.target.checked)}
                  className="accent-amber-600"
                />
                <Tag className="h-3.5 w-3.5 text-amber-600" />
                Special Offers Only
              </label>

              <label
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold cursor-pointer transition ${
                  open24x7Only
                    ? "border-blue-600 bg-blue-50 text-blue-950 shadow-2xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={open24x7Only}
                  onChange={(e) => setOpen24x7Only(e.target.checked)}
                  className="accent-blue-700"
                />
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                24/7 Open Only
              </label>

              <label
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold cursor-pointer transition ${
                  freeDemoOnly
                    ? "border-emerald-600 bg-emerald-50 text-emerald-950 shadow-2xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={freeDemoOnly}
                  onChange={(e) => setFreeDemoOnly(e.target.checked)}
                  className="accent-emerald-700"
                />
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                Free Demo Available
              </label>

              <button
                type="button"
                onClick={() => setMaxPriceRupees(maxPriceRupees === "1000" ? "" : "1000")}
                className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                  maxPriceRupees === "1000"
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                Budget Under ₹1,000
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              )}
            </div>

            <div className="text-xs font-semibold text-slate-500">
              {loading ? "Refreshing list..." : `${libraries.length} libraries found`}
            </div>
          </div>
        </div>
      </section>

      {/* Main Listings Grid */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 space-y-3 animate-pulse"
              >
                <div className="h-52 rounded-2xl bg-slate-200/80" />
                <div className="h-4 w-2/3 rounded bg-slate-200" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
                <div className="h-14 rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>
        ) : libraries.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden airbnb-shadow max-w-2xl mx-auto">
            <div className="relative h-44 w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/libraries/open-reading-lounge.jpg"
                alt="Calm modern reading room lounge"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#142B49]/85 via-[#142B49]/35 to-transparent" />
              <div className="absolute bottom-4 left-6 right-6 text-white">
                <div className="text-xs font-bold uppercase tracking-wider text-[#7CE5E0]">
                  Ready for Fresh Setup
                </div>
                <h2 className="font-heading text-xl font-extrabold mt-0.5">
                  {hasActiveFilters
                    ? "No matching libraries found for this search filter."
                    : "No libraries published yet."}
                </h2>
              </div>
            </div>
            <div className="p-8 text-center space-y-4">
              <p className="text-sm text-slate-600">
                {hasActiveFilters
                  ? "Try clearing your filters or increasing your monthly budget limit."
                  : "Register a library owner account to publish branches, photos, shift fees, offers, and live seats."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Show All Libraries
                  </button>
                )}
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-5 py-2.5 text-xs font-bold text-white hover:opacity-95 shadow-sm"
                >
                  List Your Library <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {libraries.map((lib, idx) => {
              const open24 = isBranch24x7(lib.openingHours);
              const timingLabel = formatOpeningHoursLabel(lib.openingHours);
              const topOffer = lib.activeOffers?.[0];
              const fallbackImg = FALLBACK_GALLERY[idx % FALLBACK_GALLERY.length];

              return (
                <article
                  key={lib.branchId}
                  className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/80 bg-white airbnb-card-shadow transition-all duration-300"
                >
                  <div>
                    {/* Airbnb Cover Photo Frame */}
                    <Link
                      href={`/libraries/${lib.slug}?branchId=${lib.branchId}`}
                      className="relative block h-56 w-full overflow-hidden bg-slate-100"
                    >
                      {lib.coverPhotoUrl ? (
                        <img
                          src={lib.coverPhotoUrl}
                          alt={lib.coverCaption || lib.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={fallbackImg}
                            alt={`${lib.name} study hall preview`}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#142B49]/70 via-transparent to-transparent" />
                          <span className="absolute bottom-2.5 left-3 rounded-full bg-black/55 backdrop-blur px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            Space Preview Photo
                          </span>
                        </>
                      )}

                      {/* Top Overlay Badges */}
                      <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                        {topOffer ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FF385C] px-3 py-1 text-[11px] font-extrabold text-white shadow-sm">
                            <Tag className="h-3 w-3" />
                            {topOffer.discountType === "PERCENTAGE"
                              ? `${topOffer.discountValue}% OFF`
                              : `₹${Math.round(topOffer.discountValue / 100)} OFF`}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 backdrop-blur px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-xs">
                            <ShieldCheck className="h-3 w-3 text-emerald-600" /> Verified
                          </span>
                        )}

                        <div className="flex items-center gap-1.5">
                          {(lib.photoCount ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur px-2.5 py-1 text-[11px] font-semibold text-white">
                              <Camera className="h-3 w-3" /> {lib.photoCount} photos
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bottom Caption Gradient */}
                      {lib.coverCaption && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 pt-6 pb-2.5">
                          <div className="text-xs font-semibold text-white truncate">{lib.coverCaption}</div>
                        </div>
                      )}
                    </Link>

                    {/* Content Body */}
                    <div className="p-5 space-y-3.5">
                      {topOffer && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/90 px-3 py-1.5 text-xs text-amber-950">
                          <span className="font-bold truncate">Offer: {topOffer.title}</span>
                          {topOffer.promoCode && (
                            <span className="shrink-0 rounded-md border border-dashed border-amber-400 bg-white px-2 py-0.5 font-mono text-[10px] font-extrabold text-amber-900">
                              {topOffer.promoCode}
                            </span>
                          )}
                        </div>
                      )}

                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/libraries/${lib.slug}?branchId=${lib.branchId}`} className="group/title">
                            <h2 className="text-lg font-extrabold text-slate-900 group-hover/title:text-[#FF385C] transition line-clamp-1">
                              {lib.name}
                            </h2>
                            <p className="text-xs font-semibold text-slate-500">{lib.branchName}</p>
                          </Link>
                          {lib.distanceKm !== null && (
                            <span className="shrink-0 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-[#E31C5F]">
                              {lib.distanceKm} km
                            </span>
                          )}
                        </div>

                        <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 leading-relaxed">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                          <span className="line-clamp-2">
                            {lib.addressLine}
                            {lib.areaLandmark ? `, ${lib.areaLandmark}` : ""}, {lib.city} - {lib.pinCode}
                          </span>
                        </p>
                      </div>

                      {/* Timing & Live Seat Availability Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            open24
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          {timingLabel}
                        </span>

                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {lib.availableSeats} seats available (out of {lib.totalSeats})
                        </span>

                        {lib.demoEnabled && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              lib.demoIsFree
                                ? "bg-violet-50 border border-violet-200 text-violet-800"
                                : "bg-amber-50 border border-amber-200 text-amber-900"
                            }`}
                          >
                            <Sparkles className="h-3 w-3" />
                            {lib.demoIsFree
                              ? `Free Demo (${lib.demoDurationDays ?? 1}d)`
                              : `Paid Demo: ₹${Math.round(Number(lib.demoFeePaise ?? 0) / 100)} (${lib.demoDurationDays ?? 1}d)`}
                          </span>
                        )}
                      </div>

                      {/* OYO-Style Dual Tariff Comparison */}
                      <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 text-xs">
                        <div className="rounded-xl bg-white p-2.5 border border-slate-100">
                          <div className="text-[11px] font-medium text-slate-500">Reserved Seat</div>
                          <div className="mt-0.5 flex items-center gap-0.5 font-extrabold text-slate-900 text-base">
                            <IndianRupee className="h-3.5 w-3.5 text-slate-700" />
                            {fmtInr(lib.reservedMonthlyPaise).replace("₹", "")}
                            {lib.reservedMonthlyPaise !== null && (
                              <span className="text-[11px] font-medium text-slate-500">/mo</span>
                            )}
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-2.5 border border-slate-100">
                          <div className="text-[11px] font-medium text-slate-500">Non-Reserved Seat</div>
                          <div className="mt-0.5 flex items-center gap-0.5 font-extrabold text-slate-900 text-base">
                            <IndianRupee className="h-3.5 w-3.5 text-slate-700" />
                            {fmtInr(lib.nonReservedMonthlyPaise).replace("₹", "")}
                            {lib.nonReservedMonthlyPaise !== null && (
                              <span className="text-[11px] font-medium text-slate-500">/mo</span>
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
                      className="col-span-3 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#142B49] py-3 text-xs sm:text-sm font-bold text-white group-hover:bg-gradient-to-r group-hover:from-[#FF385C] group-hover:to-[#E61E4D] transition-all shadow-xs"
                    >
                      Photos &amp; Join
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href={`/libraries/${lib.slug}/onboard?branchId=${lib.branchId}`}
                      className="col-span-2 inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 py-3 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
                    >
                      Enquiry
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
