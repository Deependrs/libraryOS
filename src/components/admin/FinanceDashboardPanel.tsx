"use client";

import { useCallback, useEffect, useState } from "react";
import { PhoneCall, AlertTriangle, Settings, MessageSquare, UserMinus } from "lucide-react";
import { buildDueWhatsappLink } from "@/lib/whatsapp-link";

export interface OverdueMemberRow {
  membershipId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  studentMobile: string;
  branchName: string;
  planName: string;
  endDate: string;
  daysOverdue: number;
  duePaise: number;
  paymentStatus: string;
  whatsappSent: boolean;
  whatsappTemplate: string | null;
  whatsappStatus: string | null;
}

interface Props {
  branches: Array<{ id: string; name: string; code: string }>;
  libraryName?: string;
  canVacateOverdue?: boolean;
  formatMoney: (paise: number) => string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onRefreshParent?: () => void;
}

export function FinanceDashboardPanel({
  branches,
  libraryName,
  canVacateOverdue = true,
  formatMoney,
  onNotice,
  onError,
  onRefreshParent,
}: Props) {
  const [vacatingStudentId, setVacatingStudentId] = useState<string | null>(null);
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("");
  const [fromFilter, setFromFilter] = useState<string>("");
  const [toFilter, setToFilter] = useState<string>("");
  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [subView, setSubView] = useState<"ALL_PAYMENTS" | "OVERDUE" | "DUES" | "ORDERS" | "REFUNDS" | "FEES">(
    "ALL_PAYMENTS"
  );

  const [summary, setSummary] = useState<{
    grossCollectionPaise: number;
    onlineCollectionPaise: number;
    cashCollectionPaise: number;
    gatewayChargesPaise: number;
    gatewayGstPaise: number;
    refundAmountPaise: number;
    netSettlementPaise: number;
    outstandingDuesPaise: number;
    pendingCashPaise: number;
    overdueCount: number;
  } | null>(null);
  const [branchWiseRevenue, setBranchWiseRevenue] = useState<
    Array<{
      branchId: string;
      branchName: string;
      grossPaise: number;
      onlinePaise: number;
      cashPaise: number;
      netSettlementPaise: number;
      outstandingDuesPaise: number;
    }>
  >([]);
  const [payments, setPayments] = useState<
    Array<{
      id: string;
      receiptNumber: string | null;
      studentName: string;
      studentCode: string;
      studentMobile: string;
      branchName: string;
      amountPaise: number;
      gatewayFeePaise: number;
      gatewayGstPaise: number;
      netSettlementPaise: number;
      paymentMethod: string;
      verificationSource: string;
      status: string;
      paidAt: string;
    }>
  >([]);
  const [overdueMemberships, setOverdueMemberships] = useState<OverdueMemberRow[]>([]);
  const [monthlyDues, setMonthlyDues] = useState<
    Array<{
      membershipId: string;
      studentName: string;
      studentCode: string;
      studentMobile: string;
      branchName: string;
      planName: string;
      endDate: string;
      duePaise: number;
    }>
  >([]);
  const [pendingOrders, setPendingOrders] = useState<
    Array<{ id: string; gatewayOrderId: string; provider: string; studentName: string; amountPaise: number; status: string }>
  >([]);
  const [failedOrders, setFailedOrders] = useState<
    Array<{ id: string; gatewayOrderId: string; provider: string; studentName: string; amountPaise: number; status: string; failureReason: string | null }>
  >([]);
  const [refundsList, setRefundsList] = useState<
    Array<{ id: string; branchName: string; amountPaise: number; reason: string; status: string; createdAt: string }>
  >([]);
  const [feeConfigs, setFeeConfigs] = useState<
    Array<{
      id: string;
      provider: string;
      paymentMethod: string;
      gatewayPctBps: number;
      fixedFeePaise: number;
      gstPctBps: number;
      effectiveFrom: string;
      isActive: boolean;
    }>
  >([]);

  // Merchant fee config form (percentage -> bps, fixed ₹ -> paise, GST % -> bps)
  const [feeProvider, setFeeProvider] = useState<"RAZORPAY" | "CASHFREE" | "CASH">("RAZORPAY");
  const [feeMethod, setFeeMethod] = useState("ALL");
  const [feePct, setFeePct] = useState("2");
  const [feeFixedRupees, setFeeFixedRupees] = useState("0");
  const [feeGstPct, setFeeGstPct] = useState("18");
  const [feeEffective, setFeeEffective] = useState(new Date().toISOString().slice(0, 10));

  const loadFinance = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("branchId", branchFilter);
    if (monthFilter) params.set("month", monthFilter);
    if (fromFilter) params.set("from", fromFilter);
    if (toFilter) params.set("to", toFilter);
    if (methodFilter !== "ALL") params.set("method", methodFilter);
    if (statusFilter !== "ALL") params.set("status", statusFilter);

    const [fRes, cRes] = await Promise.all([
      fetch(`/api/finance/dashboard?${params.toString()}`),
      fetch("/api/finance/fee-configs"),
    ]);
    const [fJ, cJ] = await Promise.all([fRes.json(), cRes.json()]);
    if (fJ.success) {
      setSummary(fJ.data.summary);
      setBranchWiseRevenue(fJ.data.branchWiseRevenue ?? []);
      setPayments(fJ.data.payments ?? []);
      setOverdueMemberships(fJ.data.overdueMemberships ?? []);
      setMonthlyDues(fJ.data.monthlyDues ?? []);
      setPendingOrders(fJ.data.pendingOrders ?? []);
      setFailedOrders(fJ.data.failedOrders ?? []);
      setRefundsList(fJ.data.refunds ?? []);
    }
    if (cJ.success) setFeeConfigs(cJ.data.configs ?? []);
  }, [branchFilter, fromFilter, methodFilter, monthFilter, statusFilter, toFilter]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  async function handleVacateOverdueStudent(studentId: string, studentName: string) {
    if (
      !window.confirm(
        `Vacate seat for ${studentName}? Their profile, payment history, and membership history will remain saved, and only their seat will become free.`
      )
    ) {
      return;
    }
    onError("");
    setVacatingStudentId(studentId);
    try {
      const res = await fetch(`/api/students/${studentId}/vacate`, { method: "POST" });
      const j = await res.json();
      if (!j.success) {
        return onError(j.error?.message || "Failed to vacate overdue student seat");
      }
      onNotice(
        `Seat freed for ${studentName}. Student record and payment history are preserved.`
      );
      await loadFinance();
      onRefreshParent?.();
    } finally {
      setVacatingStudentId(null);
    }
  }

  async function handleSaveFeeConfig(e: React.FormEvent) {
    e.preventDefault();
    onError("");
    const res = await fetch("/api/finance/fee-configs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: feeProvider,
        paymentMethod: feeMethod,
        gatewayPctBps: Math.round(Number(feePct || "0") * 100),
        fixedFeePaise: Math.round(Number(feeFixedRupees || "0") * 100),
        gstPctBps: Math.round(Number(feeGstPct || "0") * 100),
        effectiveFrom: feeEffective,
      }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to save fee agreement");
    onNotice(`Merchant fee configuration saved for ${feeProvider} (${feeMethod}).`);
    loadFinance();
  }

  return (
    <div className="mt-6 space-y-6">
      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Gross Collection</div>
            <div className="mt-1 text-2xl font-extrabold">{formatMoney(summary.grossCollectionPaise)}</div>
            <div className="text-[11px] text-slate-500">
              Online: {formatMoney(summary.onlineCollectionPaise)} • Cash:{" "}
              {formatMoney(summary.cashCollectionPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-xs font-bold text-emerald-900">Net Settlement</div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-950">
              {formatMoney(summary.netSettlementPaise)}
            </div>
            <div className="text-[11px] text-emerald-800">
              Refunds: {formatMoney(summary.refundAmountPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Gateway Charges + GST</div>
            <div className="mt-1 text-2xl font-extrabold">
              {formatMoney(summary.gatewayChargesPaise + summary.gatewayGstPaise)}
            </div>
            <div className="text-[11px] text-slate-500">
              Fee: {formatMoney(summary.gatewayChargesPaise)} • GST: {formatMoney(summary.gatewayGstPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <div className="text-xs font-bold text-rose-900">Outstanding Dues &amp; Overdue</div>
            <div className="mt-1 text-2xl font-extrabold text-rose-950">
              {formatMoney(summary.outstandingDuesPaise)}
            </div>
            <div className="text-[11px] text-rose-800">
              {summary.overdueCount} overdue • Pending Cash: {formatMoney(summary.pendingCashPaise)}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Branch & Finance Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Branches Revenue</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter by month"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <input
            type="date"
            value={fromFilter}
            onChange={(e) => setFromFilter(e.target.value)}
            aria-label="From date"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <input
            type="date"
            value={toFilter}
            onChange={(e) => setToFilter(e.target.value)}
            aria-label="To date"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Methods</option>
            <option value="CASH">Cash Payments</option>
            <option value="ONLINE">Online Payments</option>
            <option value="RAZORPAY">Razorpay</option>
            <option value="CASHFREE">Cashfree</option>
            <option value="UPI_MANUAL">UPI Manual</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLETED">Successful</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
            <option value="REFUNDED">Refunded</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "ALL_PAYMENTS", label: `All Payments (${payments.length})` },
            { id: "OVERDUE", label: `Overdue Call List (${overdueMemberships.length})` },
            { id: "DUES", label: `Monthly Dues (${monthlyDues.length})` },
            { id: "ORDERS", label: `Online Orders (${pendingOrders.length + failedOrders.length})` },
            { id: "REFUNDS", label: `Refunds (${refundsList.length})` },
            { id: "FEES", label: "Gateway Settlements & Fee Config" },
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setSubView(v.id as typeof subView)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                subView === v.id
                  ? "bg-blue-700 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overdue & Due Today Unpaid Renewals + WhatsApp 1-Click + Call + Vacate Seat */}
      {subView === "OVERDUE" && (
        <div className="rounded-xl border border-rose-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Payment Due / Last Date Reached &amp; Overdue List (1-Click WhatsApp, Call &amp; Vacate Seat)
          </div>
          {overdueMemberships.length === 0 ? (
            <p className="text-xs text-slate-500">No due or overdue unpaid renewals right now.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">Branch &amp; Plan</th>
                    <th className="px-3 py-2">Due Date / Status</th>
                    <th className="px-3 py-2">Due Amount</th>
                    <th className="px-3 py-2">WhatsApp Reminder</th>
                    <th className="px-3 py-2">Actions (WhatsApp / Call / Seat)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {overdueMemberships.map((o) => {
                    const waHref = buildDueWhatsappLink({
                      studentName: o.studentName,
                      studentMobile: o.studentMobile,
                      libraryName,
                      branchName: o.branchName,
                      planName: o.planName,
                      endDate: o.endDate,
                      duePaise: o.duePaise,
                    });
                    return (
                      <tr key={o.membershipId}>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">{o.studentName}</div>
                          <div className="text-slate-500">
                            {o.studentCode} • {o.studentMobile}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div>{o.branchName}</div>
                          <div className="text-slate-500">{o.planName}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold">{o.endDate}</div>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              o.daysOverdue === 0
                                ? "bg-amber-100 text-amber-900"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {o.daysOverdue === 0 ? "Due Today (Last Date)" : `${o.daysOverdue} day(s) overdue`}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-extrabold text-rose-700">
                          {formatMoney(o.duePaise)}
                        </td>
                        <td className="px-3 py-2.5">
                          {o.whatsappSent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                              <MessageSquare className="h-3 w-3" />
                              Sent ({o.whatsappTemplate}) • {o.whatsappStatus}
                            </span>
                          ) : (
                            <span className="text-slate-500">Ready for 1-Click WA</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#1fb857]"
                            >
                              <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                            </a>
                            <a
                              href={`tel:${o.studentMobile}`}
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
                            >
                              <PhoneCall className="h-3.5 w-3.5" /> Call
                            </a>
                            {canVacateOverdue && (
                              <button
                                type="button"
                                disabled={vacatingStudentId === o.studentId}
                                onClick={() => handleVacateOverdueStudent(o.studentId, o.studentName)}
                                className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                                title="Free up seat while keeping student data & payment history"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                                {vacatingStudentId === o.studentId ? "Vacating..." : "Vacate Seat"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subView === "ALL_PAYMENTS" && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Receipt</th>
                <th className="px-3 py-3">Student</th>
                <th className="px-3 py-3">Branch</th>
                <th className="px-3 py-3">Method</th>
                <th className="px-3 py-3">Gross</th>
                <th className="px-3 py-3">Fee + GST</th>
                <th className="px-3 py-3">Net Settlement</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2.5 font-mono font-bold">{p.receiptNumber || "—"}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold">{p.studentName}</div>
                    <div className="text-slate-500">{p.studentMobile}</div>
                  </td>
                  <td className="px-3 py-2.5">{p.branchName}</td>
                  <td className="px-3 py-2.5">{p.paymentMethod}</td>
                  <td className="px-3 py-2.5 font-bold">{formatMoney(p.amountPaise)}</td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {formatMoney(p.gatewayFeePaise + p.gatewayGstPaise)}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-emerald-700">
                    {formatMoney(p.netSettlementPaise || p.amountPaise)}
                  </td>
                  <td className="px-3 py-2.5 font-bold">{p.status}</td>
                  <td className="px-3 py-2.5 space-x-2">
                    <a
                      href={`/api/payments/${p.id}/receipt?format=pdf&lang=en`}
                      target="_blank"
                      className="text-blue-700 font-bold hover:underline"
                    >
                      EN
                    </a>
                    <a
                      href={`/api/payments/${p.id}/receipt?format=pdf&lang=hi`}
                      target="_blank"
                      className="text-blue-700 font-bold hover:underline"
                    >
                      HI
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subView === "DUES" && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Branch</th>
                <th className="px-3 py-2.5">Plan &amp; End Date</th>
                <th className="px-3 py-2.5">Due Amount</th>
                <th className="px-3 py-2.5">WhatsApp &amp; Call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {monthlyDues.map((d) => {
                const waHref = buildDueWhatsappLink({
                  studentName: d.studentName,
                  studentMobile: d.studentMobile,
                  libraryName,
                  branchName: d.branchName,
                  planName: d.planName,
                  endDate: d.endDate,
                  duePaise: d.duePaise,
                });
                return (
                  <tr key={d.membershipId}>
                    <td className="px-3 py-2.5 font-semibold">
                      {d.studentName} ({d.studentCode})
                    </td>
                    <td className="px-3 py-2.5">{d.branchName}</td>
                    <td className="px-3 py-2.5">
                      {d.planName} • {d.endDate}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-rose-700">{formatMoney(d.duePaise)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1fb857]"
                        >
                          <MessageSquare className="h-3 w-3" /> WhatsApp
                        </a>
                        <a href={`tel:${d.studentMobile}`} className="font-bold text-emerald-700 hover:underline">
                          Call {d.studentMobile}
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {subView === "ORDERS" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold">Pending &amp; Failed Gateway Orders</h3>
          {[...pendingOrders, ...failedOrders].length === 0 ? (
            <p className="text-slate-500">No pending or failed gateway orders.</p>
          ) : (
            <div className="space-y-2">
              {[...pendingOrders, ...failedOrders].map((o) => (
                <div key={o.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <strong>{o.gatewayOrderId}</strong> ({o.provider}) — {o.studentName}
                  </div>
                  <div>
                    <strong>{formatMoney(o.amountPaise)}</strong> • {o.status}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subView === "REFUNDS" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold">Refunds Log</h3>
          {refundsList.length === 0 ? (
            <p className="text-slate-500">No refunds recorded in this filter period.</p>
          ) : (
            refundsList.map((rf) => (
              <div key={rf.id} className="flex justify-between rounded-lg border p-3">
                <span>
                  {rf.branchName} — {rf.reason}
                </span>
                <span className="font-bold">
                  {formatMoney(rf.amountPaise)} ({rf.status})
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {subView === "FEES" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSaveFeeConfig} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Settings className="h-4 w-4 text-blue-700" />
              Payment Gateway Merchant Fee Agreement (Never Hardcoded)
            </h3>
            <p className="text-xs text-slate-500">
              Configure actual gateway % + fixed fee + GST % per provider &amp; method. Cash defaults to 0% fee.
            </p>
            <div className="grid gap-2 sm:grid-cols-2 text-xs">
              <select
                value={feeProvider}
                onChange={(e) => setFeeProvider(e.target.value as "RAZORPAY" | "CASHFREE" | "CASH")}
                className="rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="RAZORPAY">Razorpay (Primary)</option>
                <option value="CASHFREE">Cashfree (Alternative)</option>
                <option value="CASH">Cash (₹0 Fee)</option>
              </select>
              <select
                value={feeMethod}
                onChange={(e) => setFeeMethod(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="ALL">All Payment Methods</option>
                <option value="UPI">UPI</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="CREDIT_CARD">Credit Card</option>
                <option value="NET_BANKING">Net Banking</option>
              </select>
              <div>
                <label className="block text-[11px] font-semibold">Gateway Fee (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={feePct}
                  onChange={(e) => setFeePct(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">Fixed Fee (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={feeFixedRupees}
                  onChange={(e) => setFeeFixedRupees(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">GST on Gateway Fee (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={feeGstPct}
                  onChange={(e) => setFeeGstPct(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">Effective Date</label>
                <input
                  type="date"
                  value={feeEffective}
                  onChange={(e) => setFeeEffective(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">
              Save Fee Agreement
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">Branch-Wise Revenue &amp; Active Fee Rules</h3>
            {branchWiseRevenue.map((b) => (
              <div key={b.branchId} className="flex justify-between rounded-lg bg-slate-50 p-2.5 border">
                <span className="font-bold">{b.branchName}</span>
                <span>
                  Gross: {formatMoney(b.grossPaise)} • Net: {formatMoney(b.netSettlementPaise)} • Dues:{" "}
                  {formatMoney(b.outstandingDuesPaise)}
                </span>
              </div>
            ))}
            <div className="pt-2 space-y-1.5">
              <div className="font-bold text-slate-700">Configured Merchant Fee Rules:</div>
              {feeConfigs.length === 0 ? (
                <p className="text-slate-500">No custom merchant agreements saved yet (defaults to ₹0).</p>
              ) : (
                feeConfigs.map((fc) => (
                  <div key={fc.id} className="flex justify-between rounded border px-2.5 py-1.5">
                    <span>
                      <strong>{fc.provider}</strong> ({fc.paymentMethod}) • {(fc.gatewayPctBps / 100).toFixed(2)}%
                      + ₹{(fc.fixedFeePaise / 100).toFixed(2)} + {(fc.gstPctBps / 100).toFixed(0)}% GST
                    </span>
                    <span className="text-slate-500">
                      {fc.effectiveFrom} • {fc.isActive ? "ACTIVE" : "OLD"}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
