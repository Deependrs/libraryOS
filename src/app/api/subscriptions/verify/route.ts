import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { checkoutOrders } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { hmacSha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { requireTenantContext } from "@/server/auth/session";
import { fetchRazorpayPayment } from "@/server/finance/gateways";
import {
  activatePaidSubscription,
  getActivePlanByCode,
  getSubscriptionSummary,
} from "@/server/subscriptions/service";

const verifySchema = z.object({
  planCode: z.enum(["STARTER", "PROFESSIONAL", "BUSINESS"]),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  paymentVerification: z.union([
    z.object({
      mode: z.literal("RAZORPAY"),
      gatewayOrderId: z.string().min(5),
      gatewayPaymentId: z.string().min(5),
      gatewaySignature: z.string().min(10),
    }),
    z.object({
      mode: z.literal("DEV_CHECKOUT"),
      checkoutProof: z.string().min(20),
      paymentRef: z.string().trim().min(3).max(60).optional(),
    }),
  ]),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "billing:manage", allowSuspended: true });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can upgrade the subscription plan", 403);
    }
    const body = verifySchema.parse(await req.json());
    const db = getAdminDb();
    const env = getEnv();

    const plan = await getActivePlanByCode(db, body.planCode);
    const subtotalPaise =
      body.billingCycle === "ANNUAL" ? plan.annualPricePaise : plan.monthlyPricePaise;
    const gstPaise = Math.round((subtotalPaise * plan.gstRateBps) / 10000);
    const totalPaise = subtotalPaise + gstPaise;

    let gatewayPaymentId: string;
    let gatewayOrderId: string;

    if (body.paymentVerification.mode === "RAZORPAY") {
      const rzpProof = body.paymentVerification;
      if (!env.RAZORPAY_KEY_SECRET) {
        throw new AppError("VALIDATION_ERROR", "Razorpay is not configured on this server", 400);
      }
      const expected = hmacSha256Hex(
        env.RAZORPAY_KEY_SECRET,
        `${rzpProof.gatewayOrderId}|${rzpProof.gatewayPaymentId}`
      );
      if (!timingSafeEqualHex(expected, rzpProof.gatewaySignature)) {
        throw new AppError("VALIDATION_ERROR", "Invalid payment signature", 402);
      }
      const [orderRow] = await withTenant(ctx.organizationId, (tx) =>
        tx
          .select()
          .from(checkoutOrders)
          .where(
            and(
              eq(checkoutOrders.organizationId, ctx.organizationId),
              eq(checkoutOrders.gatewayOrderId, rzpProof.gatewayOrderId)
            )
          )
          .limit(1)
      );
      if (
        !orderRow ||
        orderRow.purpose !== "SUBSCRIPTION_UPGRADE" ||
        orderRow.planId !== plan.id ||
        orderRow.billingCycle !== body.billingCycle ||
        orderRow.amountPaise !== totalPaise
      ) {
        throw new AppError("VALIDATION_ERROR", "Checkout order does not match this organization or plan", 402);
      }
      const rpPayment = await fetchRazorpayPayment(rzpProof.gatewayPaymentId);
      if (
        rpPayment.orderId !== rzpProof.gatewayOrderId ||
        rpPayment.amountPaise !== totalPaise ||
        (rpPayment.status !== "captured" && rpPayment.status !== "authorized")
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Razorpay payment amount, order, or capture status failed verification",
          402
        );
      }
      gatewayOrderId = rzpProof.gatewayOrderId;
      gatewayPaymentId = rzpProof.gatewayPaymentId;
    } else {
      if (env.NODE_ENV === "production" || (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET)) {
        throw new AppError(
          "PAYMENT_PENDING",
          "Razorpay checkout is required to upgrade subscription",
          402
        );
      }
      let decoded: string;
      try {
        decoded = Buffer.from(body.paymentVerification.checkoutProof, "base64url").toString("utf8");
      } catch {
        throw new AppError("VALIDATION_ERROR", "Invalid checkout proof", 402);
      }
      const parts = decoded.split("|");
      if (parts.length !== 8 || parts[0] !== "SUB_UPGRADE") {
        throw new AppError("VALIDATION_ERROR", "Invalid checkout proof payload", 402);
      }
      const [, orgId, proofPlanId, proofCycle, amountStr, checkoutToken, expStr, sig] = parts;
      const payload = `SUB_UPGRADE|${orgId}|${proofPlanId}|${proofCycle}|${amountStr}|${checkoutToken}|${expStr}`;
      const expectedSig = hmacSha256Hex(env.SESSION_SECRET, payload);
      if (!timingSafeEqualHex(expectedSig, sig)) {
        throw new AppError("VALIDATION_ERROR", "Checkout proof signature mismatch", 402);
      }
      if (
        orgId !== ctx.organizationId ||
        proofPlanId !== plan.id ||
        proofCycle !== body.billingCycle ||
        Number(amountStr) !== totalPaise
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Checkout proof does not match selected plan",
          402
        );
      }
      if (Date.now() > Number(expStr)) {
        throw new AppError("PAYMENT_PENDING", "Checkout session expired", 402);
      }
      gatewayOrderId = checkoutToken;
      gatewayPaymentId = checkoutToken;
    }

    await activatePaidSubscription({
      organizationId: ctx.organizationId,
      planId: plan.id,
      billingCycle: body.billingCycle,
      gatewayPaymentId,
      gatewayOrderId,
      amountPaise: totalPaise,
      subtotalPaise,
      gstPaise,
    });

    const summary = await getSubscriptionSummary(ctx.organizationId);
    return ok({ summary });
  } catch (error) {
    return fail(error);
  }
}
