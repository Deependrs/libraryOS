import crypto from "node:crypto";
import Razorpay from "razorpay";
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

function getRazorpayClient(): { client: Razorpay; keyId: string } {
  const env = getEnv();
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      "UNAUTHORIZED",
      "Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on the server.",
      401
    );
  }
  const client = new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET,
  });
  return { client, keyId: env.RAZORPAY_KEY_ID };
}

function mapRazorpaySdkError(err: unknown, fallbackMessage: string): AppError {
  const e = err as {
    statusCode?: number;
    error?: { code?: string; description?: string };
    message?: string;
  };
  const statusCode = Number(e?.statusCode ?? 500);
  const desc = e?.error?.description || e?.message || fallbackMessage;
  if (statusCode === 401 || /auth/i.test(desc)) {
    return new AppError("UNAUTHORIZED", `Razorpay authentication failed: ${desc}`, 401);
  }
  return new AppError("GATEWAY_ERROR", `${fallbackMessage}: ${desc}`, 500);
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  currency?: string;
  receiptRef: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; keyId: string; amount: number; currency: string }> {
  if (!Number.isInteger(params.amountPaise) || params.amountPaise < 100) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Minimum Razorpay order amount is 100 paise (INR 1.00).",
      400
    );
  }

  const { client, keyId } = getRazorpayClient();
  const currency = (params.currency || "INR").toUpperCase();

  try {
    const order = await client.orders.create({
      amount: params.amountPaise,
      currency,
      receipt: params.receiptRef.slice(0, 40),
      ...(params.notes ? { notes: params.notes } : {}),
    });

    return {
      id: order.id,
      keyId,
      amount: Number(order.amount ?? params.amountPaise),
      currency: order.currency || currency,
    };
  } catch (err) {
    throw mapRazorpaySdkError(err, "Razorpay order creation failed");
  }
}

export async function fetchRazorpayPayment(paymentId: string): Promise<{
  id: string;
  orderId: string | null;
  amountPaise: number;
  currency: string;
  status: string;
  notes: Record<string, string>;
}> {
  const { client } = getRazorpayClient();

  try {
    const payment = await client.payments.fetch(paymentId);
    const notesObj: Record<string, string> = {};
    if (payment.notes && typeof payment.notes === "object" && !Array.isArray(payment.notes)) {
      for (const [k, v] of Object.entries(payment.notes)) {
        if (v !== undefined && v !== null) notesObj[k] = String(v);
      }
    }
    return {
      id: payment.id,
      orderId: payment.order_id ?? null,
      amountPaise: Number(payment.amount ?? 0),
      currency: payment.currency || "INR",
      status: payment.status,
      notes: notesObj,
    };
  } catch (err) {
    throw mapRazorpaySdkError(err, "Unable to verify payment with Razorpay API");
  }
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
