"use client";

export interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailedEvent {
  error?: {
    code?: string;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
  };
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: string, cb: (payload: RazorpayFailedEvent) => void) => void;
}

type RazorpayConstructor = new (opts: Record<string, unknown>) => RazorpayCheckoutInstance;

let checkoutScriptPromise: Promise<void> | null = null;

/**
 * Loads Razorpay Standard Web Checkout script (`https://checkout.razorpay.com/v1/checkout.js`)
 * once per session and resolves when `window.Razorpay` is ready.
 */
export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout runs only in the browser"));
  }
  const win = window as unknown as { Razorpay?: RazorpayConstructor };
  if (win.Razorpay) {
    return Promise.resolve();
  }
  if (checkoutScriptPromise) {
    return checkoutScriptPromise;
  }

  checkoutScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          checkoutScriptPromise = null;
          reject(new Error("Failed to load Razorpay Checkout SDK"));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      checkoutScriptPromise = null;
      reject(new Error("Failed to load Razorpay Checkout SDK"));
    };
    document.body.appendChild(script);
  });

  return checkoutScriptPromise;
}

export interface OpenRazorpayCheckoutParams {
  keyId?: string | null;
  orderId: string;
  amountPaise: number;
  currency?: string;
  name: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  themeColor?: string;
  onSuccess: (response: RazorpaySuccessResponse) => void | Promise<void>;
  onDismiss?: () => void;
  onFailure?: (message: string) => void;
}

/**
 * Opens Razorpay Standard Checkout modal and handles success, modal dismiss, and payment.failed events.
 */
export async function openRazorpayCheckout(params: OpenRazorpayCheckoutParams): Promise<void> {
  await loadRazorpayCheckoutScript();

  const win = window as unknown as { Razorpay?: RazorpayConstructor };
  const RazorpayCtor = win.Razorpay;
  const key = params.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";

  if (!RazorpayCtor) {
    throw new Error("Razorpay Checkout SDK is unavailable");
  }
  if (!key) {
    throw new Error("NEXT_PUBLIC_RAZORPAY_KEY_ID is not configured");
  }

  let handled = false;
  const rzp = new RazorpayCtor({
    key,
    amount: params.amountPaise,
    currency: params.currency || "INR",
    name: params.name,
    description: params.description,
    order_id: params.orderId,
    ...(params.prefill ? { prefill: params.prefill } : {}),
    ...(params.notes ? { notes: params.notes } : {}),
    theme: { color: params.themeColor || "#365CFF" },
    handler: async (resp: RazorpaySuccessResponse) => {
      handled = true;
      try {
        await params.onSuccess(resp);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Payment verification failed";
        params.onFailure?.(msg);
      }
    },
    modal: {
      ondismiss: () => {
        if (!handled) {
          params.onDismiss?.();
        }
      },
    },
  });

  rzp.on("payment.failed", (resp: RazorpayFailedEvent) => {
    handled = true;
    const msg = resp?.error?.description || resp?.error?.reason || "Payment failed in Razorpay";
    params.onFailure?.(msg);
  });

  rzp.open();
}
