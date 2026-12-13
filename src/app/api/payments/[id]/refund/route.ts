import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { payments, refunds, paymentTransactions } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

const refundSchema = z.object({
  amountPaise: z.number().int().positive(),
  reason: z.string().min(3).max(500),
  gatewayRefundId: z.string().max(120).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = refundSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "payments:refund" });

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [payment] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, id), eq(payments.organizationId, ctx.organizationId)))
        .limit(1);

      if (!payment) throw new AppError("NOT_FOUND", "Payment not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(payment.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      const prevRefundRows = await tx
        .select({ total: sql<number>`COALESCE(SUM(${refunds.amountPaise}), 0)::bigint` })
        .from(refunds)
        .where(and(eq(refunds.paymentId, id), eq(refunds.organizationId, ctx.organizationId)));

      const alreadyRefunded = Number(prevRefundRows[0]?.total ?? 0);
      if (alreadyRefunded + body.amountPaise > payment.amountPaise) {
        throw new AppError(
          "VALIDATION_ERROR",
          `Refund exceeds remaining refundable balance (${payment.amountPaise - alreadyRefunded} paise)`,
          400
        );
      }

      const [refund] = await tx
        .insert(refunds)
        .values({
          organizationId: ctx.organizationId,
          branchId: payment.branchId,
          paymentId: payment.id,
          amountPaise: body.amountPaise,
          reason: body.reason.trim(),
          gatewayRefundId: body.gatewayRefundId ?? null,
          status: "COMPLETED",
          approvedBy: ctx.userId,
        })
        .returning();

      await tx.insert(paymentTransactions).values({
        organizationId: ctx.organizationId,
        branchId: payment.branchId,
        paymentId: payment.id,
        entryType: "DEBIT_REFUND",
        signedAmountPaise: -body.amountPaise,
        rawMetadata: { refundId: refund.id, reason: body.reason },
      });

      const nextStatus =
        alreadyRefunded + body.amountPaise === payment.amountPaise
          ? "REFUNDED"
          : "PARTIALLY_REFUNDED";

      await tx.update(payments).set({ status: nextStatus }).where(eq(payments.id, payment.id));

      return { refund, paymentStatus: nextStatus };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "payment.refunded",
      entityType: "refund",
      entityId: result.refund.id,
      metadata: { paymentId: id, amountPaise: body.amountPaise },
    });

    return ok(result, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
