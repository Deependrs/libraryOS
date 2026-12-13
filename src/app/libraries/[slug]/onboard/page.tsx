"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Tag,
  Armchair,
} from "lucide-react";
import { formatOpeningHoursLabel, type OpeningHoursMap } from "@/lib/timing";
import {
  getEnabledShiftOptions,
  type ShiftCode,
  type ShiftPricingMap,
} from "@/lib/shifts";

interface OnboardBranch {
  id: string;
  name: string;
  city: string;
  addressLine: string;
  pinCode: string;
  availableSeats: number;
  totalSeats: number;
  openingHours?: OpeningHoursMap;
  shiftPricing?: ShiftPricingMap;
  membershipPlans: Array<{
    id: string;
    name: string;
    feePaise: number;
    durationDays: number | null;
  }>;
}

interface ActiveOffer {
  id: string;
  title: string;
  description: string | null;
  promoCode: string | null;
  discountType: "PERCENTAGE" | "FLAT_PAISE";
  discountValue: number;
  validUntil: string;
}

export default function VisitorOnboardingPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();

  const [libraryName, setLibraryName] = useState("");
  const [branches, setBranches] = useState<OnboardBranch[]>([]);
  const [activeOffers, setActiveOffers] = useState<ActiveOffer[]>([]);
  const [step, setStep] = useState<"VISITOR_FORM" | "PLANS_CHOICE" | "ENQUIRY_SAVED">("VISITOR_FORM");

  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [branchId, setBranchId] = useState("");
  const [preferredShift, setPreferredShift] = useState<ShiftCode>("FULL_TIME");
  const [preferredTiming, setPreferredTiming] = useState("Morning (6 AM - 2 PM)");
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [promoCode, setPromoCode] = useState("");

  const [visitDate, setVisitDate] = useState("");
  const [visitTime, setVisitTime] = useState("");
  const [mobileCheckMsg, setMobileCheckMsg] = useState<string | null>(null);
  const [duplicateStudent, setDuplicateStudent] = useState(false);
  const [savedEnquiry, setSavedEnquiry] = useState<{
    id: string;
    fullName: string;
    status: string;
    visitDate: string;
    visitTime: string;
    branchName: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    setVisitDate(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now));
    setVisitTime(
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(now)
    );

    const requestedBranchId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("branchId")
        : null;

    fetch(`/api/public/libraries/${params.slug}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) {
          setError(j.error?.message || "Library not found");
          return;
        }
        setLibraryName(j.data.library.name);
        const allBranches: OnboardBranch[] = j.data.branches ?? [];
        const matched = requestedBranchId
          ? allBranches.filter((b) => b.id === requestedBranchId)
          : [];
        const finalBranches = matched.length > 0 ? matched : allBranches;
        setBranches(finalBranches);
        setActiveOffers(j.data.activeOffers ?? []);
        if (finalBranches.length > 0) {
          setBranchId(finalBranches[0].id);
        }
      });
  }, [params.slug]);

  const currentBranch = branches.find((b) => b.id === branchId);
  const shifts = getEnabledShiftOptions(currentBranch?.shiftPricing);
  const chosenShiftObj = shifts.find((s) => s.code === preferredShift) ?? shifts[0];
  const chosenPlanObj = currentBranch?.membershipPlans.find((p) => p.id === selectedPlanId);

  const baseFeePaise = chosenPlanObj
    ? chosenPlanObj.feePaise
    : (chosenShiftObj?.feePaise ?? 100000);

  const matchedOffer = promoCode.trim()
    ? activeOffers.find((o) => o.promoCode?.toUpperCase() === promoCode.trim().toUpperCase())
    : activeOffers[0];

  const discountPaise = matchedOffer
    ? matchedOffer.discountType === "PERCENTAGE"
      ? Math.min(baseFeePaise, Math.round((baseFeePaise * matchedOffer.discountValue) / 100))
      : Math.min(baseFeePaise, matchedOffer.discountValue)
    : 0;
  const finalPayablePaise = Math.max(0, baseFeePaise - discountPaise);

  async function handleVisitorSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStep("PLANS_CHOICE");
  }

  async function handleJoinNow() {
    setError(null);
    setMobileCheckMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/public/libraries/${params.slug}/check-mobile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile }),
      });
      const json = await res.json();
      if (json.success && json.data.exists) {
        setDuplicateStudent(true);
        setMobileCheckMsg(json.data.message);
        return;
      }

      const qs = new URLSearchParams();
      if (branchId) qs.set("branchId", branchId);
      qs.set("shift", preferredShift);
      if (selectedPlanId) qs.set("planId", selectedPlanId);
      if (promoCode.trim()) qs.set("promo", promoCode.trim().toUpperCase());
      qs.set("name", fullName);
      qs.set("mobile", mobile);

      router.push(`/libraries/${params.slug}/join?${qs.toString()}`);
    } catch {
      setError("Unable to verify mobile number");
    } finally {
      setLoading(false);
    }
  }

  async function handleOnlyEnquiry() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/public/libraries/${params.slug}/enquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          fullName,
          mobile,
          preferredTiming,
          preferredShift,
          membershipPlanId: selectedPlanId || null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to save enquiry");
      setSavedEnquiry(json.data.enquiry);
      setStep("ENQUIRY_SAVED");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save enquiry");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-3.5">
          <Link
            href={`/libraries/${params.slug}`}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> Back to {libraryName || "Library"}
          </Link>
          <Link href="/student/login" className="text-xs sm:text-sm font-bold text-[#FF385C] hover:underline">
            Existing Student Login
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        {step === "VISITOR_FORM" && (
          <form
            onSubmit={handleVisitorSubmit}
            className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 airbnb-shadow space-y-5"
          >
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-extrabold text-[#E31C5F]">
                <Sparkles className="h-3.5 w-3.5" /> New Student Visitor Onboarding
              </span>
              <h1 className="mt-2.5 text-2xl font-extrabold text-slate-900">
                Welcome to {libraryName || "Library"}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Enter your visit details to view membership plans, discounts, timings, open seats, and
                choose whether to Join Now or save an Enquiry.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ankit Sharma"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Mobile Number *</label>
                <input
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="9876543210"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Selected Library &amp; Branch</label>
                <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-[#142B49]">
                  {libraryName || "Library"}
                  {currentBranch ? ` — ${currentBranch.name}` : ""}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Preferred Library Timing *
                </label>
                <select
                  value={preferredShift}
                  onChange={(e) => {
                    const val = e.target.value as ShiftCode;
                    setPreferredShift(val);
                    const found = shifts.find((s) => s.code === val);
                    if (found) setPreferredTiming(found.label);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                >
                  {shifts.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label} (₹{Math.round(s.feePaise / 100)}/mo)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Automatic Visit Date
                </label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  <span>{visitDate || "Today"}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Automatic Visit Time
                </label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700">
                  <Clock className="h-4 w-4 text-slate-400" />
                  <span>{visitTime || "Current IST"}</span>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF385C] to-[#E61E4D] py-3.5 text-sm font-extrabold text-white shadow-md hover:opacity-95 transition"
            >
              View Plans, Offers &amp; Options
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {step === "PLANS_CHOICE" && currentBranch && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 airbnb-card-shadow flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase text-slate-500">Visitor Summary</div>
                <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
                  {fullName} • {mobile}
                </h1>
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#FF385C]" /> {currentBranch.name}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-blue-600" />{" "}
                    {formatOpeningHoursLabel(currentBranch.openingHours)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                    <Armchair className="h-3.5 w-3.5" /> {currentBranch.availableSeats} /{" "}
                    {currentBranch.totalSeats} seats open
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep("VISITOR_FORM")}
                className="rounded-full border border-slate-300 px-4 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Edit Details
              </button>
            </div>

            {duplicateStudent && mobileCheckMsg && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-semibold text-amber-950">{mobileCheckMsg}</div>
                <Link
                  href="/student/login"
                  className="rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                >
                  Sign In to Student Portal →
                </Link>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-8 space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Available Membership Plans &amp; Shift Options
                  </h2>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {shifts.map((sh) => {
                      const selected = !selectedPlanId && preferredShift === sh.code;
                      return (
                        <button
                          key={sh.code}
                          type="button"
                          onClick={() => {
                            setSelectedPlanId("");
                            setPreferredShift(sh.code);
                            setPreferredTiming(sh.label);
                          }}
                          className={`rounded-2xl border p-4 text-left transition ${
                            selected
                              ? "border-[#FF385C] bg-rose-50/60 ring-1 ring-[#FF385C]"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-extrabold text-slate-900">{sh.label}</span>
                            <span className="text-lg font-extrabold text-[#FF385C]">
                              ₹{Math.round(sh.feePaise / 100)}/mo
                            </span>
                          </div>
                          <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                            <li>• Silent Study Hall • Private Portal &amp; Receipts</li>
                            <li>• Timings: {formatOpeningHoursLabel(currentBranch.openingHours)}</li>
                          </ul>
                        </button>
                      );
                    })}

                    {currentBranch.membershipPlans.map((p) => {
                      const selected = selectedPlanId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPlanId(p.id)}
                          className={`rounded-2xl border p-4 text-left transition ${
                            selected
                              ? "border-[#FF385C] bg-rose-50/60 ring-1 ring-[#FF385C]"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-extrabold text-slate-900">{p.name}</span>
                            <span className="text-lg font-extrabold text-[#FF385C]">
                              ₹{Math.round(p.feePaise / 100)}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-600">
                            Duration: {p.durationDays ?? 30} days • {currentBranch.availableSeats} open seats
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {activeOffers.length > 0 && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 space-y-2">
                      <div className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                        <Tag className="h-3.5 w-3.5 text-[#FF385C]" /> Offers &amp; Discounts Available
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {activeOffers.map((off) => (
                          <button
                            key={off.id}
                            type="button"
                            onClick={() => setPromoCode(off.promoCode || "")}
                            className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-amber-100"
                          >
                            {off.title} (
                            {off.discountType === "PERCENTAGE"
                              ? `${off.discountValue}% OFF`
                              : `₹${Math.round(off.discountValue / 100)} OFF`}
                            ){off.promoCode ? ` — ${off.promoCode}` : ""}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <aside className="lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-6 airbnb-shadow space-y-4">
                <div className="text-xs font-bold uppercase text-slate-500">Fee Summary</div>
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-200 text-xs">
                  <div className="flex justify-between p-3">
                    <span className="text-slate-600">Selected Plan</span>
                    <span className="font-bold text-slate-900">
                      {chosenPlanObj ? chosenPlanObj.name : chosenShiftObj?.label}
                    </span>
                  </div>
                  <div className="flex justify-between p-3">
                    <span className="text-slate-600">Monthly Price</span>
                    <span className="font-bold text-slate-900">
                      ₹{Math.round(baseFeePaise / 100)}
                    </span>
                  </div>
                  {discountPaise > 0 && (
                    <div className="flex justify-between p-3 text-emerald-700 bg-emerald-50/60">
                      <span className="font-semibold">
                        Discount {matchedOffer?.promoCode ? `(${matchedOffer.promoCode})` : ""}
                      </span>
                      <span className="font-extrabold">-₹{Math.round(discountPaise / 100)}</span>
                    </div>
                  )}
                  <div className="flex justify-between p-3 text-sm bg-slate-50">
                    <span className="font-extrabold text-slate-900">Final Payable Amount</span>
                    <span className="font-extrabold text-[#FF385C]">
                      ₹{Math.round(finalPayablePaise / 100)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleJoinNow}
                    className="w-full rounded-2xl bg-gradient-to-r from-[#FF385C] to-[#E61E4D] py-3.5 text-sm font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-50"
                  >
                    1. JOIN NOW
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleOnlyEnquiry}
                    className="w-full rounded-2xl border-2 border-slate-900 bg-white py-3 text-sm font-extrabold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
                  >
                    2. ONLY ENQUIRY
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  Membership &amp; seat activate only after verified online payment or physical cash
                  confirmation.
                </p>
              </aside>
            </div>
          </div>
        )}

        {step === "ENQUIRY_SAVED" && savedEnquiry && (
          <div className="mx-auto max-w-lg rounded-3xl border border-emerald-200 bg-white p-8 text-center airbnb-shadow space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900">
              ENQUIRY STATUS: {savedEnquiry.status}
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Thank You, {savedEnquiry.fullName}!
            </h1>
            <p className="text-xs text-slate-600">
              Your enquiry for <strong>{savedEnquiry.branchName}</strong> (Visit:{" "}
              {savedEnquiry.visitDate} at {savedEnquiry.visitTime}) has been recorded and is now visible
              to the library manager.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleJoinNow}
                className="rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-6 py-2.5 text-xs font-bold text-white"
              >
                Decided to Join? JOIN NOW
              </button>
              <Link
                href="/libraries"
                className="rounded-full border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-700"
              >
                Browse Libraries
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
