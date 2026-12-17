import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branches, checkoutOrders, librarySettings, seatCategories, users } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { hmacSha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { normalizePhoneE164 } from "@/lib/phone";
import { requireTenantContext } from "@/server/auth/session";
import { assertAndIncrementQuota } from "@/server/entitlements/engine";
import { generateRegisteredBranchSeats } from "@/server/seats/service";
import { recordAuditLog } from "@/server/audit/logger";
import { normalizeShiftPricing } from "@/lib/shifts";
import { normalizeFacilities } from "@/lib/facilities";
import { fetchRazorpayPayment, isGatewayConfigured, verifyRazorpayPaymentSignature } from "@/server/finance/gateways";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "branches:read" });
    const rows = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return [];
      }
      return tx
        .select()
        .from(branches)
        .where(
          and(
            eq(branches.organizationId, ctx.organizationId),
            !ctx.isOrgOwner ? inArray(branches.id, ctx.allowedBranchIds) : undefined
          )
        );
    });
    return ok({ branches: rows });
  } catch (error) {
    return fail(error);
  }
}

const paymentVerificationSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("RAZORPAY"),
    gatewayOrderId: z.string().min(4),
    gatewayPaymentId: z.string().min(4),
    gatewaySignature: z.string().min(8),
  }),
  z.object({
    provider: z.literal("DEV_CHECKOUT"),
    checkoutToken: z.string().min(6),
    checkoutProof: z.string().min(20),
    transactionRef: z.string().trim().min(4, "Enter a valid payment reference"),
  }),
]);

const createBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9_-]+$/),
  addressLine: z.string().trim().min(4).max(250),
  areaLandmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pinCode: z.string().regex(/^\d{6}$/),
  contactMobile: z.string().min(10),
  declaredCapacity: z.number().int().min(1).max(20000).default(50),
  openingHours: z
    .record(
      z.object({
        open: z.string(),
        close: z.string(),
        is24x7: z.boolean().optional(),
        facilities: z.array(z.string()).max(20).optional(),
      })
    )
    .optional(),
  facilities: z.array(z.string().trim().max(40)).max(20).optional(),
  demoEnabled: z.boolean().optional(),
  demoIsFree: z.boolean().optional(),
  demoFeePaise: z.number().int().min(0).max(500000).optional(),
  demoDurationDays: z.number().int().min(1).max(30).optional(),
  reservedMonthlyRupees: z.number().min(0).max(100000).default(1000),
  nonReservedMonthlyRupees: z.number().min(0).max(100000).default(700),
  shiftPricing: z
    .record(z.object({ enabled: z.boolean(), label: z.string(), feePaise: z.number().int().min(0) }))
    .optional(),
  managerUserId: z.string().uuid().nullable().optional(),
  paymentVerification: paymentVerificationSchema,
});

