"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Armchair,
  ShieldCheck,
  Upload,
  Lock,
  Tag,
  CheckCircle2,
  Clock,
  ArrowLeft,
} from "lucide-react";
import {
  formatShiftLabel,
  getEnabledShiftOptions,
  type ShiftCode,
  type ShiftPricingMap,
} from "@/lib/shifts";
import { compressImageFileForUpload } from "@/lib/client-image";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { AppToast, DashboardSkeleton } from "@/components/ui/DesignSystem";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

interface PublicBranchInfo {
  id: string;
  name: string;
  city: string;
  availableSeats: number;
  totalSeats: number;
  shiftPricing?: ShiftPricingMap;
  categories: Array<{
    id: string;
    name: string;
    isReservedType: boolean;
    defaultMonthlyFeePaise: number | null;
  }>;
  membershipPlans: Array<{
    id: string;
    name: string;
    feePaise: number;
    durationDays: number | null;
  }>;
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
  const isNativeApp = useIsNativeApp();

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
    "ONLINE_GATEWAY" | "CASH_BRANCH_MANAGER"
  >("CASH_BRANCH_MANAGER");
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [duplicateEmailWarning, setDuplicateEmailWarning] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpProof, setOtpProof] = useState("");
  const [verifiedEmailAddress, setVerifiedEmailAddress] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpStatusMsg, setOtpStatusMsg] = useState<string | null>(null);
  const [otpErrorMsg, setOtpErrorMsg] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [password, setPassword] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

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
      })
      .catch(() => setError("Unable to load registration details right now."));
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

  async function handleSendEmailOtp() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setOtpErrorMsg("Please enter a valid Email Address first.");
      return;
    }
    setOtpErrorMsg(null);
    setOtpStatusMsg(null);
    setOtpLoading(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "MEMBER_REGISTRATION",
          target: normalizedEmail,
          organizationSlug: params.slug,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        const retry = Number(json.error?.details?.retryAfterSeconds || 0);
        if (retry > 0) setResendCooldown(retry);
        throw new Error(json.error?.message || "Failed to send Email OTP");
      }
      if (json.data.devOtp) setDevOtpHint(json.data.devOtp);
      setOtpSent(true);
      setResendCooldown(Number(json.data.cooldownSeconds || 45));
      setOtpStatusMsg(`6-digit OTP sent to ${normalizedEmail} (valid for 5 minutes).`);
    } catch (err) {
      setOtpErrorMsg(err instanceof Error ? err.message : "Failed to send Email OTP");
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleVerifyEmailOtp() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpErrorMsg("Please enter the 6-digit OTP sent to your email.");
      return;
    }
    setOtpErrorMsg(null);
    setOtpLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "MEMBER_REGISTRATION",
          target: normalizedEmail,
          code: otpCode.trim(),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "OTP verification failed");
      setOtpProof(json.data.verificationProof);
      setVerifiedEmailAddress(normalizedEmail);
      setOtpStatusMsg("Email verified successfully!");
    } catch (err) {
      setOtpErrorMsg(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Valid Email Address is required.");
      return;
    }
    if (!otpProof || verifiedEmailAddress !== normalizedEmail) {
      setError("Please verify your Email Address using the 6-digit Email OTP before registering.");
      return;
    }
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
      fd.append("email", normalizedEmail);
      fd.append("otpProof", otpProof);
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
    <div
      className={`relative min-h-dvh overflow-x-clip pb-[max(2rem,env(safe-area-inset-bottom))] ${
        isNativeApp ? "bg-[#F7F8FA] text-[#111827]" : "bg-[#F7F7F5] text-[#171A23]"
      }`}
    >
      {!isNativeApp && <SculpturalWhiteBackdrop mode="subtle" />}

      <div className="relative z-10 flex min-h-dvh flex-col">
        {isNativeApp ? (
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#E6E9F0] bg-white/95 backdrop-blur-xl px-4 pb-3 pt-[max(10px,env(safe-area-inset-top))]">
            <Link
              href={safeReturnTo || `/libraries/${params.slug}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E6E9F0] bg-[#F7F8FA] px-3 text-xs font-bold text-[#111827]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
            <span className="truncate text-sm font-extrabold text-[#111827]">
              Join {libraryName || "Library"}
            </span>
            <Link href="/student/login" className="shrink-0 text-xs font-bold text-[#365CFF]">
              Login
            </Link>
          </header>
        ) : (
          <SculpturalHeader
            backHref={safeReturnTo || `/libraries/${params.slug}`}
            backLabel={safeReturnTo ? "Back to Students" : `Back to ${libraryName || "Library"}`}
            rightSecondaryHref="/student/login"
            rightSecondaryLabel="Student Login"
            rightPrimaryHref=""
            rightPrimaryLabel=""
          />
        )}

        <main className={`mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 lg:px-8 ${isNativeApp ? "py-4" : "py-8"}`}>
          <div className="mb-6 rounded-[2rem] border border-[#E6E9F0] bg-[#FFFFFF]/95 p-5 sm:p-7 shadow-[0_14px_34px_-24px_rgba(17,24,39,0.12)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E9F0] bg-[#EEF2FF] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                <Lock className="h-3 w-3" /> Private Student Membership
              </div>
              <h1 className="mt-2.5 text-xl sm:text-3xl font-extrabold tracking-tight text-[#111827]">
                Join {libraryName || "Library"}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#6B7280] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#365CFF] shrink-0" />
                Your profile details and uploaded KYC documents stay completely private.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 self-start sm:self-center rounded-full border border-[#E6E9F0] bg-[#F7F8FA] px-3.5 py-2 text-xs font-semibold text-[#111827] shrink-0">
              <span className="h-2 w-2 rounded-full bg-[#C9EA45] ring-1 ring-[#111827]/15" />
              3-Step Verified Admission
            </span>
          </div>

          <div className="mb-5">
            <AppToast message={error} tone="error" onDismiss={() => setError(null)} />
          </div>

          <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12 items-start">
            {/* Left 8 Columns: 3 Crisp Registration Steps */}
            <div className="lg:col-span-8 min-w-0 space-y-6">
              {/* Step 1: Private Student Details */}
              <section className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-7 space-y-5 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.14)]">
                <div className="flex items-center gap-3 pb-3 border-b border-[#E5E5E2]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#365CFF] text-xs font-bold text-white">
                    1
                  </span>
                  <h2 className="text-base font-extrabold text-[#171A23]">
                    Private Student Details
                  </h2>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">Full Name *</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Priya Verma"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">
                      Mobile Number (+91) *
                    </label>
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
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none transition"
                    />
                    {duplicateWarning && (
                      <div className="mt-1.5 rounded-xl border border-[#F18B82]/50 bg-[#F7F7F5] px-3 py-1.5 text-[11px] font-semibold text-[#171A23]">
                        {duplicateWarning}{" "}
                        <Link href="/student/login" className="text-[#365CFF] underline font-bold">
                          Sign In →
                        </Link>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">
                      Email Address *
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        required
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setDuplicateEmailWarning(null);
                          setOtpProof("");
                          setVerifiedEmailAddress("");
                          setOtpSent(false);
                          setOtpCode("");
                          setOtpStatusMsg(null);
                          setOtpErrorMsg(null);
                          setDevOtpHint(null);
                        }}
                        onBlur={async () => {
                          const normalized = email.trim().toLowerCase();
                          if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return;
                          try {
                            const r = await fetch(`/api/public/libraries/${params.slug}/check-email`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ email: normalized }),
                            });
                            const j = await r.json();
                            if (j.success && j.data.exists) setDuplicateEmailWarning(j.data.message);
                          } catch {
                            // ignore transient blur error
                          }
                        }}
                        placeholder="student@email.com"
                        className="min-w-0 flex-1 rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none transition"
                      />
                      <button
                        type="button"
                        disabled={
                          otpLoading ||
                          resendCooldown > 0 ||
                          Boolean(otpProof && verifiedEmailAddress === email.trim().toLowerCase())
                        }
                        onClick={handleSendEmailOtp}
                        className="shrink-0 rounded-xl bg-[#171A23] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#365CFF] disabled:opacity-50 transition"
                      >
                        {otpProof && verifiedEmailAddress === email.trim().toLowerCase()
                          ? "Verified"
                          : resendCooldown > 0
                            ? `Resend (${resendCooldown}s)`
                            : otpSent
                              ? "Resend OTP"
                              : "Send OTP"}
                      </button>
                    </div>
                    {duplicateEmailWarning && (
                      <div className="mt-1.5 rounded-xl border border-[#F18B82]/50 bg-[#F7F7F5] px-3 py-1.5 text-[11px] font-semibold text-[#171A23]">
                        {duplicateEmailWarning}{" "}
                        <Link href="/student/login" className="text-[#365CFF] underline font-bold">
                          Sign In →
                        </Link>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">
                      Portal Password (min 8) *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none transition"
                    />
                  </div>
                </div>

                {(otpSent ||
                  otpErrorMsg ||
                  (otpProof && verifiedEmailAddress === email.trim().toLowerCase())) && (
                  <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#171A23]">
                        Email Verification (6-Digit OTP • Valid 5 Minutes)
                      </span>
                      {otpProof && verifiedEmailAddress === email.trim().toLowerCase() ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C9EA45]/40 px-2.5 py-0.5 font-bold text-[#171A23]">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#365CFF]" /> Email Verified
                        </span>
                      ) : null}
                    </div>

                    {otpStatusMsg && (
                      <div className="text-xs font-semibold text-[#365CFF]">{otpStatusMsg}</div>
                    )}
                    {otpErrorMsg && (
                      <div className="rounded-xl border border-[#F18B82] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#171A23]">
                        {otpErrorMsg}
                      </div>
                    )}
                    {devOtpHint &&
                      !(otpProof && verifiedEmailAddress === email.trim().toLowerCase()) && (
                        <div className="rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-2 text-xs text-[#171A23]">
                          Dev Mode OTP: <strong className="tracking-wider">{devOtpHint}</strong>
                          <button
                            type="button"
                            onClick={() => setOtpCode(devOtpHint)}
                            className="ml-2 rounded-full bg-[#F0F0EE] px-2.5 py-0.5 font-bold text-[#365CFF] hover:bg-[#E8E8E6]"
                          >
                            Auto-fill
                          </button>
                        </div>
                      )}

                    {!(otpProof && verifiedEmailAddress === email.trim().toLowerCase()) && otpSent && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={otpCode}
                          onChange={(e) =>
                            setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                          }
                          maxLength={6}
                          placeholder="Enter 6-digit OTP"
                          className="w-44 rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3.5 py-2 text-center text-sm font-extrabold tracking-[0.3em] text-[#171A23] focus:border-[#365CFF] outline-none"
                        />
                        <button
                          type="button"
                          disabled={otpLoading}
                          onClick={handleVerifyEmailOtp}
                          className="rounded-full bg-[#365CFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#2a4de0] disabled:opacity-50 transition"
                        >
                          {otpLoading ? "Verifying..." : "Verify Email OTP"}
                        </button>
                        <button
                          type="button"
                          disabled={otpLoading || resendCooldown > 0}
                          onClick={handleSendEmailOtp}
                          className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#646A75] hover:bg-[#E8E8E6] disabled:opacity-50 transition"
                        >
                          {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Step 2: Branch, Shift & Seat Plan */}
              <section className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-7 space-y-5 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.14)]">
                <div className="flex items-center gap-3 pb-3 border-b border-[#E5E5E2]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#365CFF] text-xs font-bold text-white">
                    2
                  </span>
                  <h2 className="text-base font-extrabold text-[#171A23]">
                    Branch &amp; Membership Plan
                  </h2>
                </div>

                <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                      Selected Library &amp; Branch
                    </div>
                    <div className="text-sm font-extrabold text-[#171A23]">
                      {libraryName || "Library"}
                      {currentBranch ? ` — ${currentBranch.name}` : ""}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-1 text-[11px] font-bold text-[#365CFF]">
                    <Lock className="h-3 w-3" /> Locked Selection
                  </span>
                </div>

                {enabledShifts.length > 0 && (
                  <div className="space-y-2.5">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-[#171A23]">
                      <Clock className="h-3.5 w-3.5 text-[#365CFF]" />
                      Select Study Shift *
                    </label>
                    <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-3 md:grid-cols-5">
                      {enabledShifts.map((sh) => {
                        const active = selectedShift === sh.code;
                        return (
                          <button
                            key={sh.code}
                            type="button"
                            onClick={() => setSelectedShift(sh.code)}
                            className={`rounded-2xl border p-3 text-left transition ${
                              active
                                ? "border-[#365CFF] bg-[#365CFF]/[0.06] ring-1 ring-[#365CFF]"
                                : "border-[#E5E5E2] bg-[#FFFFFF] hover:border-[#8A9099]"
                            }`}
                          >
                            <div className="text-xs font-bold text-[#171A23]">{sh.label}</div>
                            <div className="mt-1 text-sm font-extrabold text-[#365CFF]">
                              ₹{Math.round(sh.feePaise / 100)}
                              <span className="text-[10px] font-medium text-[#8A9099]">/mo</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#646A75]">Seat Allocation Type:</span>
                      <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-0.5 font-bold text-[#171A23]">
                        {seatPreference === "RESERVED"
                          ? "Reserved Seat (Full Time)"
                          : "Non-Reserved Seat (Shift / Open Seating)"}
                      </span>
                    </div>
                  </div>
                )}

                {currentBranch && (currentBranch.virtualSeatMap?.length ?? 0) > 0 && (
                  <div className="space-y-3 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#171A23]">
                        <Armchair className="h-4 w-4 text-[#365CFF]" />
                        Choose Your Seat
                      </div>
                      <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-0.5 text-[11px] font-bold text-[#365CFF]">
                        {currentBranch.availableSeats} Open / {currentBranch.totalSeats} Total
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-[#646A75]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#C9EA45] ring-1 ring-[#171A23]/15" />{" "}
                        Available
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#E8E8E6]" /> Occupied
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#365CFF]" /> Selected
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
                            className={`rounded-xl border px-2 py-2 text-center text-xs font-bold transition ${
                              isSelected
                                ? "border-[#365CFF] bg-[#365CFF] text-white shadow-xs"
                                : isAvailable
                                  ? "border-[#E5E5E2] bg-[#FFFFFF] text-[#171A23] hover:border-[#365CFF]"
                                  : "border-[#E5E5E2] bg-[#E8E8E6] text-[#8A9099] cursor-not-allowed"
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
                      <label className="block text-xs font-bold text-[#171A23]">
                        Membership Plan (Optional)
                      </label>
                      <select
                        value={membershipPlanId}
                        onChange={(e) => setMembershipPlanId(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23]"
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
                    <label className="block text-xs font-bold text-[#171A23]">
                      Promo / Offer Code (Optional)
                    </label>
                    <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5">
                      <Tag className="h-4 w-4 text-[#7551E8] shrink-0" />
                      <input
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                        placeholder="e.g. STUDY20"
                        className="w-full text-sm uppercase font-mono text-[#171A23] bg-transparent outline-none"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Step 3: KYC & Terms */}
              <section className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-7 space-y-5 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.14)]">
                <div className="flex items-center gap-3 pb-3 border-b border-[#E5E5E2]">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#365CFF] text-xs font-bold text-white">
                    3
                  </span>
                  <h2 className="text-base font-extrabold text-[#171A23]">
                    KYC Verification &amp; Payment
                  </h2>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">
                      Student Photo (JPG/PNG, max 5MB) *
                    </label>
                    <label className="mt-1.5 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#C8C9CE] bg-[#F7F7F5] px-3.5 py-2.5 text-xs font-semibold text-[#171A23] hover:bg-[#F0F0EE] transition">
                      <Upload className="h-4 w-4 text-[#365CFF] shrink-0" />
                      <span className="truncate">
                        {photoFile ? photoFile.name : "Choose student photo"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={async (e) => {
                          const raw = e.target.files?.[0] ?? null;
                          setPhotoFile(raw ? await compressImageFileForUpload(raw) : null);
                        }}
                      />
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">
                      Aadhaar Card Image or PDF (Optional, max 5MB)
                    </label>
                    <label className="mt-1.5 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#C8C9CE] bg-[#F7F7F5] px-3.5 py-2.5 text-xs font-semibold text-[#646A75] hover:bg-[#F0F0EE] transition">
                      <Upload className="h-4 w-4 text-[#646A75] shrink-0" />
                      <span className="truncate">
                        {aadhaarFile ? aadhaarFile.name : "Upload Aadhaar card (optional)"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="sr-only"
                        onChange={async (e) => {
                          const raw = e.target.files?.[0] ?? null;
                          setAadhaarFile(raw ? await compressImageFileForUpload(raw) : null);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 text-xs text-[#171A23]">
                  <div className="font-extrabold">Library Terms &amp; Conditions</div>
                  <pre className="mt-2 whitespace-pre-wrap font-sans leading-relaxed text-[#646A75]">
                    {termsText}
                  </pre>
                  <label className="mt-3 flex items-start gap-2.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 accent-[#365CFF]"
                    />
                    <span>
                      I read and accept all Terms &amp; Conditions (including non-refundable fee
                      policy &amp; manual monthly renewal only — no AutoPay / no automatic
                      validity extension).
                    </span>
                  </label>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#646A75] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="accent-[#365CFF]"
                  />
                  <span>Receive renewal &amp; expiry reminders on WhatsApp</span>
                </label>

                <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-3">
                  <div className="text-xs font-extrabold text-[#171A23]">
                    Payment Method Selection (Activate Seat After Payment / Cash Verification)
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setPaymentChoice("CASH_BRANCH_MANAGER")}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        paymentChoice === "CASH_BRANCH_MANAGER"
                          ? "border-[#365CFF] bg-[#FFFFFF] ring-1 ring-[#365CFF]"
                          : "border-[#E5E5E2] bg-[#FFFFFF]"
                      }`}
                    >
                      <div className="font-bold text-[#171A23]">Cash (Branch Desk)</div>
                      <div className="text-[11px] text-[#646A75]">Generates CASH Payment ID</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentChoice("ONLINE_GATEWAY")}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        paymentChoice === "ONLINE_GATEWAY"
                          ? "border-[#365CFF] bg-[#FFFFFF] ring-1 ring-[#365CFF]"
                          : "border-[#E5E5E2] bg-[#FFFFFF]"
                      }`}
                    >
                      <div className="font-bold text-[#171A23]">Pay Online (UPI / Card)</div>
                      <div className="text-[11px] text-[#646A75]">
                        Proceed via Razorpay / Cashfree
                      </div>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-full bg-[#365CFF] py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] disabled:opacity-50 transition"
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
              <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)] space-y-4">
                <div>
                  <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                    Booking Summary
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-[#171A23]">
                    {libraryName || "Library"}
                  </div>
                  {currentBranch && (
                    <div className="text-xs font-medium text-[#646A75]">{currentBranch.name}</div>
                  )}
                </div>

                <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] divide-y divide-[#E5E5E2] text-xs">
                  <div className="flex items-center justify-between p-3.5">
                    <span className="font-medium text-[#646A75]">Study Shift</span>
                    <span className="font-bold text-[#171A23]">
                      {formatShiftLabel(selectedShift)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3.5">
                    <span className="font-medium text-[#646A75]">Seat Type</span>
                    <span className="font-bold text-[#171A23]">
                      {seatPreference === "RESERVED" ? "Reserved Seat" : "Non-Reserved Seat"}
                    </span>
                  </div>
                  {currentBranch && (
                    <div className="flex items-center justify-between p-3.5">
                      <span className="font-medium text-[#646A75]">Chosen Seat</span>
                      <span className="font-bold text-[#365CFF]">
                        {selectedSeatObj
                          ? `${selectedSeatObj.seatNumber}`
                          : `${currentBranch.availableSeats} seats available`}
                      </span>
                    </div>
                  )}
                  {(selectedPlanObj || selectedShiftObj) && (
                    <div className="flex items-center justify-between p-3.5">
                      <span className="font-medium text-[#646A75]">Monthly Fee</span>
                      <span className="font-extrabold text-[#171A23]">
                        ₹
                        {Math.round(
                          (selectedPlanObj
                            ? selectedPlanObj.feePaise
                            : (selectedShiftObj?.feePaise ?? 0)) / 100
                        )}
                        /mo
                      </span>
                    </div>
                  )}
                  {promoCode.trim() && (
                    <div className="flex items-center justify-between p-3.5 bg-[#C9EA45]/25">
                      <span className="font-bold text-[#171A23]">Promo Applied</span>
                      <span className="font-mono font-extrabold text-[#171A23]">
                        {promoCode.trim().toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 text-[11px] text-[#646A75]">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
                    100% isolated student portal &amp; documents.
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
                    Submit extension or renewal grace requests anytime from your portal.
                  </div>
                </div>
              </div>
            </aside>
          </form>
        </main>
      </div>
    </div>
  );
}

export default function StudentJoinPage() {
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
      <StudentJoinFormInner />
    </Suspense>
  );
}
