"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Tag,
  Armchair,
  ArrowLeft,
} from "lucide-react";
import { formatOpeningHoursLabel, type OpeningHoursMap } from "@/lib/timing";
import {
  getEnabledShiftOptions,
  type ShiftCode,
  type ShiftPricingMap,
} from "@/lib/shifts";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { AppToast } from "@/components/ui/DesignSystem";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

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
  const isNativeApp = useIsNativeApp();

  const [libraryName, setLibraryName] = useState("");
  const [branches, setBranches] = useState<OnboardBranch[]>([]);
  const [activeOffers, setActiveOffers] = useState<ActiveOffer[]>([]);
  const [step, setStep] = useState<"VISITOR_FORM" | "PLANS_CHOICE" | "ENQUIRY_SAVED">(
    "VISITOR_FORM"
  );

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
      })
      .catch(() => setError("Unable to load library details right now."));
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
    <div
      className={`relative min-h-screen overflow-x-clip pb-[max(2rem,env(safe-area-inset-bottom))] ${
        isNativeApp ? "bg-[#F7F8FA] text-[#111827]" : "bg-[#F7F7F5] text-[#171A23]"
      }`}
    >
      {!isNativeApp && <SculpturalWhiteBackdrop mode="subtle" />}

      <div className="relative z-10 flex min-h-screen flex-col">
        {isNativeApp ? (
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#E6E9F0] bg-white/95 backdrop-blur-xl px-4 pb-3 pt-[max(10px,env(safe-area-inset-top))]">
            <Link
              href={`/libraries/${params.slug}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E6E9F0] bg-[#F7F8FA] px-3 text-xs font-bold text-[#111827]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
            <span className="truncate text-sm font-extrabold text-[#111827]">
              Enquire · {libraryName || "Library"}
            </span>
            <Link href="/student/login" className="shrink-0 text-xs font-bold text-[#365CFF]">
              Login
            </Link>
          </header>
        ) : (
          <SculpturalHeader
            backHref={`/libraries/${params.slug}`}
            backLabel={`Back to ${libraryName || "Library"}`}
            rightSecondaryHref="/student/login"
            rightSecondaryLabel="Existing Student Login"
            rightPrimaryHref=""
            rightPrimaryLabel=""
          />
        )}

        <main className={`mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 lg:px-8 ${isNativeApp ? "py-4 space-y-5" : "py-8 sm:py-10 space-y-6"}`}>
          <AppToast message={error} tone="error" onDismiss={() => setError(null)} />

          {step === "VISITOR_FORM" && (
            <form
              onSubmit={handleVisitorSubmit}
              className="mx-auto max-w-2xl rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-8 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)] space-y-6"
            >
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F0F0EE] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                  <Sparkles className="h-3.5 w-3.5" /> Visitor Enquiry &amp; Onboarding
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171A23]">
                  Welcome. Let&apos;s Find Your Study Space.
                </h1>
                <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">
                  Enter your details for <strong>{libraryName || "this library"}</strong> to view
                  available shift plans, discounts, open seats, and choose whether to Join Now or
                  save an Enquiry.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#171A23]">Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ankit Sharma"
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#171A23]">Mobile Number *</label>
                  <input
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#171A23]">
                    Selected Library &amp; Branch
                  </label>
                  <div className="mt-1.5 rounded-xl border border-[#E5E5E2] bg-[#F0F0EE] px-3.5 py-2.5 text-sm font-bold text-[#171A23]">
                    {libraryName || "Library"}
                    {currentBranch ? ` — ${currentBranch.name}` : ""}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#171A23]">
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
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23]"
                  >
                    {shifts.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.label} (₹{Math.round(s.feePaise / 100)}/mo)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#171A23]">
                    Automatic Visit Date
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm font-semibold text-[#646A75]">
                    <Calendar className="h-4 w-4 text-[#8A9099]" />
                    <span>{visitDate || "Today"}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#171A23]">
                    Automatic Visit Time
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm font-semibold text-[#646A75]">
                    <Clock className="h-4 w-4 text-[#8A9099]" />
                    <span>{visitTime || "Current IST"}</span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#365CFF] py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] transition"
              >
                View Plans, Offers &amp; Options
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {step === "PLANS_CHOICE" && currentBranch && (
            <div className="space-y-6">
              <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.14)] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                    Visitor Summary
                  </div>
                  <h1 className="mt-1 text-2xl font-extrabold text-[#171A23]">
                    {fullName} • {mobile}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-[#646A75]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#365CFF]" /> {currentBranch.name}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#365CFF]" />{" "}
                      {formatOpeningHoursLabel(currentBranch.openingHours)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#171A23]">
                      <Armchair className="h-3.5 w-3.5 text-[#365CFF]" />{" "}
                      {currentBranch.availableSeats} / {currentBranch.totalSeats} seats open
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep("VISITOR_FORM")}
                  className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-2 text-xs font-bold text-[#171A23] hover:bg-[#E8E8E6] transition"
                >
                  Edit Details
                </button>
              </div>

              {duplicateStudent && mobileCheckMsg && (
                <div className="rounded-2xl border border-[#F18B82] bg-[#FFFFFF] p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                  <div className="text-sm font-semibold text-[#171A23]">{mobileCheckMsg}</div>
                  <Link
                    href="/student/login"
                    className="rounded-full bg-[#171A23] px-4 py-2 text-xs font-bold text-white hover:bg-[#365CFF] transition"
                  >
                    Sign In to Student Portal →
                  </Link>
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-12 items-start">
                <div className="lg:col-span-8 space-y-5">
                  <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 space-y-5 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.14)]">
                    <h2 className="text-base font-extrabold text-[#171A23]">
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
                                ? "border-[#365CFF] bg-[#365CFF]/[0.05] ring-1 ring-[#365CFF]"
                                : "border-[#E5E5E2] bg-[#FFFFFF] hover:border-[#8A9099]"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-extrabold text-[#171A23]">
                                {sh.label}
                              </span>
                              <span className="text-lg font-extrabold text-[#365CFF]">
                                ₹{Math.round(sh.feePaise / 100)}/mo
                              </span>
                            </div>
                            <ul className="mt-2 space-y-1 text-[11px] text-[#646A75]">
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
                                ? "border-[#365CFF] bg-[#365CFF]/[0.05] ring-1 ring-[#365CFF]"
                                : "border-[#E5E5E2] bg-[#FFFFFF] hover:border-[#8A9099]"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-extrabold text-[#171A23]">{p.name}</span>
                              <span className="text-lg font-extrabold text-[#365CFF]">
                                ₹{Math.round(p.feePaise / 100)}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-[#646A75]">
                              Duration: {p.durationDays ?? 30} days •{" "}
                              {currentBranch.availableSeats} open seats
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {activeOffers.length > 0 && (
                      <div className="rounded-2xl border border-[#C9EA45]/60 bg-[#C9EA45]/20 p-4 space-y-2.5">
                        <div className="text-xs font-extrabold text-[#171A23] flex items-center gap-1.5">
                          <Tag className="h-3.5 w-3.5 text-[#365CFF]" /> Offers &amp; Discounts
                          Available
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {activeOffers.map((off) => (
                            <button
                              key={off.id}
                              type="button"
                              onClick={() => setPromoCode(off.promoCode || "")}
                              className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#171A23] hover:bg-[#F7F7F5] transition"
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

                <aside className="lg:col-span-4 rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)] space-y-4">
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                    Fee Summary
                  </div>
                  <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] divide-y divide-[#E5E5E2] text-xs">
                    <div className="flex justify-between p-3.5">
                      <span className="text-[#646A75]">Selected Plan</span>
                      <span className="font-bold text-[#171A23]">
                        {chosenPlanObj ? chosenPlanObj.name : chosenShiftObj?.label}
                      </span>
                    </div>
                    <div className="flex justify-between p-3.5">
                      <span className="text-[#646A75]">Monthly Price</span>
                      <span className="font-bold text-[#171A23]">
                        ₹{Math.round(baseFeePaise / 100)}
                      </span>
                    </div>
                    {discountPaise > 0 && (
                      <div className="flex justify-between p-3.5 text-[#171A23] bg-[#C9EA45]/25">
                        <span className="font-semibold">
                          Discount {matchedOffer?.promoCode ? `(${matchedOffer.promoCode})` : ""}
                        </span>
                        <span className="font-extrabold">-₹{Math.round(discountPaise / 100)}</span>
                      </div>
                    )}
                    <div className="flex justify-between p-3.5 text-sm bg-[#FFFFFF]">
                      <span className="font-extrabold text-[#171A23]">Final Payable Amount</span>
                      <span className="font-extrabold text-[#365CFF]">
                        ₹{Math.round(finalPayablePaise / 100)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleJoinNow}
                      className="w-full rounded-full bg-[#365CFF] py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] disabled:opacity-50 transition"
                    >
                      1. JOIN NOW
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleOnlyEnquiry}
                      className="w-full rounded-full border border-[#171A23] bg-[#FFFFFF] py-3 text-sm font-bold text-[#171A23] hover:bg-[#F0F0EE] disabled:opacity-50 transition"
                    >
                      2. ONLY ENQUIRY
                    </button>
                  </div>

                  <p className="text-[11px] text-[#646A75] flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-[#365CFF] shrink-0" />
                    Membership &amp; seat activate only after verified online payment or physical
                    cash confirmation.
                  </p>
                </aside>
              </div>
            </div>
          )}

          {step === "ENQUIRY_SAVED" && savedEnquiry && (
            <div className="mx-auto max-w-lg rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-8 text-center shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)] space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#C9EA45]/40 text-[#171A23]">
                <CheckCircle2 className="h-8 w-8 text-[#365CFF]" />
              </div>
              <span className="inline-block rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-xs font-bold text-[#365CFF]">
                ENQUIRY STATUS: {savedEnquiry.status}
              </span>
              <h1 className="text-2xl font-extrabold text-[#171A23]">
                Thank You, {savedEnquiry.fullName}!
              </h1>
              <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">
                Your enquiry for <strong>{savedEnquiry.branchName}</strong> (Visit:{" "}
                {savedEnquiry.visitDate} at {savedEnquiry.visitTime}) has been recorded and is now
                visible to the library manager.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleJoinNow}
                  className="rounded-full bg-[#365CFF] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#2a4de0] transition"
                >
                  Decided to Join? JOIN NOW
                </button>
                <Link
                  href="/libraries"
                  className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-5 py-2.5 text-xs font-bold text-[#171A23] hover:bg-[#E8E8E6] transition"
                >
                  Browse Libraries
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
