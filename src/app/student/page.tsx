"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  LogOut,
  ShieldCheck,
  Tag,
  FileText,
  Sparkles,
  X,
  User,
} from "lucide-react";
import { formatShiftLabel } from "@/lib/shifts";
import { StudentExtensionCards } from "@/components/student/StudentExtensionCards";
import { StudentMonthlyBillingCard } from "@/components/student/StudentMonthlyBillingCard";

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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const sid = sp.get("pendingSeatId");
    if (sid) setPendingSeatIdParam(sid);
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
      <div className="min-h-screen bg-slate-50 p-10 text-sm text-slate-500">
        Loading your digital library pass...
      </div>
    );
  }

  const primaryMembership = data.memberships[0];

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF385C] to-[#E31C5F] text-white font-extrabold">
              L
            </span>
            <div>
              <div className="text-sm sm:text-base font-extrabold text-slate-900">
                {data.library.name} — Student Portal
              </div>
              <div className="text-xs text-slate-500">
                {data.branch.name} • {data.student.fullName} ({data.student.studentCode})
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              router.push("/student/login");
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-7 space-y-6">
        {primaryMembership && (primaryMembership.isExpiringSoon || primaryMembership.isExpired) && (
          <div
            className={`rounded-3xl border p-4 flex items-start gap-3 airbnb-card-shadow ${
              primaryMembership.isExpiringToday || primaryMembership.isExpired
                ? "border-rose-300 bg-rose-50 text-rose-900"
                : "border-amber-300 bg-amber-50 text-amber-950"
            }`}
          >
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              {primaryMembership.isExpiringToday ? (
                <strong>
                  Aaj aapke renewal ki date hai! Your membership expires TODAY ({primaryMembership.endDate}).
                </strong>
              ) : primaryMembership.isExpired ? (
                <strong>
                  Membership Expired on {primaryMembership.endDate}. Please renew or submit a renewal
                  extension request below.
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

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Close error" className="text-rose-500 hover:text-rose-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {notice && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Close notice" className="text-emerald-600 hover:text-emerald-900">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Digital Membership Pass Hero with Circular Student Image & All Details Below */}
        <section className="rounded-3xl bg-gradient-to-br from-[#142B49] via-[#19365B] to-[#0F2138] p-6 sm:p-8 text-white airbnb-shadow space-y-6">
          <div className="flex flex-col items-center text-center pb-6 border-b border-white/10">
            <div className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-full border-4 border-[#16A6A1] bg-slate-800 overflow-hidden shadow-lg flex items-center justify-center">
              {data.student.hasPhoto ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={`/api/students/${data.student.id}/documents?type=photo`}
                  alt={data.student.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-[#9EE5E1]">
                  <User className="h-8 w-8" />
                  <span className="font-heading text-lg font-extrabold mt-0.5">
                    {data.student.fullName
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-[#9EE5E1]">
                <ShieldCheck className="h-3.5 w-3.5" /> Private Student Pass
              </span>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                  primaryMembership?.status === "ACTIVE"
                    ? "bg-[#16A6A1]/25 text-[#9EE5E1] border border-[#16A6A1]/40"
                    : "bg-amber-400/20 text-amber-200 border border-amber-300/30"
                }`}
              >
                {primaryMembership?.status || data.student.status}
              </span>
            </div>

            <h1 className="mt-2.5 font-heading text-2xl sm:text-3xl font-extrabold">{data.student.fullName}</h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              {data.library.name} • {data.branch.name} ({data.branch.city})
            </p>
          </div>

          {/* All Student Profile, KYC & Membership Details Below Image */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9EE5E1]">
                My Private Profile &amp; KYC
              </div>
              <div className="font-mono-code font-bold text-sm text-white">ID: {data.student.studentCode}</div>
              <div className="text-slate-200">Mobile: {data.student.mobileE164}</div>
              {data.student.email && <div className="text-slate-300">Email: {data.student.email}</div>}
              {data.student.joiningDate && (
                <div className="text-slate-300">Joined On: {data.student.joiningDate}</div>
              )}
              {data.student.aadhaarLast4 && (
                <div className="text-slate-300 font-mono-code">
                  Aadhaar: XXXX-XXXX-{data.student.aadhaarLast4}
                </div>
              )}
              <div className="pt-1 flex flex-wrap gap-3 text-[11px]">
                {data.student.hasPhoto && (
                  <a
                    href={`/api/students/${data.student.id}/documents?type=photo`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-[#9EE5E1] underline"
                  >
                    View Photo ↗
                  </a>
                )}
                {data.student.hasAadhaarDoc && (
                  <a
                    href={`/api/students/${data.student.id}/documents?type=aadhaar`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-[#9EE5E1] underline"
                  >
                    View Aadhaar Doc ↗
                  </a>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9EE5E1]">
                Branch &amp; Shift
              </div>
              <div className="font-bold text-sm text-white">
                {data.branch.name}
              </div>
              <div className="text-slate-200">
                Shift: {formatShiftLabel(primaryMembership?.selectedShift)}
              </div>
              <div className="text-slate-300">
                Branch Address: {data.branch.addressLine}, {data.branch.city}
              </div>
              {data.student.termsAcceptedAt && (
                <div className="text-emerald-300 text-[11px]">
                  Terms Accepted: {new Date(data.student.termsAcceptedAt).toLocaleDateString("en-IN")}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1.5 sm:col-span-2 lg:col-span-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" /> Current Membership
              </div>
              <div className="font-bold text-sm text-white">
                {primaryMembership ? primaryMembership.planNameSnapshot : "No Active Plan"}
              </div>
              {primaryMembership && (
                <>
                  <div className="text-slate-200 tabular-nums">
                    {primaryMembership.startDate} → <strong>{primaryMembership.endDate}</strong>
                  </div>
                  {primaryMembership.graceUntil && (
                    <div className="text-slate-300 text-[11px]">
                      Grace Until: {primaryMembership.graceUntil}
                    </div>
                  )}
                  <div className="text-xs font-bold text-[#9EE5E1]">
                    Payment Status: {primaryMembership.paymentStatus}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {data.memberships.length > 0 && (
          <StudentExtensionCards
            memberships={data.memberships}
            onNotice={(m) => setNotice(m || null)}
            onError={(m) => setError(m || null)}
            onSubmitted={loadData}
          />
        )}

        {data.offers && data.offers.length > 0 && (
          <section className="rounded-3xl border border-amber-300/80 bg-gradient-to-r from-amber-50 to-orange-50/70 p-6 space-y-3">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-amber-950">
              <Sparkles className="h-4 w-4 text-[#FF385C]" />
              Special Offers from {data.library.name}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {data.offers.map((off) => (
                <div
                  key={off.inboxId}
                  className="rounded-2xl border border-dashed border-amber-400 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm text-slate-900">{off.title}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-xs font-extrabold text-[#E31C5F]">
                      <Tag className="h-3 w-3" />
                      {off.discountType === "PERCENTAGE"
                        ? `${off.discountValue}% OFF`
                        : `₹${Math.round(off.discountValue / 100)} OFF`}
                    </span>
                  </div>
                  {off.description && <p className="mt-1 text-xs text-slate-600">{off.description}</p>}
                  <div className="mt-2 text-[11px] text-slate-500">
                    {off.promoCode ? (
                      <>
                        Promo Code:{" "}
                        <strong className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-slate-900">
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

        {/* Section 8: Student Payment & Cash Verification Hub */}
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

        <section className="rounded-3xl border border-slate-200 bg-white p-6 airbnb-card-shadow">
          <h2 className="text-base font-extrabold text-slate-900">My Extension Requests</h2>
          {data.extensionRequests.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No extension requests submitted yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Days / Target Date</th>
                    <th className="px-3 py-2.5">Reason</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Admin Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.extensionRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2.5 text-xs font-bold">
                        {r.requestType === "MEMBERSHIP_EXTEND"
                          ? "Membership Validity"
                          : "Renewal Grace"}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {r.requestedDays ? `${r.requestedDays} days` : ""}{" "}
                        {r.requestedUntilDate ? `→ ${r.requestedUntilDate}` : ""}
                      </td>
                      <td className="px-3 py-2.5 text-xs">{r.reason}</td>
                      <td className="px-3 py-2.5 text-xs">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-bold ${
                            r.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : r.status === "DENIED"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">{r.adminNote || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 airbnb-card-shadow">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <FileText className="h-4 w-4 text-slate-500" />
            My Private Documents &amp; Accepted Terms
          </h2>
          <div className="mt-3 flex flex-wrap gap-3 text-xs">
            {data.student.hasPhoto && (
              <a
                href={`/api/students/${data.student.id}/documents?type=photo`}
                target="_blank"
                className="rounded-full border border-slate-300 px-4 py-1.5 font-bold text-slate-800 hover:bg-slate-50"
              >
                View My Photo
              </a>
            )}
            {data.student.hasAadhaarDoc && (
              <a
                href={`/api/students/${data.student.id}/documents?type=aadhaar`}
                target="_blank"
                className="rounded-full border border-slate-300 px-4 py-1.5 font-bold text-slate-800 hover:bg-slate-50"
              >
                View My Aadhaar Document
              </a>
            )}
          </div>
          <pre className="mt-4 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 font-sans text-xs text-slate-600 leading-relaxed">
            {data.library.termsAndConditions}
          </pre>
        </section>
      </main>
    </div>
  );
}
