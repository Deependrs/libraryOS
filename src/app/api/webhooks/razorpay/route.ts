import { NextRequest } from "next/server";
import { AppError, fail, ok } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import {
  processRazorpayWebhookIdempotent,
  verifyRazorpayWebhookSignature,
} from "@/server/subscriptions/service";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") ?? "";
    const eventId = req.headers.get("x-razorpay-event-id") || `rzp_${Date.now()}`;
    const webhookSecret = getEnv().RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      throw new AppError("INTERNAL_ERROR", "RAZORPAY_WEBHOOK_SECRET is not configured", 503);
    }

    const signatureValid = Boolean(
      signature && verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)
    );
    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const eventType = String(payload.event ?? "unknown");

    const result = await processRazorpayWebhookIdempotent({
      eventId,
      eventType,
      signatureValid,
      payload,
    });

    if (!signatureValid) {
      throw new AppError("UNAUTHORIZED", "Invalid Razorpay webhook signature", 401);
    }

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
