"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  Camera,
  IndianRupee,
  Sparkles,
} from "lucide-react";
import {
  DEFAULT_SHIFT_PRICING,
  SHIFT_ORDER,
  type ShiftPricingMap,
} from "@/lib/shifts";
import { compressImageFileForUpload } from "@/lib/client-image";
import { type FacilityCode } from "@/lib/facilities";
import { FacilitySelector } from "@/components/facilities/FacilityUI";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

interface DraftPhoto {
  category: "EXTERIOR" | "READING_HALL" | "STUDY_ROOM" | "LUNCH_SPACE" | "OTHER";
  caption: string;
  file: File | null;
}

export default function RegisterPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const isNativeApp = useIsNativeApp();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const [ownerName, setOwnerName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpProof, setOtpProof] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  const [libraryName, setLibraryName] = useState("");
  const [category, setCategory] = useState("PRIVATE_LIBRARY");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [gstin, setGstin] = useState("");
  const [expectedSeats, setExpectedSeats] = useState(78);
  const [is24x7, setIs24x7] = useState(false);
  const [openingTime, setOpeningTime] = useState("06:00");
  const [closingTime, setClosingTime] = useState("23:00");
  const [facilities, setFacilities] = useState<FacilityCode[]>(["AC", "CAMERA", "WIFI", "RO_WATER"]);
  const [reservedMonthlyRupees, setReservedMonthlyRupees] = useState("1000");
  const [nonReservedMonthlyRupees, setNonReservedMonthlyRupees] = useState("700");
  const [shiftPricing, setShiftPricing] = useState<ShiftPricingMap>(DEFAULT_SHIFT_PRICING);
  const [draftPhotos, setDraftPhotos] = useState<DraftPhoto[]>([
    { category: "EXTERIOR", caption: "Outside Building & Entrance", file: null },
    { category: "READING_HALL", caption: "Main Reading Hall", file: null },
    { category: "STUDY_ROOM", caption: "Quiet Study Room", file: null },
    { category: "LUNCH_SPACE", caption: "Lunch & Break Area", file: null },
  ]);

  async function requestOrgEmailOtp() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "ORG_REGISTRATION",
          target: email.trim().toLowerCase(),
        }),
      });
      const json = await res.json();
      if (!json.success) {
        const retry = Number(json.error?.details?.retryAfterSeconds || 0);
        if (retry > 0) setResendCooldown(retry);
        throw new Error(json.error?.message || "Failed to send OTP");
      }
      if (json.data.devOtp) setDevOtpHint(json.data.devOtp);
      setResendCooldown(Number(json.data.cooldownSeconds || 45));
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    await requestOrgEmailOtp();
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "ORG_REGISTRATION",
          target: email.trim().toLowerCase(),
          code: otpCode.trim(),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Invalid OTP");
      setOtpProof(json.data.verificationProof);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          libraryName,
          ownerName,
          mobile,
          email,
          password,
          otpProof,
          addressLine,
          city,
          state: stateName,
          pinCode,
          gstin,
          category,
          expectedSeats: Number(expectedSeats),
          expectedBranches: 1,
          defaultLanguage: "en",
          is24x7,
          openingTime,
          closingTime,
          facilities,
          reservedMonthlyRupees: Number(reservedMonthlyRupees || "1000"),
          nonReservedMonthlyRupees: Number(nonReservedMonthlyRupees || "700"),
          shiftPricing,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Registration failed");

      const defaultBranchId = json.data?.defaultBranch?.id;
      if (defaultBranchId) {
        for (const p of draftPhotos) {
          if (p.file && p.caption.trim().length >= 2) {
            const fd = new FormData();
            fd.append("category", p.category);
            fd.append("caption", p.caption.trim());
            fd.append("file", p.file);
            await fetch(`/api/branches/${defaultBranchId}/photos`, {
              method: "POST",
              body: fd,
            }).catch(() => undefined);
          }
        }
      }

      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={`relative min-h-dvh overflow-x-clip ${
        isNativeApp
          ? "bg-[#F5F7FB] text-[#111827] pb-[calc(88px+env(safe-area-inset-bottom))]"
          : "bg-[#F7F7F5] text-[#171A23] pb-12"
      }`}
    >
      {!isNativeApp && <SculpturalWhiteBackdrop mode="subtle" />}

      <div className="relative z-10 flex min-h-dvh flex-col">
        {isNativeApp ? (
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#EAEDF4] bg-white/95 backdrop-blur-xl px-4 pb-3 pt-[max(10px,env(safe-area-inset-top))]">
            <Link
              href="/m/account"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-xs font-bold text-[#111827]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
            <span className="text-sm font-extrabold text-[#111827]">Register Library</span>
            <Link href="/login" className="text-xs font-bold text-[#365CFF]">
              Sign In
            </Link>
          </header>
        ) : (
          <SculpturalHeader
            subtitle="Owner Setup"
            rightSecondaryHref="/libraries"
            rightSecondaryLabel="Find Libraries"
            rightPrimaryHref="/login"
            rightPrimaryLabel="Owner Sign In"
          />
        )}

        <main className={`mx-auto w-full max-w-2xl flex-1 px-4 sm:px-6 ${isNativeApp ? "py-4" : "py-8 sm:py-10"}`}>
          <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-9 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F0F0EE] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                <Sparkles className="h-3.5 w-3.5 text-[#7551E8]" /> 7-Day Free Trial
              </span>
              <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-xs font-bold text-[#646A75]">
                Step {step} / 3
              </span>
            </div>

            <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#202B50]">
              Bring Your Library Online with ChapterAtoZ.
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#646A75]">
              {t("registerTitle")} — Set up your digital seat inventory, shift fees, and discovery
              listing.
            </p>

            <div className="mt-5 flex items-center gap-2">
              {[1, 2, 3].map((s) => (
                <div
                  key={s}
                  className={`flex-1 rounded-full h-1.5 transition-colors ${
                    step >= s ? "bg-[#365CFF]" : "bg-[#E8E8E6]"
                  }`}
                />
              ))}
            </div>

            {error && (
              <div className="mt-5 rounded-2xl border border-[#F18B82] bg-[#F7F7F5] px-4 py-3 text-xs sm:text-sm font-semibold text-[#171A23]">
                {error}
              </div>
            )}

            {step === 1 && (
              <form onSubmit={handleSendOtp} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#171A23]">
                    Owner Full Name *
                  </label>
                  <input
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g., Rajesh Sharma"
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#171A23]">
                    Owner Mobile (+91) *
                  </label>
                  <input
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#171A23]">Email *</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@library.in"
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none transition"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#171A23]">
                    Password (min 8 chars) *
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      required
                      type={showPassword ? "text" : "password"}
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 pr-10 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-2.5 text-[#8A9099] hover:text-[#171A23]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  disabled={loading}
                  type="submit"
                  className="w-full rounded-full bg-[#365CFF] py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] disabled:opacity-60 transition"
                >
                  {loading ? "Sending OTP..." : t("sendOtp")}
                </button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                <p className="text-sm text-[#646A75]">
                  Enter the 6-digit Email OTP sent to{" "}
                  <strong className="text-[#171A23]">{email.trim().toLowerCase()}</strong> (valid for
                  5 minutes).
                </p>
                {devOtpHint && (
                  <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-3 text-xs text-[#171A23]">
                    Dev Mode OTP: <strong className="text-sm tracking-wider">{devOtpHint}</strong>
                    <button
                      type="button"
                      onClick={() => setOtpCode(devOtpHint)}
                      className="ml-3 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-2.5 py-0.5 font-bold text-[#365CFF] hover:bg-[#E8E8E6]"
                    >
                      Auto-fill
                    </button>
                  </div>
                )}
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-[#171A23]">
                      6-Digit Email OTP
                    </label>
                    <button
                      type="button"
                      disabled={loading || resendCooldown > 0}
                      onClick={requestOrgEmailOtp}
                      className="text-xs font-bold text-[#365CFF] hover:underline disabled:text-[#8A9099] disabled:no-underline"
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
                    </button>
                  </div>
                  <input
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-center text-lg font-extrabold tracking-[0.4em] text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-5 py-2.5 text-xs font-bold text-[#171A23] hover:bg-[#E8E8E6] transition"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back
                  </button>
                  <button
                    disabled={loading}
                    type="submit"
                    className="flex-1 rounded-full bg-[#365CFF] py-2.5 text-sm font-bold text-white hover:bg-[#2a4de0] disabled:opacity-60 transition"
                  >
                    {loading ? "Verifying..." : t("verifyOtp")}
                  </button>
                </div>
              </form>
            )}

            {step === 3 && (
              <form onSubmit={handleRegister} className="mt-6 space-y-5">
                <div className="flex items-center gap-2 rounded-2xl border border-[#C9EA45]/70 bg-[#C9EA45]/25 px-3.5 py-2.5 text-xs font-bold text-[#171A23]">
                  <CheckCircle2 className="h-4 w-4 text-[#365CFF] shrink-0" /> Email verified! Now
                  configure your library profile.
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#171A23]">
                      Library / Study Hall Name *
                    </label>
                    <input
                      required
                      value={libraryName}
                      onChange={(e) => setLibraryName(e.target.value)}
                      placeholder="Saraswati Study Hall"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#171A23]">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm text-[#171A23]"
                    >
                      <option value="PRIVATE_LIBRARY">Private Library</option>
                      <option value="READING_ROOM">Reading Room</option>
                      <option value="STUDY_HALL">Study Hall</option>
                      <option value="EDUCATIONAL_LIBRARY">Educational Library</option>
                      <option value="COACHING_LIBRARY">Coaching Library</option>
                      <option value="CHAIN">Multi-Branch Chain</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#171A23]">Address *</label>
                    <input
                      required
                      minLength={2}
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                      placeholder="2nd Floor, Vidya Complex, Boring Road"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">City *</label>
                    <input
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Patna"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">State *</label>
                    <input
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Bihar"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">
                      PIN Code (6 digits) *
                    </label>
                    <input
                      required
                      pattern="\d{6}"
                      title="Enter 6-digit Indian PIN code (e.g. 800001)"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      maxLength={6}
                      placeholder="800001"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#171A23]">
                      GSTIN (Optional)
                    </label>
                    <input
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value)}
                      placeholder="Leave blank if none"
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm uppercase text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#171A23]">
                      Total Seats (Fixed at Registration — Cannot Add More Later)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={expectedSeats}
                      onChange={(e) => setExpectedSeats(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-sm text-[#171A23]"
                    />
                  </div>

                  {/* Opening Hours */}
                  <div className="sm:col-span-2 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#171A23]">Library Opening Hours</h3>
                        <p className="text-xs text-[#646A75]">
                          Visible to students on your public discovery card.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#365CFF] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={is24x7}
                          onChange={(e) => setIs24x7(e.target.checked)}
                          className="accent-[#365CFF]"
                        />
                        Open 24/7
                      </label>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-[#646A75]">Open Time</label>
                        <input
                          type="time"
                          disabled={is24x7}
                          value={openingTime}
                          onChange={(e) => setOpeningTime(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171A23] disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#646A75]">Close Time</label>
                        <input
                          type="time"
                          disabled={is24x7}
                          value={closingTime}
                          onChange={(e) => setClosingTime(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171A23] disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Compact Icon-Front Library Facilities Picker */}
                  <div className="sm:col-span-2 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4">
                    <FacilitySelector value={facilities} onChange={setFacilities} />
                  </div>

                  {/* Shift & Tariff Setup */}
                  <div className="sm:col-span-2 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#171A23]">
                      <IndianRupee className="h-4 w-4 text-[#365CFF]" />
                      Seat &amp; Study Shift Pricing
                    </div>
                    <p className="text-xs text-[#646A75]">
                      Set monthly fees for Reserved / Non-Reserved seats and study shifts.
                    </p>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-[#646A75]">
                          Reserved Seat Base Fee (₹ / month)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={reservedMonthlyRupees}
                          onChange={(e) => setReservedMonthlyRupees(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171A23]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#646A75]">
                          Non-Reserved Seat Base Fee (₹ / month)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={nonReservedMonthlyRupees}
                          onChange={(e) => setNonReservedMonthlyRupees(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-2 text-sm text-[#171A23]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      {SHIFT_ORDER.map((code) => {
                        const cfg = shiftPricing[code];
                        return (
                          <div
                            key={code}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3.5 py-2 text-xs"
                          >
                            <label className="flex items-center gap-2 font-bold text-[#171A23] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cfg.enabled}
                                onChange={(e) =>
                                  setShiftPricing((prev) => ({
                                    ...prev,
                                    [code]: { ...prev[code], enabled: e.target.checked },
                                  }))
                                }
                                className="accent-[#365CFF]"
                              />
                              {cfg.label}
                            </label>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[#646A75]">₹</span>
                              <input
                                type="number"
                                min={0}
                                disabled={!cfg.enabled}
                                value={Math.round(cfg.feePaise / 100)}
                                onChange={(e) =>
                                  setShiftPricing((prev) => ({
                                    ...prev,
                                    [code]: {
                                      ...prev[code],
                                      feePaise: Math.max(0, Number(e.target.value || "0")) * 100,
                                    },
                                  }))
                                }
                                aria-label={`${cfg.label} monthly fee`}
                                className="w-24 rounded-lg border border-[#E5E5E2] bg-[#F7F7F5] px-2 py-1 text-xs text-[#171A23] disabled:opacity-50"
                              />
                              <span className="text-[#8A9099]">/mo</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Hall Photos Upload */}
                  <div className="sm:col-span-2 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#171A23]">
                      <Camera className="h-4 w-4 text-[#365CFF]" />
                      Upload Library Photos (Optional — Shown on Your Listing)
                    </div>
                    <p className="text-xs text-[#646A75]">
                      Add Exterior, Reading Hall, Study Room, and Break Zone photos now or later inside
                      your dashboard.
                    </p>
                    <div className="space-y-2.5">
                      {draftPhotos.map((dp, idx) => (
                        <div key={dp.category} className="grid gap-2 sm:grid-cols-2 items-center">
                          <input
                            value={dp.caption}
                            onChange={(e) => {
                              const next = [...draftPhotos];
                              next[idx] = { ...next[idx], caption: e.target.value };
                              setDraftPhotos(next);
                            }}
                            placeholder="Photo caption..."
                            className="rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-2 text-xs text-[#171A23]"
                          />
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={async (e) => {
                              const raw = e.target.files?.[0] ?? null;
                              const processed = raw ? await compressImageFileForUpload(raw) : null;
                              setDraftPhotos((prev) =>
                                prev.map((item, itemIdx) =>
                                  itemIdx === idx ? { ...item, file: processed } : item
                                )
                              );
                            }}
                            className="w-full text-xs text-[#646A75]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  disabled={loading}
                  type="submit"
                  className="w-full rounded-full bg-[#365CFF] py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] disabled:opacity-60 transition"
                >
                  {loading ? "Launching Workspace..." : "Create Library & Start 7-Day Trial"}
                </button>
              </form>
            )}

            <p className="mt-6 text-center text-xs text-[#646A75]">
              Already registered?{" "}
              <Link href="/login" className="font-bold text-[#365CFF] hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </main>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
