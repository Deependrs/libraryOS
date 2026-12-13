import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  payments,
  paymentTransactions,
  receipts,
  students,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";
import { finalizeVerifiedPayment } from "@/server/finance/payment-settlement";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "payments:read" });
    const sp = req.nextUrl.searchParams;
    const branchId = sp.get("branchId");
    const from = sp.get("from");
    const to = sp.get("to");

    if (branchId && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
    }

    const data = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return { rows: [], totalNetPaise: 0 };
      }

      const filters = [
        eq(payments.organizationId, ctx.organizationId),
        branchId ? eq(payments.branchId, branchId) : undefined,
        !ctx.isOrgOwner ? inArray(payments.branchId, ctx.allowedBranchIds) : undefined,
        from ? gte(payments.paidAt, new Date(from)) : undefined,
        to ? lte(payments.paidAt, new Date(to)) : undefined,
      ];

      const rows = await tx
        .select({
          payment: payments,
          studentName: students.fullName,
          studentCode: students.studentCode,
          receiptNumber: receipts.receiptNumber,
        })
        .from(payments)
        .innerJoin(students, eq(payments.studentId, students.id))
        .leftJoin(receipts, eq(receipts.paymentId, payments.id))
        .where(and(...filters))
        .orderBy(desc(payments.paidAt))
        .limit(100);

      const sumRows = await tx
        .select({
          netPaise: sql<number>`COALESCE(SUM(${paymentTransactions.signedAmountPaise}), 0)::bigint`,
        })
        .from(paymentTransactions)
        .where(
          and(
            eq(paymentTransactions.organizationId, ctx.organizationId),
            branchId ? eq(paymentTransactions.branchId, branchId) : undefined,
            !ctx.isOrgOwner ? inArray(paymentTransactions.branchId, ctx.allowedBranchIds) : undefined
          )
        );

      return { rows, totalNetPaise: Number(sumRows[0]?.netPaise ?? 0) };
    });

    return ok({
      payments: data.rows,
      summary: { totalNetPaise: data.totalNetPaise },
    });
  } catch (error) {
    return fail(error);
  }
}

const createPaymentSchema = z.object({
  branchId: z.string().uuid(),
  studentId: z.string().uuid(),
  amountPaise: z.number().int().positive(),
  paymentMethod: z.enum([
    "CASH",
    "UPI_MANUAL",
    "BANK_TRANSFER",
    "CARD_MANUAL",
    "RAZORPAY",
    "CASHFREE",
    "OTHER_GATEWAY",
  ]),
  externalReference: z.string().max(120).optional(),
  notes: z.string().max(500).optional(),
  language: z.enum(["en", "hi"]).default("en"),
  allocations: z
    .array(
      z.object({
        membershipId: z.string().uuid(),
        allocatedPaise: z.number().int().positive(),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = createPaymentSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "payments:write", branchId: body.branchId });
    const idempotencyKey =
      req.headers.get("idempotency-key") || `pay_${ctx.userId}_${Date.now()}_${Math.random()}`;

    const isGateway =
      body.paymentMethod === "RAZORPAY" ||
      body.paymentMethod === "CASHFREE" ||
      body.paymentMethod === "OTHER_GATEWAY";
    if (isGateway && !body.externalReference) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Gateway-verified payments require a verified externalReference",
        400
      );
    }

    const totalAllocated = (body.allocations ?? []).reduce((s, a) => s + a.allocatedPaise, 0);
    if (totalAllocated > body.amountPaise) {
      throw new AppError("VALIDATION_ERROR", "Allocated amount exceeds total payment amount", 400);
    }

    const result = await withTenant(ctx.organizationId, (tx) =>
      finalizeVerifiedPayment(tx, {
        organizationId: ctx.organizationId,
        branchId: body.branchId,
        studentId: body.studentId,
        amountPaise: body.amountPaise,
        paymentMethod: body.paymentMethod,
        verificationSource: isGateway ? "GATEWAY_VERIFIED" : "MANUAL_STAFF",
        idempotencyKey,
        externalReference: body.externalReference ?? null,
        gatewayName:
          body.paymentMethod === "RAZORPAY"
            ? "RAZORPAY"
            : body.paymentMethod === "CASHFREE"
              ? "CASHFREE"
              : "CASH",
        recordedBy: ctx.userId,
        notes: body.notes ?? null,
        language: body.language,
        allocations: body.allocations,
      })
    );

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "payment.recorded",
      entityType: "payment",
      entityId: result.payment.id,
      metadata: { amountPaise: body.amountPaise, method: body.paymentMethod },
    });

    return ok(result, undefined, result.deduplicated ? 200 : 201);
  } catch (error) {
    return fail(error);
  }
}
