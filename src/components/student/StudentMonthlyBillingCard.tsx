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
  const [cashMethod] = useState<"BRANCH_MANAGER">("BRANCH_MANAGER");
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
          window as unknown as {
            Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
          }
        ).Razorpay;
        const rzp = new Rzp({
          key: j.data.keyId,
          amount: j.data.amountPaise,
          currency: "INR",
          name: libraryName || "ChapterAtoZ Libraries",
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
      } else if (j.data.paymentSessionId) {
        const cfWin = window as unknown as {
          Cashfree?: (opts: { mode: "sandbox" | "production" }) => {
            checkout: (opts: {
              paymentSessionId: string;
              redirectTarget: "_modal" | "_self";
            }) => Promise<unknown>;
          };
        };
        if (!cfWin.Cashfree) {
          await new Promise<void>((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
            s.onload = () => resolve();
            s.onerror = () => reject(new Error("Failed to load Cashfree checkout SDK"));
            document.body.appendChild(s);
          });
        }
        const CashfreeFn = cfWin.Cashfree;
        if (CashfreeFn) {
          const cf = CashfreeFn({
            mode: j.data.environment === "production" ? "production" : "sandbox",
          });
          await cf.checkout({
            paymentSessionId: j.data.paymentSessionId,
            redirectTarget: "_modal",
          });
          const vRes = await fetch("/api/student/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              provider: "CASHFREE",
              gatewayOrderId: j.data.gatewayOrderId,
            }),
          });
          const vJson = await vRes.json();
          if (!vJson.success) {
            onError(
              vJson.error?.message || "Cashfree verification pending. Please refresh in a moment."
            );
          } else {
            onNotice("Cashfree payment verified! Membership activated & receipt generated.");
            setShowPayPanel(false);
            onUpdated();
          }
        } else {
          onNotice(
            `Cashfree Order ${j.data.gatewayOrderId} created (Session ID: ${j.data.paymentSessionId}). Complete payment & verify.`
          );
        }
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setPayBusy(false);
    }
  }

  return (
    <section className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-5 sm:p-7 space-y-5 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.12)]">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E5E5E2]">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-[#171A23] flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] text-[#365CFF]">
              <IndianRupee className="h-3.5 w-3.5" />
            </span>
            Monthly Payment &amp; Dues (Manual Billing — No AutoPay)
          </h2>
          <p className="text-xs text-[#646A75]">
            Due Date: <strong className="text-[#171A23]">{nextPaymentDueDate || "—"}</strong> • Last
            Payment:{" "}
            <strong className="text-[#171A23]">
              {lastPayment
                ? `₹${Math.round(lastPayment.amountPaise / 100)} (${lastPayment.paymentMethod})`
                : "None yet"}
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-3.5">
          <div className="text-right">
            <div className="font-mono text-[10px] font-bold uppercase text-[#646A75]">
              Outstanding
            </div>
            <div
              className={`text-lg font-extrabold ${
                outstandingPaise > 0 ? "text-[#F18B82]" : "text-[#365CFF]"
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
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                canPayNow
                  ? "bg-[#365CFF] text-white shadow-[0_10px_20px_-6px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0]"
                  : "border border-[#E5E5E2] bg-[#F0F0EE] text-[#8A9099] cursor-not-allowed"
              }`}
            >
              {!canPayNow && <Lock className="h-3.5 w-3.5" />}
              {!canPayNow
                ? "Paid (Locked)"
                : outstandingPaise > 0
                  ? "PAY NOW"
                  : "PAY NOW (RENEW)"}
            </button>
          )}
        </div>
      </div>

      {primaryMembership && !canPayNow && (
        <div className="rounded-2xl border border-[#C9EA45]/60 bg-[#C9EA45]/20 px-4 py-2.5 text-xs font-semibold text-[#171A23]">
          Your monthly fee is paid. <strong>Pay Now</strong> unlocks automatically 2 days before your
          due date ({primaryMembership.endDate}).
        </div>
      )}

      {activeCashReq && (
        <div className="rounded-2xl border border-[#F18B82]/50 bg-[#F7F7F5] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#171A23]">
          <div>
            <span className="font-extrabold">
              ID: <span className="font-mono">{activeCashReq.paymentCode}</span> • ₹
              {Math.round(activeCashReq.amountPaise / 100)}
            </span>{" "}
            • {activeCashReq.status.replace(/_/g, " ")}
          </div>
          <span className="font-semibold text-[#365CFF]">Pay at Branch Desk with Payment ID</span>
        </div>
      )}

      {showPayPanel && canPayNow && primaryMembership && (
        <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-3.5">
          <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
            <button
              type="button"
              onClick={() => setPayProvider("CASH")}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left font-bold transition ${
                payProvider === "CASH"
                  ? "border-[#365CFF] bg-[#FFFFFF] ring-1 ring-[#365CFF]"
                  : "border-[#E5E5E2] bg-[#FFFFFF]"
              }`}
            >
              <Banknote className="h-4 w-4 text-[#365CFF]" /> Cash
            </button>
            <button
              type="button"
              onClick={() => setPayProvider("RAZORPAY")}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left font-bold transition ${
                payProvider === "RAZORPAY"
                  ? "border-[#365CFF] bg-[#FFFFFF] ring-1 ring-[#365CFF]"
                  : "border-[#E5E5E2] bg-[#FFFFFF]"
              }`}
            >
              <CreditCard className="h-4 w-4 text-[#7551E8]" /> Razorpay UPI/Card
            </button>
            <button
              type="button"
              onClick={() => setPayProvider("CASHFREE")}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left font-bold transition ${
                payProvider === "CASHFREE"
                  ? "border-[#365CFF] bg-[#FFFFFF] ring-1 ring-[#365CFF]"
                  : "border-[#E5E5E2] bg-[#FFFFFF]"
              }`}
            >
              <CreditCard className="h-4 w-4 text-[#171A23]" /> Cashfree
            </button>
          </div>

          {payProvider === "CASH" && (
            <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3.5 py-2.5 font-semibold text-[#171A23] flex items-center">
                Cash at Branch Desk (Branch Manager)
              </div>
              <input
                value={envelopeNote}
                onChange={(e) => setEnvelopeNote(e.target.value)}
                placeholder="Optional note..."
                className="rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] px-3.5 py-2 text-[#171A23] placeholder:text-[#8A9099] outline-none focus:border-[#365CFF]"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#646A75]">
              Payable:{" "}
              <strong className="text-[#171A23]">
                ₹
                {Math.round(
                  (outstandingPaise > 0 ? outstandingPaise : primaryMembership.netPayablePaise) / 100
                )}
              </strong>
            </span>
            <button
              type="button"
              disabled={payBusy}
              onClick={handleStartPayment}
              className="rounded-full bg-[#365CFF] px-5 py-2 text-xs font-bold text-white hover:bg-[#2a4de0] disabled:opacity-50 transition"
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
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#646A75] mb-3">
          Payment History &amp; Bilingual PDF Receipts
        </h3>
        {payments.length === 0 ? (
          <p className="text-xs text-[#646A75]">No verified payments recorded yet.</p>
        ) : (
          <>
            {/* Mobile Compact Cards */}
            <div className="sm:hidden space-y-2.5">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#171A23]">
                      {p.receiptNumber || p.id.slice(0, 8)}
                    </span>
                    <span className="font-extrabold text-[#171A23]">
                      ₹{Math.round(p.amountPaise / 100)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#646A75]">
                    <span>
                      {p.paymentMethod} · {new Date(p.paidAt).toISOString().slice(0, 10)}
                    </span>
                    <span className="font-bold text-[#365CFF]">{p.status}</span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={`/api/student/payments/${p.id}/receipt?format=pdf&lang=en`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 inline-flex min-h-[36px] items-center justify-center gap-1 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] font-bold text-[#365CFF]"
                    >
                      <Download className="h-3 w-3" /> Receipt (EN)
                    </a>
                    <a
                      href={`/api/student/payments/${p.id}/receipt?format=pdf&lang=hi`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 inline-flex min-h-[36px] items-center justify-center gap-1 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] font-bold text-[#171A23]"
                    >
                      <Download className="h-3 w-3" /> Receipt (HI)
                    </a>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop & Tablet Table */}
            <div className="hidden sm:block overflow-x-auto rounded-2xl border border-[#E5E5E2]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7F5] text-[10px] font-mono uppercase tracking-wider text-[#646A75]">
                  <tr>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E2] bg-[#FFFFFF]">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F7F7F5] transition">
                      <td className="px-4 py-3 font-mono font-bold text-[#171A23]">
                        {p.receiptNumber || p.id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#171A23]">
                        ₹{Math.round(p.amountPaise / 100)}
                      </td>
                      <td className="px-4 py-3 text-[#646A75]">{p.paymentMethod}</td>
                      <td className="px-4 py-3 text-[#646A75]">
                        {new Date(p.paidAt).toISOString().slice(0, 10)}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#365CFF]">{p.status}</td>
                      <td className="px-4 py-3 space-x-3">
                        <a
                          href={`/api/student/payments/${p.id}/receipt?format=pdf&lang=en`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#365CFF] hover:underline"
                        >
                          <Download className="h-3 w-3" /> EN
                        </a>
                        <a
                          href={`/api/student/payments/${p.id}/receipt?format=pdf&lang=hi`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#171A23] hover:text-[#365CFF] hover:underline"
                        >
                          <Download className="h-3 w-3" /> HI
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