function verifyBranchCheckoutProof(params: {
  organizationId: string;
  userId: string;
  branchCode: string;
  checkoutToken: string;
  checkoutProof: string;
}): number {
  try {
    const decoded = Buffer.from(params.checkoutProof, "base64url").toString("utf8");
    const parts = decoded.split("|");
    if (parts.length !== 8) return 0;
    const [purpose, orgId, uId, code, amtStr, token, expStr, sig] = parts;
    if (
      purpose !== "BRANCH_REG" ||
      orgId !== params.organizationId ||
      uId !== params.userId ||
      code !== params.branchCode ||
      token !== params.checkoutToken
    ) {
      return 0;
    }
    const exp = Number(expStr);
    const amountPaise = Number(amtStr);
    if (!Number.isFinite(exp) || Date.now() > exp || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      return 0;
    }
    const payload = `${purpose}|${orgId}|${uId}|${code}|${amtStr}|${token}|${expStr}`;
    const expectedSig = hmacSha256Hex(getEnv().SESSION_SECRET, payload);
    return timingSafeEqualHex(sig, expectedSig) ? amountPaise : 0;
  } catch {
    return 0;
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "branches:write" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can create branches", 403);
    }
    const rawBody = await req.json();
    if (!rawBody || !rawBody.paymentVerification) {
      throw new AppError(
        "PAYMENT_PENDING",
        "Branch registration payment is required before creating a branch.",
        402
      );
    }

    const body = createBranchSchema.parse(rawBody);
    const upperCode = body.code.trim().toUpperCase();
    const contactMobileE164 = normalizePhoneE164(body.contactMobile);

    let verifiedPaymentRef = "";
    let checkoutOrderIdToConsume = "";
    let checkoutGatewayPaymentId = "";
    const BRANCH_REG_TOTAL_PAISE = 58882;

    if (body.paymentVerification.provider === "RAZORPAY") {
      const okSig = verifyRazorpayPaymentSignature({
        orderId: body.paymentVerification.gatewayOrderId,
        paymentId: body.paymentVerification.gatewayPaymentId,
        signature: body.paymentVerification.gatewaySignature,
      });
      if (!okSig) {
        throw new AppError("UNAUTHORIZED", "Branch payment signature verification failed.", 401);
      }
      const rpPayment = await fetchRazorpayPayment(body.paymentVerification.gatewayPaymentId);
      if (
        rpPayment.orderId !== body.paymentVerification.gatewayOrderId ||
        rpPayment.amountPaise !== BRANCH_REG_TOTAL_PAISE ||
        (rpPayment.status !== "captured" && rpPayment.status !== "authorized")
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Razorpay branch payment failed amount or order verification.",
          402
        );
      }
      checkoutOrderIdToConsume = body.paymentVerification.gatewayOrderId;
      checkoutGatewayPaymentId = body.paymentVerification.gatewayPaymentId;
      verifiedPaymentRef = body.paymentVerification.gatewayPaymentId;
    } else {
      const env = getEnv();
      if (isGatewayConfigured("RAZORPAY") || env.NODE_ENV === "production") {
        throw new AppError(
          "PAYMENT_PENDING",
          "Live Razorpay payment verification is required.",
          402
        );
      }
      const paidPaise = verifyBranchCheckoutProof({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        branchCode: upperCode,
        checkoutToken: body.paymentVerification.checkoutToken,
        checkoutProof: body.paymentVerification.checkoutProof,
      });
      if (paidPaise !== BRANCH_REG_TOTAL_PAISE) {
        throw new AppError(
          "PAYMENT_PENDING",
          "Valid branch registration payment proof is required.",
          402
        );
      }
      checkoutOrderIdToConsume = body.paymentVerification.checkoutToken;
      checkoutGatewayPaymentId = body.paymentVerification.checkoutToken;
      verifiedPaymentRef = `${body.paymentVerification.checkoutToken}:${body.paymentVerification.transactionRef}`;
    }

    const created = await withTenant(ctx.organizationId, async (tx) => {
      const now = new Date();
      const [chk] = await tx
        .select()
        .from(checkoutOrders)
        .where(
          and(
            eq(checkoutOrders.organizationId, ctx.organizationId),
            eq(checkoutOrders.gatewayOrderId, checkoutOrderIdToConsume)
          )
        )
        .for("update")
        .limit(1);

      if (
        !chk ||
        chk.purpose !== "BRANCH_REGISTRATION" ||
        chk.status !== "CREATED" ||
        chk.expiresAt <= now ||
        chk.amountPaise !== BRANCH_REG_TOTAL_PAISE
      ) {
        throw new AppError("PAYMENT_PENDING", "Branch registration checkout order is invalid or already consumed.", 402);
      }
      const metaCode = String((chk.metadata as Record<string, unknown>)?.branchCode ?? "");
      if (metaCode && metaCode !== upperCode) {
        throw new AppError("VALIDATION_ERROR", "Branch checkout order code mismatch.", 402);
      }

      if (body.managerUserId) {
        const [mgr] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.id, body.managerUserId), eq(users.organizationId, ctx.organizationId)))
          .limit(1);
        if (!mgr) {
          throw new AppError("VALIDATION_ERROR", "Selected manager user does not belong to your organization", 400);
        }
      }

      await tx
        .update(checkoutOrders)
        .set({
          status: "CONSUMED",
          gatewayPaymentId: checkoutGatewayPaymentId,
          consumedAt: now,
        })
        .where(eq(checkoutOrders.id, chk.id));

      await assertAndIncrementQuota(tx, ctx.organizationId, "branches", 1);

      const [branch] = await tx
        .insert(branches)
        .values({
          organizationId: ctx.organizationId,
          name: body.name.trim(),
          code: upperCode,
          addressLine: body.addressLine.trim(),
          areaLandmark: body.areaLandmark?.trim() || null,
          city: body.city.trim(),
          state: body.state.trim(),
          pinCode: body.pinCode,
          contactMobileE164,
          declaredCapacity: body.declaredCapacity,
          openingHours: (() => {
            const baseHours = body.openingHours ?? { mon_sun: { open: "06:00", close: "23:00" } };
            const normalizedFac = normalizeFacilities(body.facilities ?? baseHours.mon_sun?.facilities);
            return {
              ...baseHours,
              mon_sun: {
                open: baseHours.mon_sun?.open ?? "06:00",
                close: baseHours.mon_sun?.close ?? "23:00",
                is24x7: baseHours.mon_sun?.is24x7 ?? false,
                facilities: normalizedFac,
              },
            };
          })(),
          demoEnabled: body.demoEnabled ?? false,
          demoIsFree: body.demoIsFree ?? true,
          demoFeePaise: (body.demoIsFree ?? true) ? 0 : (body.demoFeePaise ?? 0),
          demoDurationDays: body.demoDurationDays ?? 1,
          shiftPricing: normalizeShiftPricing(body.shiftPricing),
          managerUserId: body.managerUserId ?? null,
          isDefault: false,
        })
        .returning();

      await tx.insert(librarySettings).values({
        organizationId: ctx.organizationId,
        branchId: branch.id,
      });

      const insertedCategories = await tx
        .insert(seatCategories)
        .values([
          {
            organizationId: ctx.organizationId,
            branchId: branch.id,
            name: "Reserved",
            isReservedType: true,
            defaultMonthlyFeePaise: Math.round(body.reservedMonthlyRupees * 100),
          },
          {
            organizationId: ctx.organizationId,
            branchId: branch.id,
            name: "Non-Reserved",
            isReservedType: false,
            defaultMonthlyFeePaise: Math.round(body.nonReservedMonthlyRupees * 100),
          },
        ])
        .returning({ id: seatCategories.id, isReservedType: seatCategories.isReservedType });

      const reservedCategory = insertedCategories.find((c) => c.isReservedType) ?? insertedCategories[0];
      await assertAndIncrementQuota(tx, ctx.organizationId, "seats", body.declaredCapacity);
      await generateRegisteredBranchSeats(tx, {
        organizationId: ctx.organizationId,
        branchId: branch.id,
        categoryId: reservedCategory.id,
        seatCount: body.declaredCapacity,
      });

      return branch;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "branch.created",
      entityType: "branch",
      entityId: created.id,
      metadata: {
        code: created.code,
        name: created.name,
        paymentProvider: body.paymentVerification.provider,
        paymentRef: verifiedPaymentRef,
      },
    });

    return ok({ branch: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
