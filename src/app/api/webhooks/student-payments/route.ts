import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { paymentOrders, paymentWebhookEvents } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { verifyCashfreeWebhookSignature } from "@/server/finance/gateways";
import { finalizeVerifiedPayment } from "@/server/finance/payment-settlement";
import { verifyRazorpayWebhookSignature } from "@/server/subscriptions/service";

export async function POST(req: NextRequest) {
  try {
    const providerParam = (req.nextUrl.searchParams.get("provider") || "RAZORPAY").toUpperCase();
    const provider: "RAZORPAY" | "CASHFREE" =
      providerParam === "CASHFREE" ? "CASHFREE" : "RAZORPAY";
    const rawBody = await req.text();
    const env = getEnv();

    let signatureValid = false;
    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    let eventType = String(payload.event ?? payload.type ?? "unknown");
    const bodyDigest = crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 24);
    let eventId = `${provider}_${eventType}_${bodyDigest}`;

    if (provider === "RAZORPAY") {
      const sig = req.headers.get("x-razorpay-signature") ?? "";
      if (!env.RAZORPAY_WEBHOOK_SECRET) {
        throw new AppError("GATEWAY_UNCONFIGURED", "RAZORPAY_WEBHOOK_SECRET is not configured", 503);
      }
      signatureValid = Boolean(
        sig && verifyRazorpayWebhookSignature(rawBody, sig, env.RAZORPAY_WEBHOOK_SECRET)
      );
      const rzpPayId = String(
        (payload as { payload?: { payment?: { entity?: { id?: string } } } })?.payload?.payment
          ?.entity?.id ?? ""
      );
      eventId =
        req.headers.get("x-razorpay-event-id") ||
        (rzpPayId ? `rzp_${eventType}_${rzpPayId}` : `rzp_${eventType}_${bodyDigest}`);
    } else {
      const sig = req.headers.get("x-webhook-signature") ?? "";
      const ts = req.headers.get("x-webhook-timestamp") ?? "";
      const dataObj = (payload.data as Record<string, unknown> | undefined) ?? {};
      const orderObj = (dataObj.order as Record<string, unknown> | undefined) ?? {};
      const payObj = (dataObj.payment as Record<string, unknown> | undefined) ?? {};
      eventType = String(payload.type ?? "unknown");
      eventId = String(
        payload.event_id ||
          (payObj.cf_payment_id ? `cf_${eventType}_${String(payObj.cf_payment_id)}` : "") ||
          (orderObj.order_id ? `cf_${eventType}_${String(orderObj.order_id)}` : "") ||
          `cf_${eventType}_${bodyDigest}`
      );
      if (!env.CASHFREE_WEBHOOK_SECRET) {
        throw new AppError("GATEWAY_UNCONFIGURED", "CASHFREE_WEBHOOK_SECRET is not configured", 503);
      }
      signatureValid = verifyCashfreeWebhookSignature(
        rawBody,
        ts,
        sig,
        env.CASHFREE_WEBHOOK_SECRET
      );
    }

    // Reject forged payloads BEFORE persisting deduplication keys to prevent event-ID poisoning
    if (!signatureValid) {
      throw new AppError("UNAUTHORIZED", `Invalid ${provider} webhook signature`, 401);
    }

    const db = getAdminDb();

    // Strict idempotency on (provider, provider_event_id) for authentic signed webhooks only
    const inserted = await db
      .insert(paymentWebhookEvents)
      .values({
        provider,
        providerEventId: eventId,
        eventType,
        signatureValid: true,
        payload,
        status: "RECEIVED",
        errorMessage: null,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted.length === 0) {
      return ok({ deduplicated: true, processed: false });
    }

    const webhookRow = inserted[0];

    try {
      let gatewayOrderId: string | null = null;
      let gatewayPaymentId: string | null = null;
      let webhookAmountPaise: number | null = null;
      let isPaidEvent = false;
      let isFailedEvent = false;
      let failureReason: string | null = null;

      if (provider === "RAZORPAY") {
        const entity = (
          payload as { payload?: { payment?: { entity?: Record<string, unknown> } } }
        )?.payload?.payment?.entity;
        gatewayOrderId = entity?.order_id ? String(entity.order_id) : null;
        gatewayPaymentId = entity?.id ? String(entity.id) : null;
        webhookAmountPaise = entity?.amount !== undefined ? Number(entity.amount) : null;
        isPaidEvent = eventType === "payment.captured" || eventType === "order.paid";
        isFailedEvent = eventType === "payment.failed";
        failureReason = entity?.error_description ? String(entity.error_description) : null;
      } else {
        const dataObj = (payload.data as Record<string, unknown> | undefined) ?? {};
        const orderObj = (dataObj.order as Record<string, unknown> | undefined) ?? {};
        const payObj = (dataObj.payment as Record<string, unknown> | undefined) ?? {};
        gatewayOrderId = orderObj.order_id ? String(orderObj.order_id) : null;
        gatewayPaymentId = payObj.cf_payment_id ? String(payObj.cf_payment_id) : null;
        webhookAmountPaise =
          payObj.payment_amount !== undefined
            ? Math.round(Number(payObj.payment_amount) * 100)
            : orderObj.order_amount !== undefined
              ? Math.round(Number(orderObj.order_amount) * 100)
              : null;
        isPaidEvent = eventType === "PAYMENT_SUCCESS_WEBHOOK";
        isFailedEvent = eventType === "PAYMENT_FAILED_WEBHOOK";
        failureReason = payObj.payment_message ? String(payObj.payment_message) : null;
      }

      if (gatewayOrderId) {
        const [order] = await db
          .select()
          .from(paymentOrders)
          .where(eq(paymentOrders.gatewayOrderId, gatewayOrderId))
          .limit(1);

        if (order) {
          if (isPaidEvent) {
            if (webhookAmountPaise !== null && webhookAmountPaise !== order.amountPaise) {
              throw new AppError(
                "VALIDATION_ERROR",
                `Webhook amount mismatch (${webhookAmountPaise} vs expected ${order.amountPaise})`,
                400
              );
            }
            await withTenant(order.organizationId, async (tx) => {
              const settled = await finalizeVerifiedPayment(tx, {
                organizationId: order.organizationId,
                branchId: order.branchId,
                studentId: order.studentId,
                amountPaise: order.amountPaise,
                paymentMethod: provider,
                verificationSource: "GATEWAY_VERIFIED",
                idempotencyKey: `order_${provider}_${order.gatewayOrderId}`,
                externalReference: gatewayPaymentId || order.gatewayOrderId,
                gatewayName: provider,
                gatewayEventId: eventId,
                gatewayPaymentMethod: order.paymentMethodHint || "ALL",
                paymentOrderId: order.id,
                notes: `Webhook verified via ${provider}`,
                allocations: order.membershipId
                  ? [{ membershipId: order.membershipId, allocatedPaise: order.amountPaise }]
                  : undefined,
                seatIdToConfirm: order.seatId,
              });

              await tx
                .update(paymentOrders)
                .set({
                  status: "PAID",
                  gatewayPaymentId: gatewayPaymentId ?? order.gatewayPaymentId,
                  paymentId: settled.payment.id,
                  updatedAt: new Date(),
                })
                .where(eq(paymentOrders.id, order.id));
            });
          } else if (isFailedEvent && order.status !== "PAID") {
            await withTenant(order.organizationId, (tx) =>
              tx
                .update(paymentOrders)
                .set({
                  status: "FAILED",
                  failureReason: failureReason ?? "Payment failed",
                  updatedAt: new Date(),
                })
                .where(eq(paymentOrders.id, order.id))
            );
          }
        }
      }

      await db
        .update(paymentWebhookEvents)
        .set({ status: "PROCESSED", processedAt: new Date() })
        .where(eq(paymentWebhookEvents.id, webhookRow.id));

      return ok({ deduplicated: false, processed: true });
    } catch (err) {
      await db
        .update(paymentWebhookEvents)
        .set({
          status: "FAILED",
          errorMessage: err instanceof Error ? err.message : "Webhook processing failed",
        })
        .where(eq(paymentWebhookEvents.id, webhookRow.id));
      throw err;
    }
  } catch (error) {
    return fail(error);
  }
}
