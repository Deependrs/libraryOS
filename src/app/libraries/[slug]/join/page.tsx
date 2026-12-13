"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Armchair,
  ShieldCheck,
  Upload,
  Lock,
  Tag,
  CheckCircle2,
  Sparkles,
  Clock,
} from "lucide-react";
import {
  formatShiftLabel,
  getEnabledShiftOptions,
  type ShiftCode,
  type ShiftPricingMap,
} from "@/lib/shifts";

interface PublicBranchInfo {
  id: string;
  name: string;
  city: string;
  availableSeats: number;
  totalSeats: number;
  shiftPricing?: ShiftPricingMap;
  categories: Array<{ id: string; name: string; isReservedType: boolean; defaultMonthlyFeePaise: number | null }>;
  membershipPlans: Array<{ id: string; name: string; feePaise: number; durationDays: number | null }>;
  virtualSeatMap?: Array<{
    id: string;
    seatNumber: string;
    floorZone: string;
    gridRow: number;
    gridCol: number;
    status: string;
    categoryName: string;
    isReservedType: boolean;
  }>;
}

function StudentJoinFormInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const preBranchId = searchParams.get("branchId") || "";
  const preShiftRaw = (searchParams.get("shift") || "FULL_TIME").toUpperCase();
  const preShift: ShiftCode = (
    ["FULL_TIME", "HALF_TIME", "MORNING", "EVENING", "NIGHT"].includes(preShiftRaw)
      ? preShiftRaw
      : "FULL_TIME"
  ) as ShiftCode;
  const prePromo = searchParams.get("promo") || "";
  const prePlanId = searchParams.get("planId") || "";
  const preName = searchParams.get("name") || "";
  const preMobile = searchParams.get("mobile") || "";
  const preEnquiryId = searchParams.get("enquiryId") || "";
  const staffMode = searchParams.get("staffMode") === "1";
  const rawReturnTo = searchParams.get("returnTo") || "";
  const safeReturnTo =
    rawReturnTo.startsWith("/") && !rawReturnTo.startsWith("//") ? rawReturnTo : "";

  const [libraryName, setLibraryName] = useState("");
  const [termsText, setTermsText] = useState("");
  const [branches, setBranches] = useState<PublicBranchInfo[]>([]);
  const [branchId, setBranchId] = useState(preBranchId);
  const [selectedSeatId, setSelectedSeatId] = useState("");
  const [selectedShift, setSelectedShift] = useState<ShiftCode>(preShift);
  const [membershipPlanId, setMembershipPlanId] = useState(prePlanId);
  const [promoCode, setPromoCode] = useState(prePromo);
  const [fullName, setFullName] = useState(preName);
  const [mobile, setMobile] = useState(preMobile);
  const [paymentChoice, setPaymentChoice] = useState<
    "ONLINE_GATEWAY" | "CASH_BRANCH_MANAGER" | "CASH_DROP_BOX"
  >("CASH_BRANCH_MANAGER");
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`/api/public/libraries/${params.slug}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) {
          setError(j.error?.message || "Library not found");
          return;
        }
        setLibraryName(j.data.library.name);
        setTermsText(j.data.library.termsAndConditions);
        setBranches(j.data.branches);
        if (j.data.branches.length > 0 && !preBranchId) {
          setBranchId(j.data.branches[0].id);
        }
      });
  }, [params.slug, preBranchId]);

  const currentBranch = branches.find((b) => b.id === branchId);
  const selectedSeatObj =
    currentBranch?.virtualSeatMap?.find((s) => s.id === selectedSeatId && s.status === "AVAILABLE") ??
    null;
  const selectedPlanObj = currentBranch?.membershipPlans.find((p) => p.id === membershipPlanId);
  const enabledShifts = getEnabledShiftOptions(currentBranch?.shiftPricing);
  const selectedShiftObj =
    enabledShifts.find((s) => s.code === selectedShift) ?? enabledShifts[0] ?? null;
  const seatPreference: "RESERVED" | "NON_RESERVED" =
    selectedShift === "FULL_TIME"
      ? "RESERVED"
      : selectedShift === "HALF_TIME"
        ? "NON_RESERVED"
        : searchParams.get("seatType") === "RESERVED"
          ? "RESERVED"
          : "NON_RESERVED";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!photoFile) {
      setError("Please upload student Photograph.");
      return;
    }
    if (!acceptedTerms) {
      setError("You must accept the Library Terms & Conditions.");
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("branchId", branchId);
      fd.append("fullName", fullName);
      fd.append("mobile", mobile);
      fd.append("email", email);
      fd.append("password", password);
      fd.append("selectedShift", selectedShift);
      fd.append("seatPreference", seatPreference);
      if (selectedSeatObj) fd.append("seatId", selectedSeatObj.id);
      if (membershipPlanId) fd.append("membershipPlanId", membershipPlanId);
      if (promoCode.trim()) fd.append("promoCode", promoCode.trim().toUpperCase());
      if (preEnquiryId) fd.append("enquiryId", preEnquiryId);
      if (staffMode) fd.append("staffMode", "true");
      fd.append("acceptedTerms", String(acceptedTerms));
      fd.append("whatsappOptIn", String(whatsappOptIn));
      fd.append("paymentChoice", paymentChoice);
      fd.append("photoFile", photoFile);
      if (aadhaarFile) fd.append("aadhaarFile", aadhaarFile);

      const res = await fetch(`/api/public/libraries/${params.slug}/register-student`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Registration failed");
      if (safeReturnTo) {
        const sep = safeReturnTo.includes("?") ? "&" : "?";
        router.push(`${safeReturnTo}${sep}studentAdded=1`);
        return;
      }
      const nextUrl = json.data?.pendingSeatId
        ? `/student?pendingSeatId=${encodeURIComponent(json.data.pendingSeatId)}`
        : "/student";
      router.push(nextUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50/60 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3.5">
          <Link
            href={safeReturnTo || `/libraries/${params.slug}`}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />{" "}
            {safeReturnTo ? "Back to Students" : `Back to ${libraryName || "Library"}`}
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
            <Lock className="h-3.5 w-3.5" /> Encrypted &amp; Private Registration
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
        <div className="mb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-bold text-[#E31C5F]">
            <Sparkles className="h-3.5 w-3.5" /> Confirm Your Seat &amp; Student Account
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Join {libraryName || "Library"}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            Your account and KYC documents remain completely private from other students.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Left 8 Columns: 3 Clean Checkout Steps */}
          <div className="lg:col-span-8 space-y-6">
            {/* Step 1: Student Details */}
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4 airbnb-card-shadow">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                  1
                </span>
                <h2 className="text-base font-extrabold text-slate-900">Your Private Student Details</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Priya Verma"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Mobile Number (+91) *</label>
                  <input
                    required
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value);
                      setDuplicateWarning(null);
                    }}
                    onBlur={async () => {
                      if (mobile.replace(/\D/g, "").length < 10) return;
                      try {
                        const r = await fetch(`/api/public/libraries/${params.slug}/check-mobile`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ mobile }),
                        });
                        const j = await r.json();
                        if (j.success && j.data.exists) setDuplicateWarning(j.data.message);
                      } catch {
                        // ignore transient blur error
                      }
                    }}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 outline-none"
                  />
                  {duplicateWarning && (
                    <div className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                      {duplicateWarning}{" "}
                      <Link href="/student/login" className="underline font-bold">
                        Sign In →
                      </Link>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Email (Optional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@email.com"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Portal Password (min 8) *</label>
                  <input
                    required
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-slate-900 outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Step 2: Branch, Seat & Offer */}
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4 airbnb-card-shadow">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                  2
                </span>
                <h2 className="text-base font-extrabold text-slate-900">
                  Choose Branch &amp; Membership Plan
                </h2>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Selected Library &amp; Branch
                  </div>
                  <div className="text-sm font-extrabold text-[#142B49]">
                    {libraryName || "Library"}
                    {currentBranch ? ` — ${currentBranch.name}` : ""}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold text-emerald-800">
                  <Lock className="h-3 w-3" /> Locked Selection
                </span>
              </div>

              {enabledShifts.length > 0 && (
                <div className="space-y-2.5">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-[#FF385C]" />
                    Select Study Shift (Admin Set Fees) *
                  </label>
                  <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 md:grid-cols-5">
                    {enabledShifts.map((sh) => {
                      const active = selectedShift === sh.code;
                      return (
                        <button
                          key={sh.code}
                          type="button"
                          onClick={() => setSelectedShift(sh.code)}
                          className={`rounded-2xl border p-3 text-left transition ${
                            active
                              ? "border-[#FF385C] bg-rose-50/70 ring-1 ring-[#FF385C]"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className="text-xs font-extrabold text-slate-900">{sh.label}</div>
                          <div className="mt-1 text-sm font-extrabold text-[#FF385C]">
                            ₹{Math.round(sh.feePaise / 100)}
                            <span className="text-[10px] font-medium text-slate-500">/mo</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-600">Seat Allocation Type (Auto):</span>
                    <span
                      className={`rounded-full px-3 py-0.5 font-bold ${
                        seatPreference === "RESERVED"
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          : "bg-amber-100 text-amber-900 border border-amber-200"
                      }`}
                    >
                      {seatPreference === "RESERVED"
                        ? "Reserved Seat (Full Time)"
                        : "Non-Reserved Seat (Half Time / Open Seating)"}
                    </span>
                  </div>
                </div>
              )}

              {currentBranch && (currentBranch.virtualSeatMap?.length ?? 0) > 0 && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <Armchair className="h-4 w-4 text-[#FF385C]" />
                      Choose Your Seat (Seat Map)
                    </div>
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-3 py-0.5 text-[11px] font-bold text-emerald-800">
                      {currentBranch.availableSeats} Empty / {currentBranch.totalSeats} Total Seats
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded bg-emerald-500" /> Empty (Click to select)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded bg-slate-300" /> Occupied
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded bg-[#FF385C]" /> Selected
                    </span>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2 max-h-64 overflow-y-auto pr-1">
                    {currentBranch.virtualSeatMap?.map((seat) => {
                      const isAvailable = seat.status === "AVAILABLE";
                      const isSelected = selectedSeatObj?.id === seat.id;
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() =>
                            setSelectedSeatId((prev) => (prev === seat.id ? "" : seat.id))
                          }
                          className={`rounded-xl border px-2 py-2 text-center text-xs font-extrabold transition ${
                            isSelected
                              ? "border-[#FF385C] bg-[#FF385C] text-white shadow-sm"
                              : isAvailable
                                ? "border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50"
                                : "border-slate-200 bg-slate-200/80 text-slate-400 cursor-not-allowed"
                          }`}
                        >
                          {seat.seatNumber}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {currentBranch && currentBranch.membershipPlans.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Membership Plan (Optional)
                    </label>
                    <select
                      value={membershipPlanId}
                      onChange={(e) => setMembershipPlanId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    >
                      <option value="">Default 30-day plan for selected seat type</option>
                      {currentBranch.membershipPlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — ₹{(p.feePaise / 100).toFixed(0)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Promo / Offer Code (Optional)
                  </label>
                  <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2">
                    <Tag className="h-4 w-4 text-amber-600 shrink-0" />
                    <input
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="e.g. STUDY20"
                      className="w-full text-sm uppercase font-mono outline-none"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Step 3: KYC & Terms */}
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4 airbnb-card-shadow">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                  3
                </span>
                <h2 className="text-base font-extrabold text-slate-900">KYC Verification &amp; Terms</h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Student Photo (JPG/PNG, max 5MB) *
                  </label>
                  <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <Upload className="h-4 w-4 text-[#FF385C] shrink-0" />
                    <span className="truncate">{photoFile ? photoFile.name : "Choose student photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Aadhaar Card Image or PDF (Optional, max 5MB)
                  </label>
                  <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <Upload className="h-4 w-4 text-slate-500 shrink-0" />
                    <span className="truncate">
                      {aadhaarFile
                        ? aadhaarFile.name
                        : "Upload Aadhaar card (optional)"}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => setAadhaarFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950">
                <div className="font-extrabold">Library Terms &amp; Conditions</div>
                <pre className="mt-2 whitespace-pre-wrap font-sans leading-relaxed">{termsText}</pre>
                <label className="mt-3 flex items-start gap-2.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 accent-[#FF385C]"
                  />
                  <span>
                    I read and accept all Terms &amp; Conditions (including non-refundable fee policy &amp;
                    no automatic validity extension).
                  </span>
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.checked)}
                  className="accent-emerald-600"
                />
                <span>Receive same-day renewal &amp; expiry reminders on WhatsApp</span>
              </label>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
                <div className="text-xs font-extrabold text-slate-900">
                  Payment Method Selection (Activate Membership &amp; Seat After Payment / Cash Verification)
                </div>
                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setPaymentChoice("CASH_BRANCH_MANAGER")}
                    className={`rounded-xl border p-3 text-left transition ${
                      paymentChoice === "CASH_BRANCH_MANAGER"
                        ? "border-[#FF385C] bg-white ring-1 ring-[#FF385C]"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="font-bold text-slate-900">Cash (Branch Manager)</div>
                    <div className="text-[11px] text-slate-500">Generates CASH Payment ID</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentChoice("CASH_DROP_BOX")}
                    className={`rounded-xl border p-3 text-left transition ${
                      paymentChoice === "CASH_DROP_BOX"
                        ? "border-[#FF385C] bg-white ring-1 ring-[#FF385C]"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="font-bold text-slate-900">Cash (Drop Box)</div>
                    <div className="text-[11px] text-slate-500">Sealed envelope + Payment ID</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentChoice("ONLINE_GATEWAY")}
                    className={`rounded-xl border p-3 text-left transition ${
                      paymentChoice === "ONLINE_GATEWAY"
                        ? "border-[#FF385C] bg-white ring-1 ring-[#FF385C]"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="font-bold text-slate-900">Pay Online (UPI / Card)</div>
                    <div className="text-[11px] text-slate-500">Proceed via Razorpay / Cashfree</div>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-2xl bg-gradient-to-r from-[#FF385C] to-[#E61E4D] py-3.5 text-sm font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-50 transition"
              >
                {loading
                  ? "Creating Private Account & Preparing Payment..."
                  : paymentChoice === "ONLINE_GATEWAY"
                    ? "Register & Proceed to Pay Online"
                    : "Register & Generate Cash Payment ID"}
              </button>
            </section>
          </div>

          {/* Right 4 Columns: Sticky Booking Summary */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 airbnb-shadow space-y-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Booking Summary
                </div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {libraryName || "Library"}
                </div>
                {currentBranch && (
                  <div className="text-xs font-medium text-slate-500">{currentBranch.name}</div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-200 text-xs">
                <div className="flex items-center justify-between p-3">
                  <span className="font-semibold text-slate-600">Study Shift</span>
                  <span className="font-bold text-slate-900">
                    {formatShiftLabel(selectedShift)}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3">
                  <span className="font-semibold text-slate-600">Seat Type</span>
                  <span className="font-bold text-slate-900">
                    {seatPreference === "RESERVED" ? "Reserved Seat" : "Non-Reserved Seat"}
                  </span>
                </div>
                {currentBranch && (
                  <div className="flex items-center justify-between p-3">
                    <span className="font-semibold text-slate-600">Chosen Seat</span>
                    <span className="font-bold text-[#FF385C]">
                      {selectedSeatObj
                        ? `${selectedSeatObj.seatNumber}`
                        : `${currentBranch.availableSeats} seats available`}
                    </span>
                  </div>
                )}
                {(selectedPlanObj || selectedShiftObj) && (
                  <div className="flex items-center justify-between p-3">
                    <span className="font-semibold text-slate-600">Monthly Fee</span>
                    <span className="font-extrabold text-slate-900">
                      ₹
                      {Math.round(
                        (selectedPlanObj ? selectedPlanObj.feePaise : (selectedShiftObj?.feePaise ?? 0)) / 100
                      )}
                      /mo
                    </span>
                  </div>
                )}
                {promoCode.trim() && (
                  <div className="flex items-center justify-between p-3 bg-amber-50/70">
                    <span className="font-bold text-amber-900">Promo Applied</span>
                    <span className="font-mono font-extrabold text-amber-950">
                      {promoCode.trim().toUpperCase()}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2 text-[11px] text-slate-500">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  100% isolated student portal &amp; documents.
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  Submit extension or renewal grace requests anytime from your portal.
                </div>
              </div>
            </div>
          </aside>
        </form>
      </main>
    </div>
  );
}

export default function StudentJoinPage() {
  return (
    <Suspense fallback={<div className="p-10 text-sm text-slate-500">Loading registration form...</div>}>
      <StudentJoinFormInner />
    </Suspense>
  );
}
