import crypto from "node:crypto";
import { timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/api-response";

export type PaymentGatewayProvider = "RAZORPAY" | "CASHFREE";

export function isGatewayConfigured(provider: PaymentGatewayProvider): boolean {
  const env = getEnv();
  if (provider === "RAZORPAY") {
    return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  }
  return Boolean(env.CASHFREE_APP_ID && env.CASHFREE_SECRET_KEY);
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receiptRef: string;
  notes: Record<string, string>;
}): Promise<{ id: string; keyId: string; amount: number; currency: string }> {
  const env = getEnv();
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      "GATEWAY_UNCONFIGURED",
      "Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the server.",
      503
    );
  }

  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receiptRef.slice(0, 40),
      notes: params.notes,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new AppError("GATEWAY_ERROR", `Razorpay order creation failed: ${errText}`, 502);
  }

  const json = (await res.json()) as { id: string; amount: number; currency: string };
  return {
    id: json.id,
    keyId: env.RAZORPAY_KEY_ID,
    amount: json.amount,
    currency: json.currency || "INR",
  };
}

export async function fetchRazorpayPayment(paymentId: string): Promise<{
  id: string;
  orderId: string | null;
  amountPaise: number;
  currency: string;
  status: string;
  notes: Record<string, string>;
}> {
  const env = getEnv();
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      "GATEWAY_UNCONFIGURED",
      "Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the server.",
      503
    );
  }
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Basic ${auth}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new AppError("GATEWAY_ERROR", "Unable to verify payment with Razorpay API", 502);
  }
  const json = (await res.json()) as {
    id: string;
    order_id?: string | null;
    amount: number;
    currency: string;
    status: string;
    notes?: Record<string, string>;
  };
  return {
    id: json.id,
    orderId: json.order_id ?? null,
    amountPaise: Number(json.amount ?? 0),
    currency: json.currency || "INR",
    status: json.status,
    notes: json.notes ?? {},
  };
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = getEnv().RAZORPAY_KEY_SECRET;
  if (!secret || !params.signature) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.orderId}|${params.paymentId}`, "utf8")
    .digest("hex");
  return timingSafeEqualHex(expected, params.signature);
}

export async function createCashfreeOrder(params: {
  orderId: string;
  amountPaise: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  returnUrl: string;
  notifyUrl: string;
}): Promise<{ orderId: string; paymentSessionId: string; environment: "sandbox" | "production" }> {
  const env = getEnv();
  if (!env.CASHFREE_APP_ID || !env.CASHFREE_SECRET_KEY) {
    throw new AppError(
      "GATEWAY_UNCONFIGURED",
      "Cashfree credentials (CASHFREE_APP_ID, CASHFREE_SECRET_KEY) are not configured on the server.",
      503
    );
  }

  const baseUrl =
    env.CASHFREE_ENV === "production"
      ? "https://api.cashfree.com/pg/orders"
      : "https://sandbox.cashfree.com/pg/orders";

  const amountRupees = (params.amountPaise / 100).toFixed(2);
  const res = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "x-client-id": env.CASHFREE_APP_ID,
      "x-client-secret": env.CASHFREE_SECRET_KEY,
      "x-api-version": "2023-08-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      order_id: params.orderId,
      order_amount: Number(amountRupees),
      order_currency: "INR",
      customer_details: {
        customer_id: params.customerId,
        customer_name: params.customerName,
        customer_phone: params.customerPhone.replace(/^\+91/, ""),
        ...(params.customerEmail ? { customer_email: params.customerEmail } : {}),
      },
      order_meta: {
        return_url: params.returnUrl,
        notify_url: params.notifyUrl,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new AppError("GATEWAY_ERROR", `Cashfree order creation failed: ${errText}`, 502);
  }

  const json = (await res.json()) as { order_id: string; payment_session_id: string };
  return {
    orderId: json.order_id,
    paymentSessionId: json.payment_session_id,
    environment: env.CASHFREE_ENV,
  };
}

export async function fetchCashfreeOrderStatus(orderId: string): Promise<{
  orderStatus: string;
  orderAmountPaise: number;
  cfPaymentId?: string;
}> {
  const env = getEnv();
  if (!env.CASHFREE_APP_ID || !env.CASHFREE_SECRET_KEY) {
    throw new AppError("GATEWAY_UNCONFIGURED", "Cashfree credentials are not configured.", 503);
  }
  const baseUrl =
    env.CASHFREE_ENV === "production"
      ? `https://api.cashfree.com/pg/orders/${encodeURIComponent(orderId)}`
      : `https://sandbox.cashfree.com/pg/orders/${encodeURIComponent(orderId)}`;

  const res = await fetch(baseUrl, {
    headers: {
      "x-client-id": env.CASHFREE_APP_ID,
      "x-client-secret": env.CASHFREE_SECRET_KEY,
      "x-api-version": "2023-08-01",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new AppError("GATEWAY_ERROR", "Unable to verify order with Cashfree API", 502);
  }
  const json = (await res.json()) as {
    order_status: string;
    order_amount?: number;
    cf_order_id?: string;
  };
  return {
    orderStatus: json.order_status,
    orderAmountPaise: Math.round(Number(json.order_amount ?? 0) * 100),
    cfPaymentId: json.cf_order_id,
  };
}

export function verifyCashfreeWebhookSignature(
  rawBody: string,
  timestamp: string,
  signatureBase64: string,
  secret: string
): boolean {
  if (!timestamp || !signatureBase64 || !secret) return false;
  const expectedBase64 = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}${rawBody}`, "utf8")
    .digest("base64");
  const a = Buffer.from(expectedBase64);
  const b = Buffer.from(signatureBase64);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
