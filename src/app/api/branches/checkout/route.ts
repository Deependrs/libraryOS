import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branches, checkoutOrders, usageCounters } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { hmacSha256Hex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { requireTenantContext } from "@/server/auth/session";
import { getOrgEntitlements } from "@/server/entitlements/engine";
import { createRazorpayOrder, isGatewayConfigured } from "@/server/finance/gateways";

const BRANCH_REG_SUBTOTAL_PAISE = 49900; // ₹499
const BRANCH_REG_GST_PAISE = Math.round(BRANCH_REG_SUBTOTAL_PAISE * 0.18); // 18% GST = ₹89.82
const BRANCH_REG_TOTAL_PAISE = BRANCH_REG_SUBTOTAL_PAISE + BRANCH_REG_GST_PAISE;

const checkoutBodySchema = z.object({
  code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9_-]+$/),
  declaredCapacity: z.number().int().min(1).max(2000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "branches:write" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can create branches", 403);
    }
    const body = checkoutBodySchema.parse(await req.json());
    const upperCode = body.code.trim().toUpperCase();

    await withTenant(ctx.organizationId, async (tx) => {
      const ent = await getOrgEntitlements(ctx.organizationId, tx);
      if (ent.organizationStatus === "SUSPENDED") {
        throw new AppError("ORG_SUSPENDED", "Organization is suspended", 403);
      }

      const [existingCode] = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.organizationId, ctx.organizationId), eq(branches.code, upperCode)))
        .limit(1);

      if (existingCode) {
        throw new AppError(
          "DUPLICATE_RECORD",
          `Branch code "${upperCode}" already exists in your organization`,
          409
        );
      }

      const [counter] = await tx
        .select({ currentCount: usageCounters.currentCount })
        .from(usageCounters)
        .where(
          and(
            eq(usageCounters.organizationId, ctx.organizationId),
            eq(usageCounters.metricKey, "branches"),
            eq(usageCounters.periodKey, "LIFETIME")
          )
        )
        .limit(1);

      const limit = ent.limits.max_branches ?? 0;
      const current = Number(counter?.currentCount ?? 0);
      if (limit !== null && current + 1 > limit) {
        throw new AppError(
          "QUOTA_EXCEEDED",
          `branches limit reached (${current}/${limit}) on ${ent.planDisplayName} plan. Upgrade plan to add more branches.`,
          403
        );
      }

      if (body.declaredCapacity !== undefined) {
        const [seatCounter] = await tx
          .select({ currentCount: usageCounters.currentCount })
          .from(usageCounters)
          .where(
            and(
              eq(usageCounters.organizationId, ctx.organizationId),
              eq(usageCounters.metricKey, "seats"),
              eq(usageCounters.periodKey, "LIFETIME")
            )
          )
          .limit(1);
        const seatLimit = ent.limits.max_seats ?? 0;
        const currentSeats = Number(seatCounter?.currentCount ?? 0);
        if (seatLimit !== null && currentSeats + body.declaredCapacity > seatLimit) {
          throw new AppError(
            "QUOTA_EXCEEDED",
            `seats limit reached (${currentSeats}/${seatLimit}) on ${ent.planDisplayName} plan.`,
            403
          );
        }
      }
    });

    const razorpayConfigured = isGatewayConfigured("RAZORPAY");
    const env = getEnv();
    if (!razorpayConfigured && env.NODE_ENV === "production") {
      throw new AppError(
        "GATEWAY_UNCONFIGURED",
        "Razorpay checkout credentials are required in production",
        503
      );
    }

    if (razorpayConfigured) {
      const order = await createRazorpayOrder({
        amountPaise: BRANCH_REG_TOTAL_PAISE,
        receiptRef: `br_${ctx.organizationId.slice(0, 8)}_${Date.now()}`,
        notes: {
          organization_id: ctx.organizationId,
          user_id: ctx.userId,
          branch_code: upperCode,
          purpose: "BRANCH_REGISTRATION",
        },
      });
      await withTenant(ctx.organizationId, (tx) =>
        tx.insert(checkoutOrders).values({
          organizationId: ctx.organizationId,
          purpose: "BRANCH_REGISTRATION",
          provider: "RAZORPAY",
          gatewayOrderId: order.id,
          amountPaise: BRANCH_REG_TOTAL_PAISE,
          status: "CREATED",
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
          metadata: { branchCode: upperCode },
        })
      );
      return ok({
        razorpayConfigured: true,
        razorpayKeyId: order.keyId,
        gatewayOrderId: order.id,
        subtotalPaise: BRANCH_REG_SUBTOTAL_PAISE,
        gstPaise: BRANCH_REG_GST_PAISE,
        amountPaise: order.amount,
        currency: "INR",
      });
    }

    const exp = Date.now() + 20 * 60 * 1000;
    const checkoutToken = `BRCHK-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const payload = `BRANCH_REG|${ctx.organizationId}|${ctx.userId}|${upperCode}|${BRANCH_REG_TOTAL_PAISE}|${checkoutToken}|${exp}`;
    const sig = hmacSha256Hex(env.SESSION_SECRET, payload);
    const checkoutProof = Buffer.from(`${payload}|${sig}`, "utf8").toString("base64url");

    await withTenant(ctx.organizationId, (tx) =>
      tx.insert(checkoutOrders).values({
        organizationId: ctx.organizationId,
        purpose: "BRANCH_REGISTRATION",
        provider: "DEV_CHECKOUT",
        gatewayOrderId: checkoutToken,
        amountPaise: BRANCH_REG_TOTAL_PAISE,
        status: "CREATED",
        expiresAt: new Date(exp),
        metadata: { branchCode: upperCode },
      })
    );

    return ok({
      razorpayConfigured: false,
      checkoutToken,
      checkoutProof,
      subtotalPaise: BRANCH_REG_SUBTOTAL_PAISE,
      gstPaise: BRANCH_REG_GST_PAISE,
      amountPaise: BRANCH_REG_TOTAL_PAISE,
      currency: "INR",
    });
  } catch (error) {
    return fail(error);
  }
}
