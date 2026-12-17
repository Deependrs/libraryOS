import crypto from "node:crypto";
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
    const webhookSecret = getEnv().RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      throw new AppError("INTERNAL_ERROR", "RAZORPAY_WEBHOOK_SECRET is not configured", 503);
    }

    const signatureValid = Boolean(
      signature && verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)
    );
    if (!signatureValid) {
      throw new AppError("UNAUTHORIZED", "Invalid Razorpay webhook signature", 401);
    }

    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const eventType = String(payload.event ?? "unknown");
    const entityId = String(
      (payload as { payload?: { payment?: { entity?: { id?: string } } } })?.payload?.payment?.entity?.id ??
        ""
    );
    const bodyDigest = crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 24);
    const eventId =
      req.headers.get("x-razorpay-event-id") ||
      (entityId ? `rzp_${eventType}_${entityId}` : `rzp_${eventType}_${bodyDigest}`);

    const result = await processRazorpayWebhookIdempotent({
      eventId,
      eventType,
      signatureValid: true,
      payload,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
