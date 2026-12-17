"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  Lock,
  ShieldCheck,
} from "lucide-react";
import {
  DEFAULT_SHIFT_PRICING,
  SHIFT_ORDER,
  type ShiftPricingMap,
} from "@/lib/shifts";
import { compressImageFileForUpload } from "@/lib/client-image";
import { type FacilityCode } from "@/lib/facilities";
import { FacilitySelector } from "@/components/facilities/FacilityUI";
import { LivingLibrary3DBackground } from "@/components/owner/LivingLibrary3DBackground";

interface DraftPhoto {
  category: "EXTERIOR" | "READING_HALL" | "STUDY_ROOM" | "LUNCH_SPACE" | "OTHER";
  caption: string;
  file: File | null;
}

interface CheckoutState {
  razorpayConfigured: boolean;
  razorpayKeyId?: string;
  gatewayOrderId?: string;
  checkoutToken?: string;
  checkoutProof?: string;
  subtotalPaise: number;
  gstPaise: number;
  amountPaise: number;
}

export default function RegisterLibraryBranchPage() {
  const router = useRouter();

  const [orgName, setOrgName] = useState("");
  const [branchLimitInfo, setBranchLimitInfo] = useState<{
    used: number;
    max: number | null;
    planName: string;
  } | null>(null);
  const [step, setStep] = useState<"DETAILS" | "PAYMENT">("DETAILS");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [branchName, setBranchName] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [areaLandmark, setAreaLandmark] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [contactMobile, setContactMobile] = useState("");
  const [declaredCapacity, setDeclaredCapacity] = useState(60);

  const [is24x7, setIs24x7] = useState(false);
  const [openingTime, setOpeningTime] = useState("06:00");
  const [closingTime, setClosingTime] = useState("23:00");
  const [facilities, setFacilities] = useState<FacilityCode[]>(["AC", "CAMERA", "WIFI", "RO_WATER"]);

  const [demoEnabled, setDemoEnabled] = useState(true);
  const [demoIsFree, setDemoIsFree] = useState(true);
  const [demoFeeRupees, setDemoFeeRupees] = useState("50");
  const [demoDurationDays, setDemoDurationDays] = useState("1");

  const [reservedMonthlyRupees, setReservedMonthlyRupees] = useState("1000");
  const [nonReservedMonthlyRupees, setNonReservedMonthlyRupees] = useState("700");
  const [shiftPricing, setShiftPricing] = useState<ShiftPricingMap>(DEFAULT_SHIFT_PRICING);

  const [draftPhotos, setDraftPhotos] = useState<DraftPhoto[]>([
    { category: "EXTERIOR", caption: "Outside Building & Entrance", file: null },
    { category: "READING_HALL", caption: "Main Reading Hall", file: null },
    { category: "STUDY_ROOM", caption: "Quiet Study Room", file: null },
    { category: "LUNCH_SPACE", caption: "Lunch & Break Area", file: null },
  ]);

  const [checkout, setCheckout] = useState<CheckoutState | null>(null);
  const [paymentRef, setPaymentRef] = useState(`UPI-${Date.now().toString().slice(-6)}`);

  useEffect(() => {
    fetch("/api/organizations/current")
      .then((r) => {
        if (r.status === 401) {
          router.push("/login");
          return null;
        }
        return r.json();
      })
      .then((j) => {
        if (!j?.success) return;
        if (!j.data.currentUser?.isOrgOwner) {
          router.replace("/staff");
          return;
        }
        setOrgName(j.data.organization?.name || "");
        const used = Number(j.data.subscription?.usage?.branches ?? 0);
        const max = j.data.subscription?.entitlements?.limits?.max_branches ?? null;
        const planName = j.data.subscription?.entitlements?.planDisplayName || "Current Plan";
        setBranchLimitInfo({ used, max, planName });
      });
  }, [router]);

  async function handleProceedToPayment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/branches/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: branchCode.trim() }),
      });
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Could not initiate branch registration payment");
      }
      setCheckout(json.data);
      setStep("PAYMENT");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to initiate payment");
    } finally {
      setLoading(false);
    }
  }

  async function finalizeBranchCreation(paymentVerification: Record<string, unknown>) {
    const res = await fetch("/api/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: branchName.trim(),
        code: branchCode.trim().toUpperCase(),
        addressLine: addressLine.trim(),
        areaLandmark: areaLandmark.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pinCode: pinCode.trim(),
        contactMobile: contactMobile.trim(),
        declaredCapacity: Number(declaredCapacity),
        openingHours: {
          mon_sun: {
            open: openingTime,
            close: closingTime,
            is24x7,
            facilities,
          },
        },
        facilities,
        demoEnabled,
        demoIsFree,
        demoFeePaise: demoIsFree ? 0 : Math.round(Number(demoFeeRupees || "0") * 100),
        demoDurationDays: Number(demoDurationDays || "1"),
        reservedMonthlyRupees: Number(reservedMonthlyRupees || "1000"),
        nonReservedMonthlyRupees: Number(nonReservedMonthlyRupees || "700"),
        shiftPricing,
        paymentVerification,
      }),
    });
    const json = await res.json();
    if (!json.success) {
      throw new Error(json.error?.message || "Branch registration failed");
    }

    const newBranchId = json.data?.branch?.id;
    if (newBranchId) {
      for (const p of draftPhotos) {
        if (p.file && p.caption.trim().length >= 2) {
          const fd = new FormData();
          fd.append("category", p.category);
          fd.append("caption", p.caption.trim());
          fd.append("file", p.file);
          await fetch(`/api/branches/${newBranchId}/photos`, { method: "POST", body: fd }).catch(
            () => undefined
          );
        }
      }
    }

    router.push("/app?tab=branches&branchCreated=1");
  }

  async function handleCompletePayment() {
    if (!checkout) return;
    setError(null);
    setLoading(true);
    try {
      if (checkout.razorpayConfigured && checkout.gatewayOrderId && checkout.razorpayKeyId) {
        const win = window as unknown as {
          Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
        };
        if (!win.Razorpay) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Could not load Razorpay checkout"));
            document.body.appendChild(script);
          });
        }
        const rzp = new win.Razorpay!({
          key: checkout.razorpayKeyId,
          order_id: checkout.gatewayOrderId,
          amount: checkout.amountPaise,
          currency: "INR",
          name: orgName || "ChapterAtoZ Libraries",
          description: `Register Branch: ${branchName} (${branchCode.toUpperCase()})`,
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await finalizeBranchCreation({
                provider: "RAZORPAY",
                gatewayOrderId: resp.razorpay_order_id,
                gatewayPaymentId: resp.razorpay_payment_id,
                gatewaySignature: resp.razorpay_signature,
              });
            } catch (err) {
              setError(err instanceof Error ? err.message : "Payment verification failed");
              setLoading(false);
            }
          },
          modal: {
            ondismiss: () => setLoading(false),
          },
        });
        rzp.open();
        return;
      }

      if (paymentRef.trim().length < 4) {
        throw new Error("Please enter a valid UPI / transaction reference (min 4 chars).");
      }

      await finalizeBranchCreation({
        provider: "DEV_CHECKOUT",
        checkoutToken: checkout.checkoutToken,
        checkoutProof: checkout.checkoutProof,
        transactionRef: paymentRef.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
      setLoading(false);
    }
  }

  return (
    <div className="living-workspace min-h-dvh relative py-8 px-4 overflow-x-clip">
      <LivingLibrary3DBackground />
      <div className="living-workspace-content relative z-10 mx-auto max-w-2xl lw-data-panel p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/app?tab=branches"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-[#142B49] hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Branches
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-bold text-amber-900">
            <Lock className="h-3 w-3" /> Payment Required to Activate Branch
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E6EFF9] border border-[#78B7DE]/45 text-[#315CDB]">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-extrabold text-[#34445D]">
              Register Your Library Branch
            </h1>
            <p className="text-xs text-[#69778A]">
              {orgName ? `${orgName} — ` : ""}Complete all branch details and payment to create your new branch.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <div className="flex-1 rounded-full h-2 bg-[#315CDB]" />
          <div className={`flex-1 rounded-full h-2 ${step === "PAYMENT" ? "bg-[#78B7DE]" : "bg-[#EEECE5]"}`} />
          <span className="ml-2 text-[#69778A]">
            {step === "DETAILS" ? "Step 1 / 2: Branch Details" : "Step 2 / 2: Payment"}
          </span>
        </div>

        {branchLimitInfo &&
          branchLimitInfo.max !== null &&
          branchLimitInfo.used >= branchLimitInfo.max && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
              <div className="font-heading text-base font-extrabold text-amber-950">
                Branch Limit Reached ({branchLimitInfo.used} / {branchLimitInfo.max} on{" "}
                {branchLimitInfo.planName})
              </div>
              <p className="text-xs text-amber-900">
                Your current plan allows {branchLimitInfo.max}{" "}
                {branchLimitInfo.max === 1 ? "branch" : "branches"}. Upgrade to the ₹1,899/month
                plan (2 branches &amp; 180 students) or Business plan to add another branch.
              </p>
              <Link
                href="/app?tab=billing"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF385C] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
              >
                Upgrade Your Plan →
              </Link>
            </div>
          )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            {error.toLowerCase().includes("upgrade") && (
              <Link
                href="/app?tab=billing"
                className="rounded-lg bg-[#142B49] px-3 py-1.5 text-xs font-bold text-white"
              >
                Upgrade Your Plan →
              </Link>
            )}
          </div>
        )}

        {step === "DETAILS" ? (
          <form onSubmit={handleProceedToPayment} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">Branch Name *</label>
                <input
                  required
                  minLength={2}
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="e.g. North Campus Reading Hall"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Branch Code *</label>
                <input
                  required
                  minLength={2}
                  maxLength={20}
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                  placeholder="NORTH01"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm uppercase"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700">Full Address *</label>
                <input
                  required
                  minLength={4}
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="2nd Floor, Vidya Complex, Main Road"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Area / Landmark</label>
                <input
                  value={areaLandmark}
                  onChange={(e) => setAreaLandmark(e.target.value)}
                  placeholder="Near Metro Gate 2"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Contact Mobile (+91) *</label>
                <input
                  required
                  value={contactMobile}
                  onChange={(e) => setContactMobile(e.target.value)}
                  placeholder="9876543210"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">City *</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Patna"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">State *</label>
                <input
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Bihar"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">PIN Code (6 digits) *</label>
                <input
                  required
                  pattern="\d{6}"
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  placeholder="800001"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Total Branch Seats (Fixed at Registration) *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={20000}
                  value={declaredCapacity}
                  onChange={(e) => setDeclaredCapacity(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            {/* Opening Hours */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Clock className="h-4 w-4 text-blue-700" />
                  Branch Opening Hours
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

            {/* Compact Icon-Front Branch Facilities */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <FacilitySelector value={facilities} onChange={setFacilities} variant="classic" />
            </div>

            {/* Demo Pass Settings */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">Trial / Demo Pass Settings</span>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demoEnabled}
                    onChange={(e) => setDemoEnabled(e.target.checked)}
                  />
                  Allow Student Demo Bookings
                </label>
              </div>
              {demoEnabled && (
                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={demoIsFree}
                      onChange={(e) => setDemoIsFree(e.target.checked)}
                    />
                    Free Demo
                  </label>
                  <div>
                    <label className="block text-slate-600 font-medium">Demo Fee (₹)</label>
                    <input
                      type="number"
                      min={0}
                      disabled={demoIsFree}
                      value={demoFeeRupees}
                      onChange={(e) => setDemoFeeRupees(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-medium">Duration (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={demoDurationDays}
                      onChange={(e) => setDemoDurationDays(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Shift & Pricing */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <IndianRupee className="h-4 w-4 text-blue-700" />
                Seat &amp; Study Shift Pricing
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Reserved Base Fee (₹ / month)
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
                    Non-Reserved Base Fee (₹ / month)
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
                          className="w-24 rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-50"
                        />
                        <span className="text-slate-500">/mo</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Optional Branch Photos */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Camera className="h-4 w-4 text-blue-700" />
                Branch Photos (Optional)
              </div>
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
                      onChange={async (e) => {
                        const raw = e.target.files?.[0] ?? null;
                        const processed = raw ? await compressImageFileForUpload(raw) : null;
                        setDraftPhotos((prev) =>
                          prev.map((item, itemIdx) =>
                            itemIdx === idx ? { ...item, file: processed } : item
                          )
                        );
                      }}
                      className="w-full text-xs text-slate-600"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              disabled={loading}
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#142B49] py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#1c3b63] disabled:opacity-60 transition"
            >
              <CreditCard className="h-4 w-4 text-[#16A6A1]" />
              {loading ? "Preparing Payment..." : "Continue to Branch Payment →"}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              Branch details verified! Complete payment below to activate{" "}
              <strong>{branchName} ({branchCode.toUpperCase()})</strong>. Without payment, the branch will not be created.
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Branch Registration Fee</span>
                <span className="font-bold">₹{((checkout?.subtotalPaise ?? 49900) / 100).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">GST (18%)</span>
                <span className="font-bold">₹{((checkout?.gstPaise ?? 8982) / 100).toFixed(2)}</span>
              </div>
              <div className="border-t border-slate-200 pt-3 flex justify-between text-base font-extrabold text-[#142B49]">
                <span>Total Payable</span>
                <span>₹{((checkout?.amountPaise ?? 58882) / 100).toFixed(2)}</span>
              </div>
            </div>

            {!checkout?.razorpayConfigured && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                <div className="text-xs font-bold text-amber-950">
                  UPI / Sandbox Checkout Reference
                </div>
                <input
                  required
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="Enter UPI / Bank Reference ID"
                  className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-sm font-mono"
                />
                <p className="text-[11px] text-amber-900/80">
                  Confirming below verifies payment on the server and registers your library branch.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => setStep("DETAILS")}
                className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                ← Edit Details
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleCompletePayment}
                className="lw-btn-primary flex-1 inline-flex items-center justify-center gap-2 py-3.5 text-sm font-extrabold disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {loading
                  ? "Verifying Payment & Creating Branch..."
                  : `Pay ₹${Math.round((checkout?.amountPaise ?? 58882) / 100)} & Create Branch`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
