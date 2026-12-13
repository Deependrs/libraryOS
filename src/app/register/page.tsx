"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, ArrowLeft, CheckCircle2, Camera, IndianRupee } from "lucide-react";
import {
  DEFAULT_SHIFT_PRICING,
  SHIFT_ORDER,
  type ShiftPricingMap,
} from "@/lib/shifts";

interface DraftPhoto {
  category: "EXTERIOR" | "READING_HALL" | "STUDY_ROOM" | "LUNCH_SPACE" | "OTHER";
  caption: string;
  file: File | null;
}

export default function RegisterPage() {
  const t = useTranslations("auth");
  const router = useRouter();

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
  const [reservedMonthlyRupees, setReservedMonthlyRupees] = useState("1000");
  const [nonReservedMonthlyRupees, setNonReservedMonthlyRupees] = useState("700");
  const [shiftPricing, setShiftPricing] = useState<ShiftPricingMap>(DEFAULT_SHIFT_PRICING);
  const [draftPhotos, setDraftPhotos] = useState<DraftPhoto[]>([
    { category: "EXTERIOR", caption: "Outside Building & Entrance", file: null },
    { category: "READING_HALL", caption: "Main Reading Hall", file: null },
    { category: "STUDY_ROOM", caption: "Quiet Study Room", file: null },
    { category: "LUNCH_SPACE", caption: "Lunch & Break Area", file: null },
  ]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "ORG_REGISTRATION", target: mobile }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to send OTP");
      if (json.data.devOtp) setDevOtpHint(json.data.devOtp);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "ORG_REGISTRATION", target: mobile, code: otpCode.trim() }),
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
            await fetch(`/api/branches/${defaultBranchId}/photos`, { method: "POST", body: fd }).catch(
              () => undefined
            );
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
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 py-10 px-4">
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-blue-700">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-xs text-white">
              L
            </span>
            LibraryOS India
          </Link>
        </div>

        <h1 className="mt-5 text-2xl font-bold text-slate-900">{t("registerTitle")}</h1>
        <div className="mt-3 flex items-center gap-2 text-xs font-medium">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`flex-1 rounded-full h-1.5 ${step >= s ? "bg-blue-700" : "bg-slate-200"}`}
            />
          ))}
          <span className="ml-2 text-slate-500">Step {step} / 3</span>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleSendOtp} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Owner Full Name</label>
              <input
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g., Rajesh Sharma"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Owner Mobile (+91)
              </label>
              <input
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="9876543210"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@library.in"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Password (min 8 chars)</label>
              <div className="relative mt-1">
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              disabled={loading}
              type="submit"
              className="w-full rounded-xl bg-blue-700 py-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-60"
            >
              {loading ? "Sending OTP..." : t("sendOtp")}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
            <p className="text-sm text-slate-600">
              Enter the 6-digit OTP sent to <strong>{mobile}</strong>.
            </p>
            {devOtpHint && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                Dev Mode OTP: <strong className="text-sm tracking-wider">{devOtpHint}</strong>
                <button
                  type="button"
                  onClick={() => setOtpCode(devOtpHint)}
                  className="ml-3 rounded bg-amber-200 px-2 py-0.5 font-semibold text-amber-950 hover:bg-amber-300"
                >
                  Auto-fill
                </button>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700">6-Digit OTP</label>
              <input
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                maxLength={6}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.4em] focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <button
                disabled={loading}
                type="submit"
                className="flex-1 rounded-xl bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                {loading ? "Verifying..." : t("verifyOtp")}
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleRegister} className="mt-6 space-y-4">
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4" /> Mobile verified! Now enter your library details.
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Library / Study Hall Name</label>
                <input
                  required
                  value={libraryName}
                  onChange={(e) => setLibraryName(e.target.value)}
                  placeholder="Saraswati Study Hall"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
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
                <label className="block text-sm font-medium text-slate-700">Address</label>
                <input
                  required
                  minLength={2}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="2nd Floor, Vidya Complex, Boring Road"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">City</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Patna"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">State</label>
                <input
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Bihar"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">PIN Code (6 digits)</label>
                <input
                  required
                  pattern="\d{6}"
                  title="Enter 6-digit Indian PIN code (e.g. 800001)"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  maxLength={6}
                  placeholder="800001"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">GSTIN (Optional)</label>
                <input
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  placeholder="Leave blank if none"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700">
                  Total Seats (Fixed at Registration — Cannot Add More Later)
                </label>
                <input
                  type="number"
                  min={1}
                  value={expectedSeats}
                  onChange={(e) => setExpectedSeats(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Library Opening Hours</h3>
                    <p className="text-xs text-slate-500">
                      Students will see these timings in the Find Libraries directory.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={is24x7}
                      onChange={(e) => setIs24x7(e.target.checked)}
                    />
                    Open 24/7
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Open Time</label>
                    <input
                      type="time"
                      disabled={is24x7}
                      value={openingTime}
                      onChange={(e) => setOpeningTime(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Close Time</label>
                    <input
                      type="time"
                      disabled={is24x7}
                      value={closingTime}
                      onChange={(e) => setClosingTime(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <IndianRupee className="h-4 w-4 text-blue-700" />
                  Seat &amp; Study Shift Pricing (Admin Controlled)
                </div>
                <p className="text-xs text-slate-500">
                  Decide monthly fees for Reserved / Non-Reserved seats and study shifts (Full Time, Half
                  Time, Morning, Evening, Night) that students can select.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Reserved Seat Base Fee (₹ / month)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={reservedMonthlyRupees}
                      onChange={(e) => setReservedMonthlyRupees(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Non-Reserved Seat Base Fee (₹ / month)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={nonReservedMonthlyRupees}
                      onChange={(e) => setNonReservedMonthlyRupees(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {SHIFT_ORDER.map((code) => {
                    const cfg = shiftPricing[code];
                    return (
                      <div
                        key={code}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.enabled}
                            onChange={(e) =>
                              setShiftPricing((prev) => ({
                                ...prev,
                                [code]: { ...prev[code], enabled: e.target.checked },
                              }))
                            }
                          />
                          {cfg.label}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-500">₹</span>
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
                            className="w-24 rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-50"
                          />
                          <span className="text-slate-500">/mo</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <Camera className="h-4 w-4 text-blue-700" />
                  Upload Library Photos with Captions (Airbnb-style preview for students)
                </div>
                <p className="text-xs text-slate-500">
                  Upload photos of Exterior, Reading Hall, Study Rooms, and Lunch Space (optional now, can
                  also add later in Dashboard).
                </p>
                <div className="space-y-2">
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
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const next = [...draftPhotos];
                          next[idx] = { ...next[idx], file: e.target.files?.[0] ?? null };
                          setDraftPhotos(next);
                        }}
                        className="text-xs text-slate-600"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <button
              disabled={loading}
              type="submit"
              className="w-full rounded-xl bg-blue-700 py-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-800"
            >
              {loading ? "Launching Workspace..." : "Create Library & Start 7-Day Trial"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-blue-700 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
