"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarClock,
  Clock,
  FileText,
  Gamepad2,
  Heart,
  Lock,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import { StudentExtensionCards } from "@/components/student/StudentExtensionCards";
import { StudentMonthlyBillingCard } from "@/components/student/StudentMonthlyBillingCard";
import { StudentProfile3DHero } from "@/components/student/StudentProfile3DHero";
import { StudentPortalNav } from "@/components/student/StudentPortalNav";
import { VerifiedReviewCard } from "@/components/reviews/VerifiedReviewCard";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalMini3DWidget } from "@/components/sculptural/SculpturalMini3DWidget";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { AppToast, DashboardSkeleton } from "@/components/ui/DesignSystem";
import { useIsNativeApp } from "@/lib/mobile-app-mode";
import { useSavedAndRecentLibraries } from "@/lib/student-preferences";
import { formatShiftLabel } from "@/lib/shifts";

function formatInrFromPaise(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

interface StudentMeData {
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    mobileE164: string;
    email: string | null;
    status: string;
    joiningDate?: string;
    aadhaarLast4: string | null;
    notes?: string | null;
    hasPhoto: boolean;
    hasAadhaarDoc: boolean;
    termsAcceptedAt: string | null;
  };
  library: { name: string; slug: string; termsAndConditions: string };
  branch: { name: string; addressLine: string; city: string };
  activeSeat: { seatNumber: string; floorZone: string | null; assignmentType: string } | null;
  memberships: Array<{
    id: string;
    planNameSnapshot: string;
    selectedShift?: string;
    startDate: string;
    endDate: string;
    graceUntil: string | null;
    netPayablePaise: number;
    amountPaidPaise: number;
    paymentStatus: string;
    status: string;
    daysRemaining: number;
    isExpiringToday: boolean;
    isExpiringSoon: boolean;
    isExpired: boolean;
  }>;
  payments: Array<{
    id: string;
    amountPaise: number;
    paymentMethod: string;
    verificationSource?: string;
    status: string;
    paidAt: string;
    receiptNumber: string | null;
  }>;
  cashRequests?: Array<{
    id: string;
    paymentCode: string;
    amountPaise: number;
    collectionMethod: "BRANCH_MANAGER" | "DROP_BOX" | "CASH_ACCEPTOR";
    status: string;
    envelopeNote: string | null;
    rejectionReason: string | null;
    createdAt: string;
  }>;
  branchCashMethods?: {
    branchManager: boolean;
    dropBox: boolean;
    cashAcceptor: boolean;
  };
  outstandingPaise?: number;
  nextPaymentDueDate?: string | null;
  lastPayment?: {
    id: string;
    amountPaise: number;
    paymentMethod: string;
    paidAt: string;
    receiptNumber: string | null;
  } | null;
  extensionRequests: Array<{
    id: string;
    requestType: "MEMBERSHIP_EXTEND" | "RENEWAL_GRACE_EXTEND";
    requestedDays: number | null;
    requestedUntilDate: string | null;
    reason: string;
    status: "PENDING" | "APPROVED" | "DENIED";
    adminNote: string | null;
    createdAt: string;
  }>;
  offers?: Array<{
    inboxId: string;
    offerId: string;
    title: string;
    description: string | null;
    promoCode: string | null;
    discountType: "PERCENTAGE" | "FLAT_PAISE";
    discountValue: number;
    validUntil: string;
    receivedAt: string;
  }>;
}

