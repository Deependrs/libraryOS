import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { paymentOrders } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireStudentContext } from "@/server/auth/session";
import {
  fetchCashfreeOrderStatus,
  verifyRazorpayPaymentSignature,
} from "@/server/finance/gateways";
import { finalizeVerifiedPayment } from "@/server/finance/payment-settlement";
import { recordAuditLog } from "@/server/audit/logger";
import { triggerLibraryEventNotification } from "@/server/whatsapp/service";

const verifySchema = z.object({
  provider: z.enum(["RAZORPAY", "CASHFREE"]),
  gatewayOrderId: z.string().min(4),
  gatewayPaymentId: z.string().optional(),
  gatewaySignature: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireStudentContext();
    const body = verifySchema.parse(await req.json());

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [order] = await tx
        .select()
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.organizationId, ctx.organizationId),
            eq(paymentOrders.studentId, ctx.studentId),
            eq(paymentOrders.gatewayOrderId, body.gatewayOrderId)
          )
        )
        .limit(1);

      if (!order) throw new AppError("NOT_FOUND", "Payment order not found", 404);
      if (order.provider !== body.provider) {
        throw new AppError("VALIDATION_ERROR", "Payment provider mismatch", 400);
      }

      if (body.provider === "RAZORPAY") {
        if (!body.gatewayPaymentId || !body.gatewaySignature) {
          throw new AppError("VALIDATION_ERROR", "Missing Razorpay paymentId or signature", 400);
        }
        const validSig = verifyRazorpayPaymentSignature({
          orderId: body.gatewayOrderId,
          paymentId: body.gatewayPaymentId,
          signature: body.gatewaySignature,
        });
        if (!validSig) {
          await tx
            .update(paymentOrders)
            .set({ status: "FAILED", failureReason: "Invalid payment signature", updatedAt: new Date() })
            .where(eq(paymentOrders.id, order.id));
          throw new AppError("UNAUTHORIZED", "Gateway payment signature verification failed", 401);
        }
      } else {
        const cfStatus = await fetchCashfreeOrderStatus(body.gatewayOrderId);
        if (cfStatus.orderStatus !== "PAID") {
          throw new AppError(
            "PAYMENT_PENDING",
            `Cashfree order status is ${cfStatus.orderStatus}, not PAID yet`,
            409
          );
        }
        if (cfStatus.orderAmountPaise > 0 && cfStatus.orderAmountPaise !== order.amountPaise) {
          throw new AppError(
            "VALIDATION_ERROR",
            `Cashfree paid amount (${cfStatus.orderAmountPaise}) does not match order amount (${order.amountPaise})`,
            400
          );
        }
      }

      const settled = await finalizeVerifiedPayment(tx, {
        organizationId: ctx.organizationId,
        branchId: order.branchId,
        studentId: ctx.studentId,
        amountPaise: order.amountPaise,
        paymentMethod: body.provider,
        verificationSource: "GATEWAY_VERIFIED",
        idempotencyKey: `order_${order.provider}_${order.gatewayOrderId}`,
        externalReference: body.gatewayPaymentId || order.gatewayOrderId,
        gatewayName: body.provider,
        gatewayPaymentMethod: order.paymentMethodHint || "ALL",
        paymentOrderId: order.id,
        notes: `Online payment verified via ${body.provider}`,
        allocations: order.membershipId
          ? [{ membershipId: order.membershipId, allocatedPaise: order.amountPaise }]
          : undefined,
        seatIdToConfirm: order.seatId,
      });

      await tx
        .update(paymentOrders)
        .set({
          status: "PAID",
          gatewayPaymentId: body.gatewayPaymentId || order.gatewayPaymentId,
          paymentId: settled.payment.id,
          updatedAt: new Date(),
        })
        .where(eq(paymentOrders.id, order.id));

      return settled;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.studentId,
      action: "payment.gateway_verified",
      entityType: "payment",
      entityId: result.payment.id,
      metadata: { provider: body.provider, gatewayOrderId: body.gatewayOrderId },
    });

    await triggerLibraryEventNotification({
      organizationId: ctx.organizationId,
      branchId: result.payment.branchId,
      studentId: ctx.studentId,
      templateKey: "PAYMENT_RECEIPT",
      idempotencyKey: `receipt:${result.payment.id}`,
      variables: [
        result.receipt?.receiptNumber || result.payment.id,
        String(Math.round(result.payment.amountPaise / 100)),
      ],
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
