"use client";

import { useState } from "react";
import { CreditCard } from "lucide-react";
import { openRazorpayCheckout } from "@/lib/razorpay-client";

interface Props {
  amountPaise: number;
  currency?: string;
  receipt?: string;
  merchantName?: string;
  description?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  buttonLabel?: string;
  className?: string;
  onSuccess?: (result: { orderId: string; paymentId: string }) => void;
  onError?: (message: string) => void;
}

export function RazorpayCheckoutButton({
  amountPaise,
  currency = "INR",
  receipt,
  merchantName = "ChapterAtoZ Libraries",
  description = "Library Payment",
  prefill,
  buttonLabel = "Pay with Razorpay",
  className,
  onSuccess,
  onError,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handlePayClick() {
    setErrorText(null);
    setStatusText(null);
    if (!Number.isInteger(amountPaise) || amountPaise < 100) {
      const msg = "Minimum payment amount is ₹1 (100 paise).";
      setErrorText(msg);
      onError?.(msg);
      return;
    }

    setBusy(true);
    try {
      const orderRes = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountPaise,
          currency,
          ...(receipt ? { receipt } : {}),
        }),
      });
      const orderJson = (await orderRes.json()) as {
        order_id?: string;
        amount?: number;
        currency?: string;
        error?: string;
      };

      if (!orderRes.ok || !orderJson.order_id) {
        throw new Error(orderJson.error || "Unable to create Razorpay order");
      }

      await openRazorpayCheckout({
        orderId: orderJson.order_id,
        amountPaise: orderJson.amount ?? amountPaise,
        currency: orderJson.currency ?? currency,
        name: merchantName,
        description,
        prefill,
        onSuccess: async (resp) => {
          const verifyRes = await fetch("/api/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            }),
          });
          const verifyJson = (await verifyRes.json()) as {
            verified?: boolean;
            error?: string;
          };
          if (!verifyRes.ok || !verifyJson.verified) {
            const msg = verifyJson.error || "Payment signature verification failed";
            setErrorText(msg);
            onError?.(msg);
            setBusy(false);
            return;
          }
          setStatusText(`Payment verified (${resp.razorpay_payment_id}).`);
          setBusy(false);
          onSuccess?.({
            orderId: resp.razorpay_order_id,
            paymentId: resp.razorpay_payment_id,
          });
        },
        onDismiss: () => {
          setErrorText("Payment cancelled.");
          setBusy(false);
        },
        onFailure: (msg) => {
          setErrorText(msg);
          onError?.(msg);
          setBusy(false);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Razorpay checkout failed";
      setErrorText(msg);
      onError?.(msg);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={handlePayClick}
        className={
          className ||
          "inline-flex items-center justify-center gap-2 rounded-full bg-[#365CFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#2a4de0] disabled:opacity-60 transition"
        }
      >
        <CreditCard className="h-3.5 w-3.5" />
        {busy ? "Opening Razorpay..." : buttonLabel}
      </button>
      {errorText && <p className="text-xs font-semibold text-rose-600">{errorText}</p>}
      {statusText && <p className="text-xs font-semibold text-emerald-700">{statusText}</p>}
    </div>
  );
}
