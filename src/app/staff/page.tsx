"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Building2,
  CheckCircle2,
  IndianRupee,
  LogOut,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { EnquiriesPanel } from "@/components/admin/EnquiriesPanel";
import { CashCollectionPanel } from "@/components/admin/CashCollectionPanel";
import { LivingLibrary3DBackground } from "@/components/owner/LivingLibrary3DBackground";
import { AppToast, DashboardSkeleton } from "@/components/ui/DesignSystem";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

type StaffTabId = "overview" | "students" | "enquiries" | "payments";

interface StaffUser {
  id: string;
  fullName: string;
  roleCodes: string[];
  permissions: string[];
  isOrgOwner: boolean;
  allowedBranchIds: string[];
}

interface BranchRow {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string;
}

interface BranchReport {
  seats: { total: number; occupied: number; available: number; occupancyPct: number };
  students: { active: number; total: number };
  memberships: { expiredCount: number; upcomingRenewals7d: number; pendingDuesPaise: number };
  finance: { dailyCollectionPaise: number; monthlyRevenuePaise: number };
}

export default function StaffWorkbenchPage() {
  const router = useRouter();
  const isNativeApp = useIsNativeApp();
  const [loadingInit, setLoadingInit] = useState(true);
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [user, setUser] = useState<StaffUser | null>(null);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [branchId, setBranchId] = useState("");
  const [tab, setTab] = useState<StaffTabId>("students");

  const [report, setReport] = useState<BranchReport | null>(null);
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState<
    Array<{
      id: string;
      studentCode: string;
      fullName: string;
      mobileE164: string;
      assignedSeatNumber: string | null;
    }>
  >([]);
  const [payments, setPayments] = useState<
    Array<{
      payment: { id: string; amountPaise: number; paymentMethod: string; paidAt: string };
      studentName: string;
      receiptNumber: string | null;
    }>
  >([]);

  const [payStudentId, setPayStudentId] = useState("");
  const [payAmountRupees, setPayAmountRupees] = useState("1000");
  const [payMethod, setPayMethod] = useState("CASH");

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const formatMoney = (paise: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(paise / 100);

  const hasPerm = useCallback(
    (perm: string) => Boolean(user?.permissions.includes(perm)),
    [user]
  );

  useEffect(() => {
    async function init() {
      try {
        const [meRes, bRes] = await Promise.all([
          fetch("/api/organizations/current"),
          fetch("/api/branches"),
        ]);
        if (meRes.status === 401) {
          router.push("/login");
          return;
        }
        const [meJson, bJson] = await Promise.all([meRes.json(), bRes.json()]);
        if (meJson.success) {
          if (meJson.data.currentUser?.isOrgOwner) {
            router.replace("/app");
            return;
          }
          const cu: StaffUser = meJson.data.currentUser;
          setUser(cu);
          setOrgName(meJson.data.organization?.name || "");
          setOrgSlug(meJson.data.organization?.slug || "");
          if (typeof window !== "undefined") {
            const sp = new URLSearchParams(window.location.search);
            const urlTab = sp.get("tab") as StaffTabId | null;
            if (sp.get("studentAdded") === "1") {
              setNotice("Student registered and added successfully!");
            }
            if (urlTab) {
              setTab(urlTab);
            } else if (cu.permissions.includes("reports:branch")) {
              setTab("overview");
            } else {
              setTab("students");
            }
          } else if (cu.permissions.includes("reports:branch")) {
            setTab("overview");
          } else {
            setTab("students");
          }
        }
        if (bJson.success && bJson.data.branches.length > 0) {
          setBranches(bJson.data.branches);
          setBranchId(bJson.data.branches[0].id);
        }
      } finally {
        setLoadingInit(false);
      }
    }
    init();
  }, [router]);

  const loadBranchData = useCallback(async () => {
    if (!branchId || !user) return;
    const tasks: Array<Promise<void>> = [];

    if (hasPerm("reports:branch")) {
      tasks.push(
        fetch(`/api/reports/branch?branchId=${branchId}`)
          .then((r) => r.json())
          .then((j) => {
            if (j.success) setReport(j.data.report);
          })
      );
    }
    if (hasPerm("students:read")) {
      tasks.push(
        fetch(`/api/students?branchId=${branchId}&q=${encodeURIComponent(query)}`)
          .then((r) => r.json())
          .then((j) => {
            if (j.success) setStudents(j.data.students);
          })
      );
    }
    if (hasPerm("payments:read")) {
      tasks.push(
        fetch(`/api/payments?branchId=${branchId}`)
          .then((r) => r.json())
          .then((j) => {
            if (j.success) setPayments(j.data.payments);
          })
      );
    }
    await Promise.all(tasks);
  }, [branchId, user, query, hasPerm]);

  useEffect(() => {
    loadBranchData();
  }, [loadBranchData]);

  async function handleCheckIn(studentId: string) {
    setErrorMsg(null);
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId, studentId }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message || "Check-in failed");
    setNotice("Student checked in.");
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId,
        studentId: payStudentId,
        amountPaise: Math.round(Number(payAmountRupees) * 100),
        paymentMethod: payMethod,
        language: "en",
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message || "Payment recording failed");
    setNotice(`Payment recorded. Receipt ${j.data.receipt?.receiptNumber || ""} issued.`);
    setPayStudentId("");
    loadBranchData();
  }

  const activeBranch = branches.find((b) => b.id === branchId);

  const visibleTabs: Array<{ id: StaffTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [];
  if (hasPerm("reports:branch")) {
    visibleTabs.push({ id: "overview", label: "Library Overview", icon: TrendingUp });
  }
  if (hasPerm("students:read")) {
    visibleTabs.push({ id: "students", label: "Students & Check-In", icon: Users });
  }
  if (hasPerm("students:write")) {
    visibleTabs.push({ id: "enquiries", label: "Enquiries", icon: UserCheck });
  }
  if (hasPerm("payments:read")) {
    visibleTabs.push({ id: "payments", label: "Cash & Payments", icon: Banknote });
  }

  return (
    <div
      className={`min-h-dvh relative overflow-x-clip ${
        isNativeApp
          ? "bg-[#F7F8FA] text-[#111827] pb-[calc(88px+env(safe-area-inset-bottom))]"
          : "living-workspace pb-20 md:pb-8"
      }`}
    >
      {!isNativeApp && <LivingLibrary3DBackground />}
      <header
        className={`relative z-10 border-b border-[#E6E9F0] bg-white/95 backdrop-blur-xl px-4 sm:px-6 pb-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_6px_22px_-16px_rgba(17,24,39,0.1)] ${
          isNativeApp ? "pt-[max(12px,env(safe-area-inset-top))]" : "pt-4"
        }`}
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {isNativeApp && (
            <Link
              href="/m"
              className="md:hidden inline-flex h-9 items-center rounded-xl border border-[#E6E9F0] bg-[#F7F8FA] px-2.5 text-[11px] font-bold text-[#365CFF]"
            >
              App Home
            </Link>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/chapteratoz/icon-only.svg"
            alt="ChapterAtoZ logo"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-xl bg-white/90 p-0.5 border border-[#E6E9F0]"
          />
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-extrabold text-[#202B50] truncate">
              Chapter<span className="text-[#365CFF]">AtoZ</span> ·{" "}
              {orgName || "Libraries"} — Staff Desk
            </div>
            <div className="text-xs text-[#6B7280] flex items-center gap-1.5 truncate">
              <ShieldCheck className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
              <span className="truncate">
                {user ? `${user.fullName} (${user.roleCodes.join(", ")})` : "Loading desk..."}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {branches.length === 1 && activeBranch ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#78B7DE]/45 bg-[#E6EFF9] px-3.5 py-1.5 text-xs font-bold text-[#34445D]">
              <Building2 className="h-3.5 w-3.5 text-[#315CDB]" />
              Assigned Library: {activeBranch.name} ({activeBranch.code})
            </span>
          ) : branches.length > 1 ? (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              aria-label="Select assigned library"
              className="rounded-xl border border-[#34445D]/15 bg-[#FFFEFA] px-3 py-1.5 text-sm font-semibold text-[#34445D]"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              router.push("/login");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D75A68]/30 bg-[#D75A68]/10 px-3 py-1.5 text-xs font-bold text-[#D75A68] hover:bg-[#D75A68]/18 transition"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="living-workspace-content relative z-10 mx-auto max-w-7xl p-4 sm:p-6 space-y-5">
        <AppToast message={notice} tone="success" onDismiss={() => setNotice(null)} />
        <AppToast message={errorMsg} tone="error" onDismiss={() => setErrorMsg(null)} />

        {loadingInit ? (
          <DashboardSkeleton />
        ) : branches.length === 0 ? (
          <div className="card-3d border border-amber-200 bg-amber-50 p-8 text-center">
            <h2 className="font-heading text-lg font-extrabold text-amber-950">
              No Library Branch Assigned
            </h2>
            <p className="mt-2 text-sm text-amber-800">
              Your account is not assigned to any library branch yet. Please ask your library owner to assign you to a library under Staff &amp; Roles.
            </p>
          </div>
        ) : (
          <>
            {visibleTabs.length > 0 && (
              <div className="hidden md:flex flex-wrap gap-2">
                {visibleTabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setErrorMsg(null);
                      setTab(item.id);
                    }}
                    className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold transition ${
                      tab === item.id
                        ? "bg-[#365CFF] text-white shadow-[0_8px_18px_-8px_rgba(54,92,255,0.5)]"
                        : "border border-[#E6E9F0] bg-white text-[#374151] hover:bg-[#F7F8FA]"
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {tab === "overview" && report && (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
                <div className="card-3d card-3d-emerald border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-emerald-800">
                        Today&apos;s Collection
                      </div>
                      <div className="mt-2 text-3xl font-extrabold text-slate-900">
                        {formatMoney(report.finance.dailyCollectionPaise)}
                      </div>
                    </div>
                    <div className="icon-3d flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <IndianRupee className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="card-3d card-3d-blue border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-blue-800">
                        Monthly Collection
                      </div>
                      <div className="mt-2 text-3xl font-extrabold text-slate-900">
                        {formatMoney(report.finance.monthlyRevenuePaise)}
                      </div>
                    </div>
                    <div className="icon-3d flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                      <TrendingUp className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="card-3d border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-slate-500">
                        Vacant Seats
                      </div>
                      <div className="mt-2 text-3xl font-extrabold text-emerald-700">
                        {report.seats.available}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Occupied: {report.seats.occupied} / {report.seats.total} ({report.seats.occupancyPct}%)
                      </div>
                    </div>
                    <div className="icon-3d flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A6A1] text-white">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                <div className="card-3d border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-slate-500">
                        Active Students
                      </div>
                      <div className="mt-2 text-3xl font-extrabold text-[#142B49]">
                        {report.students.active}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Total registered: {report.students.total}
                      </div>
                    </div>
                    <div className="icon-3d flex h-10 w-10 items-center justify-center rounded-xl bg-[#142B49] text-white">
                      <Users className="h-5 w-5" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "students" && (
              <div className="space-y-6">
                {hasPerm("students:write") && (
                  <div className="rounded-3xl border border-[#E6E9F0] bg-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-[0_10px_28px_-16px_rgba(17,24,39,0.1)]">
                    <div>
                      <h2 className="text-base font-extrabold text-[#111827]">
                        Join {orgName || "Library"}
                      </h2>
                      <p className="mt-1 text-xs text-[#6B7280]">
                        Open the full admission form for{" "}
                        <strong>{activeBranch?.name || "selected branch"}</strong> so you can add all
                        student details, study shift (Full Time Reserved / Half Time Non-Reserved), photo, and optional KYC.
                      </p>
                    </div>
                    {orgSlug && (
                      <button
                        type="button"
                        onClick={() => {
                          const q = new URLSearchParams();
                          if (branchId) q.set("branchId", branchId);
                          q.set("staffMode", "1");
                          q.set("returnTo", "/staff?tab=students");
                          router.push(`/libraries/${orgSlug}/join?${q.toString()}`);
                        }}
                        className="inline-flex items-center gap-2 rounded-2xl bg-[#365CFF] px-5 py-2.5 text-sm font-bold text-white shadow-[0_10px_20px_-8px_rgba(54,92,255,0.5)] hover:bg-[#2a4de0] active:scale-[0.98] transition"
                      >
                        <Users className="h-4 w-4" />
                        Join {orgName || "Library"} →
                      </button>
                    )}
                  </div>
                )}

                <section className="card-3d border border-slate-200 bg-white p-5">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Search className="h-4 w-4 text-slate-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Quick Student Lookup (Name, Code, Mobile, Seat)..."
                      className="w-full text-sm outline-none"
                    />
                  </div>
                  <div className="mt-4 divide-y divide-slate-100">
                    {students.length === 0 ? (
                      <p className="py-4 text-xs text-slate-500">No students found in this library.</p>
                    ) : (
                      students.map((s) => (
                        <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                          <div>
                            <span className="font-semibold text-slate-900">{s.fullName}</span>{" "}
                            <span className="text-xs text-slate-500">
                              ({s.studentCode}) • {s.mobileE164}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs font-medium text-slate-600">
                              Seat: {s.assignedSeatNumber || "None"}
                            </span>
                            {hasPerm("attendance:write") && (
                              <button
                                type="button"
                                onClick={() => handleCheckIn(s.id)}
                                className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                              >
                                Check-In
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}

            {tab === "enquiries" && hasPerm("students:write") && (
              <EnquiriesPanel
                branches={branches}
                librarySlug={orgSlug}
                libraryName={orgName}
                onProceedToAdmission={(enq) => {
                  if (orgSlug) {
                    const q = new URLSearchParams();
                    q.set("branchId", enq.branchId);
                    q.set("name", enq.fullName);
                    q.set("mobile", enq.mobileE164.replace(/^\+91/, ""));
                    q.set("shift", enq.preferredShift || "FULL_TIME");
                    q.set("enquiryId", enq.id);
                    q.set("staffMode", "1");
                    q.set("returnTo", "/staff?tab=students");
                    router.push(`/libraries/${orgSlug}/join?${q.toString()}`);
                  } else {
                    setTab("students");
                  }
                }}
                onNotice={(msg) => setNotice(msg || null)}
                onError={(msg) => setErrorMsg(msg || null)}
              />
            )}

            {tab === "payments" && hasPerm("payments:read") && (
              <div className="space-y-6">
                <CashCollectionPanel
                  branches={branches}
                  selectedBranchId={branchId}
                  formatMoney={formatMoney}
                  onNotice={(msg) => setNotice(msg || null)}
                  onError={(msg) => setErrorMsg(msg || null)}
                  onRefreshParent={loadBranchData}
                />

                {hasPerm("payments:write") && (
                  <form
                    onSubmit={handleRecordPayment}
                    className="card-3d border border-slate-200 bg-white p-5 space-y-3"
                  >
                    <h2 className="text-base font-bold text-[#142B49]">
                      Record Payment ({activeBranch?.name})
                    </h2>
                    <div className="flex flex-wrap gap-3">
                      <select
                        required
                        value={payStudentId}
                        onChange={(e) => setPayStudentId(e.target.value)}
                        className="flex-1 min-w-44 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select Student...</option>
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.studentCode})
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="number"
                        min={1}
                        value={payAmountRupees}
                        onChange={(e) => setPayAmountRupees(e.target.value)}
                        placeholder="Amount (₹)"
                        className="w-32 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI_MANUAL">UPI (Manual)</option>
                        <option value="BANK_TRANSFER">Bank Transfer</option>
                      </select>
                      <button
                        type="submit"
                        className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
                      >
                        Record Payment
                      </button>
                    </div>
                  </form>
                )}

                <div className="card-3d border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-bold text-[#142B49]">
                    Recent Payments ({activeBranch?.name})
                  </h2>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2">Receipt</th>
                          <th className="px-4 py-2">Student</th>
                          <th className="px-4 py-2">Method</th>
                          <th className="px-4 py-2">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {payments.map((p) => (
                          <tr key={p.payment.id}>
                            <td className="px-4 py-2 font-mono text-xs">{p.receiptNumber || "—"}</td>
                            <td className="px-4 py-2 font-medium">{p.studentName}</td>
                            <td className="px-4 py-2">{p.payment.paymentMethod}</td>
                            <td className="px-4 py-2 font-bold text-emerald-700">
                              {formatMoney(p.payment.amountPaise)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Staff Operational Bottom Tab Bar */}
      {visibleTabs.length > 0 && (
        <nav
          aria-label="Staff mobile navigation"
          className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-[#E6E9F0] bg-white/95 backdrop-blur-2xl px-2 pt-1.5 pb-[max(10px,env(safe-area-inset-bottom))] shadow-[0_-10px_28px_-14px_rgba(17,24,39,0.14)]"
        >
          <div className="mx-auto flex max-w-md items-center justify-around gap-1">
            {visibleTabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setErrorMsg(null);
                    setTab(item.id);
                  }}
                  className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-1 transition active:scale-95 ${
                    active ? "text-[#365CFF]" : "text-[#6B7280]"
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full ${
                      active ? "bg-[#EEF2FF] text-[#365CFF]" : ""
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                  </span>
                  <span className={`text-[10px] truncate max-w-[74px] ${active ? "font-bold" : "font-medium"}`}>
                    {item.label.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