export default function StudentPortalPage() {
  const router = useRouter();
  const [data, setData] = useState<StudentMeData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 4500);
    return () => clearTimeout(t);
  }, [error]);

  const [pendingSeatIdParam, setPendingSeatIdParam] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<"all" | "library" | "account" | "payments">("all");
  const isNativeApp = useIsNativeApp();
  const { saved, toggleSaved } = useSavedAndRecentLibraries();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const sid = sp.get("pendingSeatId");
    if (sid) setPendingSeatIdParam(sid);
    const sec = sp.get("section");
    if (sec === "library" || sec === "account" || sec === "payments") {
      setSectionFilter(sec);
    }
  }, []);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/student/me");
    if (res.status === 401) {
      router.push("/student/login");
      return;
    }
    const json = await res.json();
    if (json.success) {
      setData(json.data);
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!data) {
    return (
      <div
        className={`relative min-h-screen p-4 sm:p-8 ${
          isNativeApp ? "bg-[#F7F8FA] pb-[calc(92px+env(safe-area-inset-bottom))]" : "bg-[#F7F7F5]"
        }`}
      >
        {!isNativeApp && <SculpturalWhiteBackdrop mode="rich" />}
        <div className="relative z-10 mx-auto max-w-5xl">
          <DashboardSkeleton />
        </div>
        <MobileBottomTabBar />
      </div>
    );
  }

  const primaryMembership = data.memberships[0];
  const showLibrary = sectionFilter === "all" || sectionFilter === "library";
  const showPayments = sectionFilter === "all" || sectionFilter === "payments";
  const showAccount = sectionFilter === "all" || sectionFilter === "account";

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`relative min-h-screen overflow-x-clip ${
          isNativeApp
            ? "bg-[#F5F7FB] text-[#111827] pb-[calc(96px+env(safe-area-inset-bottom))]"
            : "bg-[#F7F7F5] text-[#171A23] pb-14"
        }`}
      >
        {!isNativeApp && <SculpturalWhiteBackdrop mode="rich" />}

        <div className="relative z-10">
          <StudentPortalNav
            activePath="/student"
            activeSection={sectionFilter}
            libraryName={data.library.name}
            branchName={data.branch.name}
            studentName={data.student.fullName}
            studentCode={data.student.studentCode}
          />

          <main className="mx-auto max-w-6xl px-4 sm:px-6 py-7 sm:py-9 space-y-6">
            {/* Translucent Overview Greeting & Study Session Launchpad */}
            <section
              id="overview"
              className="scroll-mt-32 rounded-[2.25rem] border border-white/85 bg-white/68 backdrop-blur-xl p-6 sm:p-8 shadow-[0_22px_54px_-28px_rgba(32,43,80,0.14)] grid gap-6 lg:grid-cols-12 items-center"
            >
              <div className="lg:col-span-6 space-y-2.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/85 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                  <span className="h-2 w-2 rounded-full bg-[#C9EA45]" />
                  {data.library.name} • {data.branch.name}
                </span>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171A23]">
                  Welcome Back, {data.student.fullName.split(" ")[0]}.{" "}
                  <span className="text-[#365CFF]">Make Today Count.</span>
                </h1>
                <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">
                  Your study space and membership details, all in one place.
                </p>

                {/* Quick Workspace View Filter */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  {(
                    [
                      { id: "all", label: "All Sections" },
                      { id: "library", label: "My Library" },
                      { id: "payments", label: "Payments" },
                      { id: "account", label: "My Account" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSectionFilter(tab.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        sectionFilter === tab.id
                          ? "border-[#171A23] bg-[#171A23] text-white"
                          : "border-[#E5E5E2] bg-white/85 text-[#646A75] hover:border-[#365CFF] hover:text-[#171A23]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 grid gap-3 sm:grid-cols-12 items-center">
                <div className="sm:col-span-8 grid gap-3 sm:grid-cols-2">
                  <Link
                    href="/student/timer"
                    className="group rounded-2xl border border-white/90 bg-white/82 backdrop-blur-md p-4 hover:border-[#365CFF] transition flex flex-col justify-between gap-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#365CFF]/12 text-[#365CFF]">
                        <Clock className="h-4 w-4" />
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#646A75] group-hover:text-[#365CFF] group-hover:translate-x-0.5 transition" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-[#171A23]">Study Timer</div>
                      <div className="text-[11px] text-[#646A75]">Focus cycles &amp; breaks</div>
                    </div>
                  </Link>

                  <Link
                    href="/student/games/water-ring-toss"
                    className="group rounded-2xl border border-white/90 bg-white/82 backdrop-blur-md p-4 hover:border-[#7551E8] transition flex flex-col justify-between gap-2 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#62B9F0]/18 text-[#365CFF]">
                        <Gamepad2 className="h-4 w-4" />
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#646A75] group-hover:text-[#7551E8] group-hover:translate-x-0.5 transition" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-[#171A23]">Water Ring Toss</div>
                      <div className="text-[11px] text-[#646A75]">3D break game</div>
                    </div>
                  </Link>
                </div>

                <div className="hidden sm:block sm:col-span-4">
                  <SculpturalMini3DWidget variant="overview" className="h-28 w-full" />
                </div>
              </div>
            </section>

            {/* Compact Genuine Overview Metric Cards */}
            <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#E5E5E2] bg-white/92 p-4 space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                  <span>Current Library</span>
                  <Building2 className="h-3.5 w-3.5 text-[#365CFF]" />
                </div>
                <div className="text-sm font-extrabold text-[#171A23] truncate">
                  {data.library.name}
                </div>
                <div className="text-xs text-[#646A75] truncate">
                  {data.branch.name} · {data.branch.city}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E5E2] bg-white/92 p-4 space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                  <span>Membership Status</span>
                  <ShieldCheck className="h-3.5 w-3.5 text-[#365CFF]" />
                </div>
                <div className="text-sm font-extrabold text-[#171A23]">
                  {primaryMembership?.status || data.student.status}
                </div>
                <div className="text-xs text-[#646A75] truncate">
                  {primaryMembership?.planNameSnapshot || "Active Record"}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E5E2] bg-white/92 p-4 space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                  <span>Study Shift &amp; Seat</span>
                  <Clock className="h-3.5 w-3.5 text-[#7551E8]" />
                </div>
                <div className="text-sm font-extrabold text-[#171A23] truncate">
                  {formatShiftLabel(primaryMembership?.selectedShift)}
                </div>
                <div className="text-xs text-[#646A75] truncate">
                  {data.activeSeat
                    ? `Seat ${data.activeSeat.seatNumber} (${data.activeSeat.assignmentType})`
                    : "Non-Reserved / Open"}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5E5E2] bg-white/92 p-4 space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                  <span>Validity &amp; Dues</span>
                  <CalendarClock className="h-3.5 w-3.5 text-[#365CFF]" />
                </div>
                <div className="text-sm font-extrabold text-[#171A23]">
                  {primaryMembership ? `Until ${primaryMembership.endDate}` : "Standard"}
                </div>
                <div className="text-xs text-[#646A75]">
                  {(data.outstandingPaise ?? 0) > 0
                    ? `Dues: ${formatInrFromPaise(data.outstandingPaise ?? 0)}`
                    : data.nextPaymentDueDate
                      ? `Next renewal: ${data.nextPaymentDueDate}`
                      : "All current dues cleared"}
                </div>
              </div>
            </section>

            {primaryMembership &&
              (primaryMembership.isExpiringSoon || primaryMembership.isExpired) && (
                <div
                  className={`rounded-3xl border p-4 sm:p-5 flex items-start gap-3 bg-white shadow-xs ${
                    primaryMembership.isExpiringToday || primaryMembership.isExpired
                      ? "border-[#F18B82] text-[#171A23]"
                      : "border-[#C9EA45] text-[#171A23]"
                  }`}
                >
                  <AlertTriangle
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      primaryMembership.isExpiringToday || primaryMembership.isExpired
                        ? "text-[#F18B82]"
                        : "text-[#365CFF]"
                    }`}
                  />
                  <div className="text-xs sm:text-sm leading-relaxed">
                    {primaryMembership.isExpiringToday ? (
                      <strong>
                        Aaj aapke renewal ki date hai! Your membership expires TODAY (
                        {primaryMembership.endDate}).
                      </strong>
                    ) : primaryMembership.isExpired ? (
                      <strong>
                        Membership Expired on {primaryMembership.endDate}. Please renew or submit a
                        renewal extension request below.
                      </strong>
                    ) : (
                      <strong>
                        Membership expiring in {primaryMembership.daysRemaining} day(s) (on{" "}
                        {primaryMembership.endDate}).
                      </strong>
                    )}
                  </div>
                </div>
              )}

            <AppToast message={error} tone="error" onDismiss={() => setError(null)} />
            <AppToast message={notice} tone="success" onDismiss={() => setNotice(null)} />

            {/* Digital Library Pass & Profile Card */}
            {showLibrary && (
              <div id="pass" className="scroll-mt-32">
                <StudentProfile3DHero
                  student={data.student}
                  library={data.library}
                  branch={data.branch}
                  activeSeat={data.activeSeat}
                  primaryMembership={primaryMembership}
                />
              </div>
            )}

            {/* Membership & Renewal Extension Controls */}
            {showLibrary && (
              <div id="membership" className="scroll-mt-32 space-y-6">
                {data.memberships.length > 0 && (
                  <StudentExtensionCards
                    memberships={data.memberships}
                    onNotice={(m) => setNotice(m || null)}
                    onError={(m) => setError(m || null)}
                    onSubmitted={loadData}
                  />
                )}

                {/* Offers Inbox */}
                {data.offers && data.offers.length > 0 && (
                  <section className="rounded-[2rem] border border-white/85 bg-white/75 backdrop-blur-xl p-5 sm:p-7 space-y-4 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.12)]">
                    <h2 className="flex items-center gap-2 text-base font-extrabold text-[#171A23]">
                      <Sparkles className="h-4 w-4 text-[#7551E8]" />
                      Special Offers from {data.library.name}
                    </h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {data.offers.map((off) => (
                        <div
                          key={off.inboxId}
                          className="rounded-2xl border border-[#E5E5E2] bg-white p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-sm text-[#171A23]">{off.title}</span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#C9EA45]/35 border border-[#C9EA45]/70 px-2.5 py-0.5 text-xs font-extrabold text-[#171A23]">
                              <Tag className="h-3 w-3 text-[#365CFF]" />
                              {off.discountType === "PERCENTAGE"
                                ? `${off.discountValue}% OFF`
                                : `₹${Math.round(off.discountValue / 100)} OFF`}
                            </span>
                          </div>
                          {off.description && (
                            <p className="text-xs text-[#646A75] leading-relaxed">{off.description}</p>
                          )}
                          <div className="text-[11px] text-[#646A75]">
                            {off.promoCode ? (
                              <>
                                Promo Code:{" "}
                                <strong className="rounded border border-[#E5E5E2] bg-[#F7F7F5] px-1.5 py-0.5 font-mono text-[#171A23]">
                                  {off.promoCode}
                                </strong>{" "}
                                •{" "}
                              </>
                            ) : null}
                            Valid till {off.validUntil}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* Opaque Payments & PDF Receipts */}
            {showPayments && (
              <div id="payments" className="scroll-mt-32">
                <StudentMonthlyBillingCard
                  libraryName={data.library.name}
                  primaryMembership={primaryMembership}
                  outstandingPaise={data.outstandingPaise ?? 0}
                  nextPaymentDueDate={data.nextPaymentDueDate ?? null}
                  lastPayment={data.lastPayment ?? null}
                  cashRequests={data.cashRequests ?? []}
                  payments={data.payments}
                  pendingSeatIdParam={pendingSeatIdParam}
                  onNotice={(m) => setNotice(m || null)}
                  onError={(m) => setError(m || null)}
                  onUpdated={loadData}
                />
              </div>
            )}

            {/* Extension Requests History */}
            {showLibrary && (
              <section
                id="extensions"
                className="scroll-mt-32 rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-5 sm:p-7 space-y-4 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.12)]"
              >
              <h2 className="text-base font-extrabold text-[#171A23]">My Extension Requests</h2>
              {data.extensionRequests.length === 0 ? (
                <p className="text-xs text-[#646A75]">No extension requests submitted yet.</p>
              ) : (
                <>
                  <div className="sm:hidden space-y-2.5">
                    {data.extensionRequests.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#171A23]">
                            {r.requestType === "MEMBERSHIP_EXTEND"
                              ? "Membership Validity"
                              : "Renewal Grace"}
                          </span>
                          <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-2.5 py-0.5 font-bold text-[#365CFF]">
                            {r.status}
                          </span>
                        </div>
                        <div className="text-[#646A75]">
                          {r.requestedDays ? `${r.requestedDays} days` : ""}{" "}
                          {r.requestedUntilDate ? `→ ${r.requestedUntilDate}` : ""}
                        </div>
                        <div className="text-[#171A23]">{r.reason}</div>
                        {r.adminNote && (
                          <div className="text-[11px] text-[#646A75]">Note: {r.adminNote}</div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="hidden sm:block overflow-x-auto rounded-2xl border border-[#E5E5E2]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F7F7F5] font-mono text-[10px] uppercase tracking-wider text-[#646A75]">
                        <tr>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Days / Target Date</th>
                          <th className="px-4 py-3">Reason</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Admin Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5E2] bg-[#FFFFFF]">
                        {data.extensionRequests.map((r) => (
                          <tr key={r.id} className="hover:bg-[#F7F7F5] transition">
                            <td className="px-4 py-3 font-bold text-[#171A23]">
                              {r.requestType === "MEMBERSHIP_EXTEND"
                                ? "Membership Validity"
                                : "Renewal Grace"}
                            </td>
                            <td className="px-4 py-3 text-[#171A23]">
                              {r.requestedDays ? `${r.requestedDays} days` : ""}{" "}
                              {r.requestedUntilDate ? `→ ${r.requestedUntilDate}` : ""}
                            </td>
                            <td className="px-4 py-3 text-[#646A75]">{r.reason}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 font-bold ${
                                  r.status === "APPROVED"
                                    ? "border-[#C9EA45]/70 bg-[#C9EA45]/30 text-[#171A23]"
                                    : r.status === "DENIED"
                                      ? "border-[#F18B82]/50 bg-[#F18B82]/15 text-[#171A23]"
                                      : "border-[#E5E5E2] bg-[#F7F7F5] text-[#365CFF]"
                                }`}
                              >
                                {r.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-[#646A75]">{r.adminNote || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              </section>
            )}

            {showAccount && (
              <div id="account" className="space-y-6">
                <div id="profile" className="scroll-mt-32">
                  <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-5 sm:p-7 space-y-3 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.12)]">
                    <h2 className="text-base font-extrabold text-[#171A23]">
                      Account Details &amp; Registered Contact
                    </h2>
                    <div className="grid gap-3 sm:grid-cols-3 text-xs">
                      <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] p-3">
                        <div className="text-[#646A75]">Student ID</div>
                        <div className="font-bold text-[#171A23] mt-0.5">{data.student.studentCode}</div>
                      </div>
                      <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] p-3">
                        <div className="text-[#646A75]">Registered Mobile</div>
                        <div className="font-bold text-[#171A23] mt-0.5">{data.student.mobileE164}</div>
                      </div>
                      <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] p-3">
                        <div className="text-[#646A75]">Registered Email</div>
                        <div className="font-bold text-[#171A23] mt-0.5 truncate">
                          {data.student.email || "Not added"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div id="review" className="scroll-mt-32">
                  <VerifiedReviewCard
                    role="STUDENT"
                    contextLabel={`${data.library.name} (${data.branch.name})`}
                    theme="sculptural"
                  />
                </div>

                {/* Opaque Private Documents & Terms */}
                <section
                  id="documents"
                  className="scroll-mt-32 rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-5 sm:p-7 space-y-4 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.12)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-base font-extrabold text-[#171A23]">
                      <FileText className="h-4 w-4 text-[#365CFF]" />
                      My Private Documents &amp; Accepted Terms
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[11px] font-bold text-[#171A23]">
                      <Lock className="h-3 w-3 text-[#365CFF]" /> Private Access Only
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs">
                    {data.student.hasPhoto && (
                      <a
                        href={`/api/students/${data.student.id}/documents?type=photo`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[38px] items-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-1.5 font-bold text-[#171A23] hover:border-[#365CFF] hover:text-[#365CFF] transition"
                      >
                        View My Photo
                      </a>
                    )}
                    {data.student.hasAadhaarDoc && (
                      <a
                        href={`/api/students/${data.student.id}/documents?type=aadhaar`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[38px] items-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-1.5 font-bold text-[#171A23] hover:border-[#365CFF] hover:text-[#365CFF] transition"
                      >
                        View My Aadhaar Document
                      </a>
                    )}
                  </div>

                  <pre className="whitespace-pre-wrap rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 font-sans text-xs text-[#646A75] leading-relaxed">
                    {data.library.termsAndConditions}
                  </pre>
                </section>

                {/* Saved Study Libraries */}
                <section className="rounded-[2rem] border border-[#E6E9F0] bg-[#FFFFFF] p-5 sm:p-7 space-y-4 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.12)]">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-base font-extrabold text-[#171A23]">
                      <Heart className="h-4 w-4 text-[#E11D48]" />
                      Saved Libraries ({saved.length})
                    </h2>
                    <Link href="/libraries" className="text-xs font-bold text-[#365CFF] hover:underline">
                      Discover More →
                    </Link>
                  </div>
                  {saved.length === 0 ? (
                    <p className="text-xs text-[#646A75]">
                      Bookmark study halls while browsing to compare shifts and seat availability here.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {saved.map((item) => (
                        <div
                          key={item.branchId}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6E9F0] bg-[#F7F8FA] p-3"
                        >
                          <Link
                            href={`/libraries/${item.slug}?branchId=${item.branchId}`}
                            className="min-w-0 flex-1"
                          >
                            <div className="text-sm font-bold text-[#111827] truncate">{item.name}</div>
                            <div className="text-xs text-[#6B7280] truncate">
                              {item.branchName} · {item.city}
                            </div>
                          </Link>
                          <button
                            type="button"
                            onClick={() => toggleSaved(item)}
                            aria-label="Remove saved library"
                            className="rounded-xl p-2 text-[#E11D48] hover:bg-white transition"
                          >
                            <Heart className="h-4 w-4 fill-[#E11D48]" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </main>
        </div>
        <MobileBottomTabBar />
      </div>
    </MotionConfig>
  );
}
