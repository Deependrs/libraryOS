"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { formatOpeningHoursLabel, type OpeningHoursMap } from "@/lib/timing";
import { DashboardSkeleton } from "@/components/ui/DesignSystem";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

interface DemoBranchOption {
  id: string;
  name: string;
  addressLine: string;
  city: string;
  pinCode: string;
  openingHours?: OpeningHoursMap;
  demoEnabled?: boolean;
  demoIsFree?: boolean;
  demoFeePaise?: number;
  demoDurationDays?: number;
}

interface ConfirmedDemoBooking {
  id: string;
  bookingCode: string;
  fullName: string;
  mobileE164: string;
  preferredDate: string;
  preferredSlot: string;
  isFreeSnapshot: boolean;
  feePaiseSnapshot: number;
  durationDaysSnapshot: number;
  status: string;
  libraryName: string;
  branchName: string;
  branchAddress: string;
}

function DemoBookingInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const preBranchId = searchParams.get("branchId") || "";
  const isNativeApp = useIsNativeApp();

  const [libraryName, setLibraryName] = useState("");
  const [branches, setBranches] = useState<DemoBranchOption[]>([]);
  const [branchId, setBranchId] = useState(preBranchId);
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [preferredDate, setPreferredDate] = useState(new Date().toISOString().slice(0, 10));
  const [preferredSlot, setPreferredSlot] = useState<"MORNING" | "AFTERNOON" | "EVENING" | "FULL_DAY">(
    "MORNING"
  );
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmedDemoBooking | null>(null);

  useEffect(() => {
    fetch(`/api/public/libraries/${params.slug}`)
      .then((r) => r.json())
      .then((j) => {
        setLoading(false);
        if (!j.success) {
          setError(j.error?.message || "Library not found");
          return;
        }
        setLibraryName(j.data.library.name);
        const demoBranches = (j.data.branches as DemoBranchOption[]).filter((b) => b.demoEnabled);
        setBranches(demoBranches);
        if (demoBranches.length > 0) {
          const matched = demoBranches.find((b) => b.id === preBranchId);
          setBranchId(matched ? matched.id : demoBranches[0].id);
        }
      });
  }, [params.slug, preBranchId]);

  const activeBranch = branches.find((b) => b.id === branchId);

  async function handleBookDemo(e: React.FormEvent) {
    e.preventDefault();
    if (!branchId) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/libraries/${params.slug}/book-demo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          fullName,
          mobile,
          email,
          preferredDate,
          preferredSlot,
          notes,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Could not book demo pass");
      setConfirmed(json.data.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not book demo pass");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] p-4 sm:p-10">
        <div className="mx-auto max-w-4xl">
          <DashboardSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-[#F7F8FA] text-[#111827] pb-[max(2rem,env(safe-area-inset-bottom))]`}
    >
      <header
        className={`sticky top-0 z-30 border-b border-[#E6E9F0] bg-white/95 backdrop-blur-md ${
          isNativeApp ? "pt-[max(10px,env(safe-area-inset-top))]" : "pt-3.5"
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 pb-3.5">
          <Link
            href={`/libraries/${params.slug}`}
            className="inline-flex items-center gap-2 rounded-full border border-[#E6E9F0] bg-[#F7F8FA] px-3.5 py-1.5 text-xs sm:text-sm font-bold text-[#111827] hover:bg-[#E6E9F0]/50"
          >
            <ArrowLeft className="h-4 w-4" /> Back to {libraryName || "Library"}
          </Link>
          <Link
            href={`/libraries/${params.slug}/join`}
            className="rounded-full bg-[#365CFF] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#2a4de0]"
          >
            Full Membership Join →
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-8">
        {confirmed ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-emerald-200 bg-white p-8 airbnb-shadow space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-800">
                DEMO PASS BOOKED
              </span>
              <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
                {confirmed.libraryName} — {confirmed.branchName}
              </h1>
              <p className="mt-1 text-xs text-slate-500">{confirmed.branchAddress}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Demo Booking Code</span>
                <span className="font-mono font-extrabold text-slate-900">{confirmed.bookingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Student Name</span>
                <span className="font-bold text-slate-900">{confirmed.fullName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Visit Date &amp; Slot</span>
                <span className="font-bold text-slate-900">
                  {confirmed.preferredDate} ({confirmed.preferredSlot})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Demo Pass Type</span>
                <span className="font-extrabold text-[#365CFF]">
                  {confirmed.isFreeSnapshot
                    ? `FREE DEMO (${confirmed.durationDaysSnapshot} Day)`
                    : `PAID DEMO — ₹${Math.round(confirmed.feePaiseSnapshot / 100)} (${confirmed.durationDaysSnapshot} Day)`}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href={`/libraries/${params.slug}/join`}
                className="rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-6 py-2.5 text-xs font-bold text-white hover:opacity-95"
              >
                Ready to Join Full-Time? Book Seat
              </Link>
              <Link
                href="/libraries"
                className="rounded-full border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Explore More Libraries
              </Link>
            </div>
          </div>
        ) : branches.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center airbnb-shadow space-y-4">
            <h1 className="text-xl font-extrabold text-slate-900">
              Demo Pass Not Enabled Yet
            </h1>
            <p className="text-xs text-slate-500">
              {libraryName || "This library"} has not enabled trial/demo passes yet. You can still view
              photos, live seats, and join directly.
            </p>
            <div className="flex justify-center gap-3">
              <Link
                href={`/libraries/${params.slug}/join`}
                className="rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-5 py-2.5 text-xs font-bold text-white"
              >
                Join / Register as Student
              </Link>
              <Link
                href={`/libraries/${params.slug}`}
                className="rounded-full border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700"
              >
                Back to Library
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <form
              onSubmit={handleBookDemo}
              className="lg:col-span-8 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5 airbnb-card-shadow"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 border border-violet-200 px-3 py-1 text-[11px] font-extrabold text-violet-800">
                  <Sparkles className="h-3.5 w-3.5" /> Experience Study Hall Before Joining
                </span>
                <h1 className="mt-2.5 text-2xl font-extrabold text-slate-900">
                  Book Your Demo Pass — {libraryName}
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  Reserve a trial visit to check desk comfort, lighting, AC, silence, and facilities before
                  paying full monthly fees.
                </p>
              </div>

              {error && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
                  {error}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">Select Branch *</label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} —{" "}
                        {b.demoIsFree
                          ? `Free Demo (${b.demoDurationDays ?? 1} Day)`
                          : `Paid Demo ₹${Math.round(Number(b.demoFeePaise ?? 0) / 100)} (${b.demoDurationDays ?? 1} Day)`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rahul Kumar"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Mobile Number (+91) *</label>
                  <input
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Email (Optional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@email.com"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">Preferred Demo Date *</label>
                  <input
                    required
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">Preferred Time Slot *</label>
                  <select
                    value={preferredSlot}
                    onChange={(e) =>
                      setPreferredSlot(
                        e.target.value as "MORNING" | "AFTERNOON" | "EVENING" | "FULL_DAY"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  >
                    <option value="MORNING">Morning Session</option>
                    <option value="AFTERNOON">Afternoon Session</option>
                    <option value="EVENING">Evening Session</option>
                    <option value="FULL_DAY">Full Day Trial</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">Notes (Optional)</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Preparing for SSC/UPSC, want to try reserved AC hall..."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-2xl bg-gradient-to-r from-[#FF385C] to-[#E61E4D] py-3.5 text-sm font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-50 transition"
              >
                {submitting
                  ? "Booking Demo Pass..."
                  : activeBranch?.demoIsFree
                    ? "Confirm Free Demo Pass"
                    : `Book Demo Pass (₹${Math.round(Number(activeBranch?.demoFeePaise ?? 0) / 100)})`}
              </button>
            </form>

            {activeBranch && (
              <aside className="lg:col-span-4 lg:sticky lg:top-24">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 airbnb-shadow space-y-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Demo Pass Summary
                    </div>
                    <div className="mt-1 text-2xl font-extrabold text-slate-900">
                      {activeBranch.demoIsFree
                        ? "₹0 — FREE DEMO"
                        : `₹${Math.round(Number(activeBranch.demoFeePaise ?? 0) / 100)} Paid Demo`}
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 mt-0.5">
                      Valid for {activeBranch.demoDurationDays ?? 1} Day(s) Trial Visit
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 divide-y divide-slate-200 text-xs">
                    <div className="p-3 space-y-1">
                      <div className="font-bold text-slate-900">{activeBranch.name}</div>
                      <div className="flex items-start gap-1.5 text-slate-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>
                          {activeBranch.addressLine}, {activeBranch.city} - {activeBranch.pinCode}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between p-3">
                      <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                        <Clock className="h-3.5 w-3.5" /> Timings
                      </span>
                      <span className="font-bold text-slate-900">
                        {formatOpeningHoursLabel(activeBranch.openingHours)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-3">
                      <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                        <Calendar className="h-3.5 w-3.5" /> Payment
                      </span>
                      <span className="font-bold text-slate-900">
                        {activeBranch.demoIsFree ? "Free Entry" : "Pay at Library Desk"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                    No Aadhaar upload required just for taking a demo visit.
                  </div>
                </div>
              </aside>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function BookLibraryDemoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F8FA] p-4 sm:p-10">
          <div className="mx-auto max-w-4xl">
            <DashboardSkeleton />
          </div>
        </div>
      }
    >
      <DemoBookingInner />
    </Suspense>
  );
}
