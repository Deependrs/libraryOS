"use client";

import { useState } from "react";
import { Banknote, CreditCard, Download, IndianRupee, Lock } from "lucide-react";

interface MembershipRow {
  id: string;
  planNameSnapshot: string;
  endDate: string;
  netPayablePaise: number;
  amountPaidPaise: number;
  paymentStatus: string;
  daysRemaining: number;
}

interface PaymentRow {
  id: string;
  amountPaise: number;
  paymentMethod: string;
  status: string;
  paidAt: string;
  receiptNumber: string | null;
}

interface CashRequestRow {
  id: string;
  paymentCode: string;
  amountPaise: number;
  collectionMethod: "BRANCH_MANAGER" | "DROP_BOX" | "CASH_ACCEPTOR";
  status: string;
}

interface Props {
  libraryName: string;
  primaryMembership?: MembershipRow;
  outstandingPaise: number;
  nextPaymentDueDate: string | null;
  lastPayment: {
    amountPaise: number;
    paymentMethod: string;
  } | null;
  cashRequests: CashRequestRow[];
  payments: PaymentRow[];
  pendingSeatIdParam: string | null;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onUpdated: () => void;
}

export function StudentMonthlyBillingCard({
  libraryName,
  primaryMembership,
  outstandingPaise,
  nextPaymentDueDate,
  lastPayment,
  cashRequests,
  payments,
  pendingSeatIdParam,
  onNotice,
  onError,
  onUpdated,
}: Props) {
  const [showPayPanel, setShowPayPanel] = useState(false);
  const [payProvider, setPayProvider] = useState<"RAZORPAY" | "CASHFREE" | "CASH">("CASH");
  const [cashMethod, setCashMethod] = useState<"BRANCH_MANAGER" | "DROP_BOX">("BRANCH_MANAGER");
  const [envelopeNote, setEnvelopeNote] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  const activeCashReq = cashRequests.find((c) =>
    ["CASH_PENDING", "CASH_SUBMITTED", "CASH_UNDER_VERIFICATION"].includes(c.status)
  );

  // Lock Pay Now while fee is PAID and > 2 days remain before due/last date; unlock automatically <= 2 days before due date or if unpaid
  const canPayNow = Boolean(
    primaryMembership &&
      (outstandingPaise > 0 ||
        primaryMembership.paymentStatus !== "PAID" ||
        primaryMembership.daysRemaining <= 2)
  );

  async function handleStartPayment() {
    if (!primaryMembership || !canPayNow) return;
    onError("");
    onNotice("");
    setPayBusy(true);
    try {
      if (payProvider === "CASH") {
        const res = await fetch("/api/student/payments/cash-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            membershipId: primaryMembership.id,
            collectionMethod: cashMethod,
            seatId: pendingSeatIdParam,
            envelopeNote: envelopeNote || undefined,
          }),
        });
        const j = await res.json();
        if (!j.success) throw new Error(j.error?.message || "Failed to create cash request");
        onNotice(
          `Cash Payment ID generated: ${j.data.cashRequest.paymentCode} (₹${Math.round(
            j.data.cashRequest.amountPaise / 100
          )}). Status: Pending Cash Verification.`
        );
        setShowPayPanel(false);
        onUpdated();
        return;
      }

      const res = await fetch("/api/student/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          membershipId: primaryMembership.id,
          provider: payProvider,
          seatId: pendingSeatIdParam,
        }),
      });
      const j = await res.json();
      if (!j.success) throw new Error(j.error?.message || "Could not create online payment order");

      if (payProvider === "RAZORPAY") {
        const win = window as unknown as {
          Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
        };
        if (!win.Razorpay) {
          await new Promise<void>((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://checkout.razorpay.com/v1/checkout.js";
            s.onload = () => resolve();
            s.onerror = () => reject(new Error("Failed to load Razorpay checkout SDK"));
            document.body.appendChild(s);
          });
        }
        const Rzp = (
          window as unknown as { Razorpay: new (opts: Record<string, unknown>) => { open: () => void } }
        ).Razorpay;
        const rzp = new Rzp({
          key: j.data.keyId,
          amount: j.data.amountPaise,
          currency: "INR",
          name: libraryName || "LibraryOS",
          description: `${primaryMembership.planNameSnapshot} (Manual Monthly Payment)`,
          order_id: j.data.gatewayOrderId,
          prefill: {
            name: j.data.studentName,
            email: j.data.studentEmail || undefined,
            contact: j.data.studentMobile,
          },
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            const vRes = await fetch("/api/student/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                provider: "RAZORPAY",
                gatewayOrderId: resp.razorpay_order_id,
                gatewayPaymentId: resp.razorpay_payment_id,
                gatewaySignature: resp.razorpay_signature,
              }),
            });
            const vJson = await vRes.json();
            if (!vJson.success) {
              onError(vJson.error?.message || "Payment verification failed");
            } else {
              onNotice("Online payment verified! Membership activated & receipt generated.");
              setShowPayPanel(false);
              onUpdated();
            }
          },
        });
        rzp.open();
      } else {
        onNotice(
          `Cashfree Order ${j.data.gatewayOrderId} created (Session ID: ${j.data.paymentSessionId}). Complete payment & verify.`
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setPayBusy(false);
    }
  }

  async function handleMarkEnvelopeDropped(cashRequestId: string) {
    onError("");
    const res = await fetch("/api/student/payments/cash-request", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cashRequestId }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Update failed");
    onNotice("Marked cash envelope as submitted in Drop Box. Awaiting physical verification.");
    onUpdated();
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 airbnb-card-shadow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <IndianRupee className="h-4 w-4 text-[#FF385C]" />
            Monthly Payment &amp; Dues (Manual Monthly Billing — No AutoPay)
          </h2>
          <p className="text-xs text-slate-500">
            Due Date: <strong>{nextPaymentDueDate || "—"}</strong> • Last Payment:{" "}
            <strong>
              {lastPayment
                ? `₹${Math.round(lastPayment.amountPaise / 100)} (${lastPayment.paymentMethod})`
                : "None yet"}
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase text-slate-500">Outstanding</div>
            <div
              className={`text-lg font-extrabold ${
                outstandingPaise > 0 ? "text-rose-600" : "text-emerald-700"
              }`}
            >
              ₹{Math.round(outstandingPaise / 100)}
            </div>
          </div>

          {primaryMembership && (
            <button
              type="button"
              disabled={!canPayNow}
              onClick={() => canPayNow && setShowPayPanel((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition ${
                canPayNow
                  ? "bg-gradient-to-r from-[#FF385C] to-[#E61E4D] text-white shadow-sm hover:opacity-95"
                  : "bg-slate-200 text-slate-500 cursor-not-allowed"
              }`}
            >
              {!canPayNow && <Lock className="h-3.5 w-3.5" />}
              {!canPayNow
                ? "Paid (Pay Now Locked)"
                : outstandingPaise > 0
                  ? "PAY NOW"
                  : "PAY NOW (RENEW)"}
            </button>
          )}
        </div>
      </div>

      {primaryMembership && !canPayNow && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          Your monthly fee is paid. <strong>Pay Now</strong> unlocks automatically 2 days before your due date ({primaryMembership.endDate}).
        </div>
      )}

      {activeCashReq && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <div>
            <span className="font-extrabold">
              ID: <span className="font-mono">{activeCashReq.paymentCode}</span> • ₹
              {Math.round(activeCashReq.amountPaise / 100)}
            </span>{" "}
            • {activeCashReq.status.replace(/_/g, " ")}
          </div>
          {activeCashReq.collectionMethod === "DROP_BOX" &&
            activeCashReq.status === "CASH_PENDING" && (
              <button
                type="button"
                onClick={() => handleMarkEnvelopeDropped(activeCashReq.id)}
                className="rounded-full bg-slate-900 px-3 py-1 text-[11px] font-bold text-white"
              >
                Mark Envelope Dropped
              </button>
            )}
        </div>
      )}

      {showPayPanel && canPayNow && primaryMembership && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
          <div className="grid gap-2 sm:grid-cols-3 text-xs">
            <button
              type="button"
              onClick={() => setPayProvider("CASH")}
              className={`flex items-center gap-1.5 rounded-xl border p-2.5 text-left font-bold ${
                payProvider === "CASH"
                  ? "border-[#FF385C] bg-white ring-1 ring-[#FF385C]"
                  : "border-slate-200 bg-white"
              }`}
            >
              <Banknote className="h-4 w-4 text-emerald-700" /> Cash
            </button>
            <button
              type="button"
              onClick={() => setPayProvider("RAZORPAY")}
              className={`flex items-center gap-1.5 rounded-xl border p-2.5 text-left font-bold ${
                payProvider === "RAZORPAY"
                  ? "border-[#FF385C] bg-white ring-1 ring-[#FF385C]"
                  : "border-slate-200 bg-white"
              }`}
            >
              <CreditCard className="h-4 w-4 text-blue-700" /> Razorpay UPI/Card
            </button>
            <button
              type="button"
              onClick={() => setPayProvider("CASHFREE")}
              className={`flex items-center gap-1.5 rounded-xl border p-2.5 text-left font-bold ${
                payProvider === "CASHFREE"
                  ? "border-[#FF385C] bg-white ring-1 ring-[#FF385C]"
                  : "border-slate-200 bg-white"
              }`}
            >
              <CreditCard className="h-4 w-4 text-indigo-700" /> Cashfree
            </button>
          </div>

          {payProvider === "CASH" && (
            <div className="grid gap-2 sm:grid-cols-2 text-xs">
              <select
                value={cashMethod}
                onChange={(e) => setCashMethod(e.target.value as "BRANCH_MANAGER" | "DROP_BOX")}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="BRANCH_MANAGER">A. Branch Manager Collection</option>
                <option value="DROP_BOX">B. Secure Cash Drop Box</option>
              </select>
              <input
                value={envelopeNote}
                onChange={(e) => setEnvelopeNote(e.target.value)}
                placeholder="Optional note..."
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Payable: ₹
              {Math.round(
                (outstandingPaise > 0 ? outstandingPaise : primaryMembership.netPayablePaise) / 100
              )}
            </span>
            <button
              type="button"
              disabled={payBusy}
              onClick={handleStartPayment}
              className="rounded-full bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {payBusy
                ? "Processing..."
                : payProvider === "CASH"
                  ? "Generate Cash Payment ID"
                  : `Proceed to ${payProvider}`}
            </button>
          </div>
        </div>
      )}

      <div>
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
          Payment History
        </h3>
        {payments.length === 0 ? (
          <p className="text-xs text-slate-500">No verified payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Receipt</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Method</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-mono font-bold">
                      {p.receiptNumber || p.id.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2 font-bold">₹{Math.round(p.amountPaise / 100)}</td>
                    <td className="px-3 py-2">{p.paymentMethod}</td>
                    <td className="px-3 py-2">{new Date(p.paidAt).toISOString().slice(0, 10)}</td>
                    <td className="px-3 py-2 font-bold text-emerald-700">{p.status}</td>
                    <td className="px-3 py-2 space-x-2">
                      <a
                        href={`/api/student/payments/${p.id}/receipt?format=pdf&lang=en`}
                        target="_blank"
                        className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                      >
                        <Download className="h-3 w-3" /> EN
                      </a>
                      <a
                        href={`/api/student/payments/${p.id}/receipt?format=pdf&lang=hi`}
                        target="_blank"
                        className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                      >
                        <Download className="h-3 w-3" /> HI
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
