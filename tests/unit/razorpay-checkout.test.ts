import "dotenv/config";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as createOrderPost } from "@/app/api/create-order/route";
import { POST as verifyPaymentPost } from "@/app/api/verify-payment/route";

describe("Razorpay Standard Web Checkout API Routes", () => {
  it("rejects orders below 100 paise with HTTP 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 50, currency: "INR", receipt: "rcpt_min_check" }),
    });
    const res = await createOrderPost(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error?: string };
    expect(json.error).toMatch(/100 paise/i);
  });

  it("rejects verify-payment requests missing required fields with HTTP 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ razorpay_order_id: "order_test_123" }),
    });
    const res = await verifyPaymentPost(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { verified?: boolean };
    expect(json.verified).toBe(false);
  });

  it("rejects mismatched HMAC-SHA256 signatures with HTTP 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: "order_test_123",
        razorpay_payment_id: "pay_test_456",
        razorpay_signature: "0".repeat(64),
      }),
    });
    const res = await verifyPaymentPost(req);
    expect(res.status).toBe(400);
    const json = (await res.json()) as { verified?: boolean; error?: string };
    expect(json.verified).toBe(false);
    expect(json.error).toMatch(/signature/i);
  });

  it("verifies valid HMAC-SHA256(order_id|payment_id, RAZORPAY_KEY_SECRET) signature", async () => {
    const secret = process.env.RAZORPAY_KEY_SECRET || "unit_test_secret_fallback";
    if (!process.env.RAZORPAY_KEY_SECRET) {
      process.env.RAZORPAY_KEY_SECRET = secret;
    }
    const orderId = "order_UnitTest001";
    const paymentId = "pay_UnitTest001";
    const signature = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`, "utf8")
      .digest("hex");

    const req = new NextRequest("http://localhost:3000/api/verify-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
      }),
    });
    const res = await verifyPaymentPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      verified?: boolean;
      order_id?: string;
      payment_id?: string;
    };
    expect(json.verified).toBe(true);
    expect(json.order_id).toBe(orderId);
    expect(json.payment_id).toBe(paymentId);
  });
});
