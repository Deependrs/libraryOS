"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CheckCircle2, Search, XCircle, ShieldAlert } from "lucide-react";

interface CashRequestRow {
  id: string;
  branchId: string;
  branchName: string;
  studentName: string;
  studentCode: string;
  studentMobile: string;
  paymentCode: string;
  amountPaise: number;
  countedAmountPaise: number | null;
  collectionMethod: "BRANCH_MANAGER" | "DROP_BOX" | "CASH_ACCEPTOR";
  status: string;
  envelopeNote: string | null;
  rejectionReason: string | null;
  collectedByName: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

interface Props {
  branches: Array<{ id: string; name: string; code: string }>;
  selectedBranchId: string;
  formatMoney: (paise: number) => string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onRefreshParent: () => void;
}

export function CashCollectionPanel({
  branches,
  selectedBranchId,
  formatMoney,
  onNotice,
  onError,
  onRefreshParent,
}: Props) {
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [q, setQ] = useState("");
  const [requests, setRequests] = useState<CashRequestRow[]>([]);
  const [summary, setSummary] = useState<{
    pendingCashCount: number;
    pendingCashPaise: number;
    pendingVerificationCount: number;
    cashCollectedTodayPaise: number;
    totalCashCollectionPaise: number;
    rejectedCount: number;
  } | null>(null);
  const [branchWise, setBranchWise] = useState<
    Array<{ branchId: string; branchName: string; totalPaise: number; pendingPaise: number }>
  >([]);
  const [reconciliations, setReconciliations] = useState<
    Array<{
      id: string;
      branchName: string;
      reconciliationDate: string;
      expectedPaise: number;
      countedPaise: number;
      variancePaise: number;
    }>
  >([]);
  const [countedInputMap, setCountedInputMap] = useState<Record<string, string>>({});
  const [rejectTarget, setRejectTarget] = useState<CashRequestRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [recCountedRupees, setRecCountedRupees] = useState("");
  const [recNotes, setRecNotes] = useState("");

  // Branch Cash Collection Config
  const [mgrEnabled, setMgrEnabled] = useState(true);
  const [dropBoxEnabled, setDropBoxEnabled] = useState(true);
  const [dualVerifyEnabled, setDualVerifyEnabled] = useState(true);

  const loadCash = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("branchId", branchFilter);
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/cash-requests?${params.toString()}`);
    const j = await res.json();
    if (j.success) {
      setRequests(j.data.requests);
      setSummary(j.data.summary);
      setBranchWise(j.data.branchWise ?? []);
      setReconciliations(j.data.reconciliations ?? []);
    }

    if (selectedBranchId) {
      const sRes = await fetch(`/api/branches/${selectedBranchId}/settings`);
      const sJson = await sRes.json();
      if (sJson.success && sJson.data.branchSettings) {
        const cm = sJson.data.branchSettings.cashCollectionMethods;
        setMgrEnabled(cm?.branchManager ?? true);
        setDropBoxEnabled(cm?.dropBox ?? true);
        setDualVerifyEnabled(sJson.data.branchSettings.dropBoxDualVerify ?? true);
      }
    }
  }, [branchFilter, q, selectedBranchId, statusFilter]);

  useEffect(() => {
    loadCash();
  }, [loadCash]);

  async function handleAction(
    reqRow: CashRequestRow,
    action: "START_VERIFICATION" | "CONFIRM_CASH_RECEIVED"
  ) {
    onError("");
    const countedRupees = countedInputMap[reqRow.id];
    const countedPaise = countedRupees
      ? Math.round(Number(countedRupees) * 100)
      : reqRow.amountPaise;

    const res = await fetch(`/api/cash-requests/${reqRow.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, countedAmountPaise: countedPaise }),
    });
    const j = await res.json();
    if (!j.success) {
      onError(j.error?.message || "Cash verification action failed");
      return;
    }
    onNotice(
      action === "CONFIRM_CASH_RECEIVED"
        ? `Cash verified for ${reqRow.paymentCode}! Receipt generated & membership activated.`
        : `${reqRow.paymentCode} marked Under Verification.`
    );
    loadCash();
    onRefreshParent();
  }

  async function handleConfirmReject(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    const res = await fetch(`/api/cash-requests/${rejectTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REJECT_CASH", rejectionReason: rejectReason }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to reject cash request");
    setRejectTarget(null);
    setRejectReason("");
    onNotice("Cash payment request marked CASH_REJECTED.");
    loadCash();
  }

  async function handleSaveCashConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBranchId) return;
    const res = await fetch(`/api/branches/${selectedBranchId}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cashCollectionMethods: {
          branchManager: mgrEnabled,
          dropBox: dropBoxEnabled,
          cashAcceptor: false,
        },
        dropBoxDualVerify: dualVerifyEnabled,
      }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Could not update cash settings");
    onNotice("Branch cash collection methods saved.");
  }

  async function handleReconcile(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBranchId || !recCountedRupees) return;
    const res = await fetch("/api/cash-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId: selectedBranchId,
        countedPaise: Math.round(Number(recCountedRupees) * 100),
        notes: recNotes,
      }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Reconciliation failed");
    setRecCountedRupees("");
    setRecNotes("");
    onNotice("Daily cash reconciliation recorded.");
    loadCash();
  }

  return (
    <div className="mt-6 space-y-6">
      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="text-xs font-bold text-amber-900">Pending Cash Payments</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {formatMoney(summary.pendingCashPaise)}
            </div>
            <div className="text-xs text-amber-800">{summary.pendingCashCount} waiting</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-xs font-bold text-emerald-900">Cash Collected Today</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {formatMoney(summary.cashCollectedTodayPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-bold text-slate-500">Total Cash Collection</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {formatMoney(summary.totalCashCollectionPaise)}
            </div>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <div className="text-xs font-bold text-blue-900">Pending Verification</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {summary.pendingVerificationCount}
            </div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <div className="text-xs font-bold text-rose-900">Cash Rejected</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{summary.rejectedCount}</div>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Banknote className="h-4 w-4 text-emerald-700" />
              Physical Cash Verification Queue (No Full-Time Receptionist Needed)
            </h2>
            <p className="text-xs text-slate-500">
              Search Payment ID (e.g. CASH-2026-...), count physical cash, and click Confirm Cash Received to
              activate membership &amp; generate receipt.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-1.5">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search Payment ID, Student, Mobile..."
              className="text-sm outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Authorized Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          {[
            "ALL",
            "CASH_PENDING",
            "CASH_SUBMITTED",
            "CASH_UNDER_VERIFICATION",
            "CASH_SUCCESS",
            "CASH_REJECTED",
          ].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                statusFilter === st
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              {st === "ALL" ? "All Statuses" : st.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </div>

      {rejectTarget && (
        <form
          onSubmit={handleConfirmReject}
          className="rounded-xl border border-rose-300 bg-rose-50 p-4 flex flex-wrap items-center gap-3"
        >
          <span className="text-xs font-bold text-rose-900">
            Reject {rejectTarget.paymentCode}:
          </span>
          <input
            required
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason (e.g., short cash count / fake note / wrong envelope)..."
            className="flex-1 min-w-60 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white"
          >
            Confirm Reject
          </button>
          <button
            type="button"
            onClick={() => setRejectTarget(null)}
            className="text-xs text-slate-600"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Cash Requests Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="px-3 py-3">Payment ID</th>
              <th className="px-3 py-3">Student</th>
              <th className="px-3 py-3">Mobile</th>
              <th className="px-3 py-3">Branch</th>
              <th className="px-3 py-3">Amount</th>
              <th className="px-3 py-3">Collection Method</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3">Collected / Verified By</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {requests.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-6 text-center text-slate-500">
                  No cash payment requests found.
                </td>
              </tr>
            ) : (
              requests.map((r) => {
                const isFinal =
                  r.status === "CASH_SUCCESS" ||
                  r.status === "CASH_REJECTED" ||
                  r.status === "CASH_EXPIRED";
                return (
                  <tr key={r.id}>
                    <td className="px-3 py-3 font-mono font-bold text-slate-900">{r.paymentCode}</td>
                    <td className="px-3 py-3 font-semibold">{r.studentName}</td>
                    <td className="px-3 py-3">{r.studentMobile}</td>
                    <td className="px-3 py-3">{r.branchName}</td>
                    <td className="px-3 py-3 font-bold">{formatMoney(r.amountPaise)}</td>
                    <td className="px-3 py-3">
                      {r.collectionMethod}
                      {r.envelopeNote && (
                        <div className="text-[10px] text-slate-500">{r.envelopeNote}</div>
                      )}
                    </td>
                    <td className="px-3 py-3">{new Date(r.createdAt).toISOString().slice(0, 10)}</td>
                    <td className="px-3 py-3">
                      <div>C: {r.collectedByName || "—"}</div>
                      <div>V: {r.verifiedByName || "—"}</div>
                    </td>
                    <td className="px-3 py-3 font-bold">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          r.status === "CASH_SUCCESS"
                            ? "bg-emerald-100 text-emerald-800"
                            : r.status === "CASH_REJECTED"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {!isFinal ? (
                        <div className="flex flex-col gap-1.5">
                          <input
                            type="number"
                            value={countedInputMap[r.id] ?? String(Math.round(r.amountPaise / 100))}
                            onChange={(e) =>
                              setCountedInputMap((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            aria-label={`Counted amount for ${r.paymentCode}`}
                            className="w-24 rounded border border-slate-300 px-2 py-1 text-xs"
                          />
                          <div className="flex flex-wrap gap-1">
                            {r.collectionMethod === "DROP_BOX" &&
                              r.status !== "CASH_UNDER_VERIFICATION" && (
                                <button
                                  type="button"
                                  onClick={() => handleAction(r, "START_VERIFICATION")}
                                  className="rounded bg-blue-600 px-2 py-1 text-[10px] font-bold text-white"
                                >
                                  Count &amp; Verify
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => handleAction(r, "CONFIRM_CASH_RECEIVED")}
                              className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              <CheckCircle2 className="h-3 w-3" /> CONFIRM CASH RECEIVED
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectTarget(r)}
                              className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                            >
                              <XCircle className="h-3 w-3" /> Reject
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {r.rejectionReason ? `Rejected: ${r.rejectionReason}` : "Locked"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Config + Reconciliation */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleSaveCashConfig} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Configurable Cash Collection Methods (Selected Branch)
          </h3>
          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={mgrEnabled} onChange={(e) => setMgrEnabled(e.target.checked)} />
              A. Branch Manager Direct Cash Collection
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={dropBoxEnabled} onChange={(e) => setDropBoxEnabled(e.target.checked)} />
              B. Secure Cash Drop Box (Envelope with Payment ID)
            </label>
            <label className="flex items-center gap-2 font-semibold text-blue-900 cursor-pointer">
              <input type="checkbox" checked={dualVerifyEnabled} onChange={(e) => setDualVerifyEnabled(e.target.checked)} />
              Require Two-Person Verification for Drop Box
            </label>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-[11px] text-slate-600 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-slate-400 shrink-0" />
              C. Automatic Cash Acceptor Machine: Hardware driver slot ready (disabled until physical device configured).
            </div>
          </div>
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">
            Save Cash Settings
          </button>
        </form>

        <form onSubmit={handleReconcile} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Branch Cash Reconciliation</h3>
          <div className="flex flex-wrap gap-2">
            <input
              required
              type="number"
              min={0}
              value={recCountedRupees}
              onChange={(e) => setRecCountedRupees(e.target.value)}
              placeholder="Physical Counted Cash Today (₹)"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
              placeholder="Reconciliation notes..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white">
              Reconcile
            </button>
          </div>
          {branchWise.length > 0 && (
            <div className="text-xs text-slate-600 space-y-1">
              <div className="font-bold text-slate-800">Branch-Wise Cash Summary:</div>
              {branchWise.map((bw) => (
                <div key={bw.branchId} className="flex justify-between">
                  <span>{bw.branchName}</span>
                  <span>
                    Collected: <strong>{formatMoney(bw.totalPaise)}</strong> • Pending:{" "}
                    <strong>{formatMoney(bw.pendingPaise)}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
          {reconciliations.length > 0 && (
            <div className="text-[11px] text-slate-500 pt-1">
              Latest Reconciliation ({reconciliations[0].reconciliationDate}): Expected{" "}
              {formatMoney(reconciliations[0].expectedPaise)}, Counted{" "}
              {formatMoney(reconciliations[0].countedPaise)}, Variance{" "}
              {formatMoney(reconciliations[0].variancePaise)}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
