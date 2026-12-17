import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  memberships,
  paymentAllocations,
  payments,
  paymentTransactions,
  refunds,
  seatAssignments,
  seats,
} from "@/db/schema";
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
        .for("update")
        .limit(1);

      if (!payment) throw new AppError("NOT_FOUND", "Payment not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(payment.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }
      if (!["COMPLETED", "PARTIALLY_REFUNDED"].includes(payment.status)) {
        throw new AppError(
          "VALIDATION_ERROR",
          `Cannot refund payment in status '${payment.status}'`,
          400
        );
      }

      const prevRefundRows = await tx
        .select({ total: sql<number>`COALESCE(SUM(${refunds.amountPaise}), 0)::bigint` })
        .from(refunds)
        .where(
          and(
            eq(refunds.paymentId, id),
            eq(refunds.organizationId, ctx.organizationId),
            eq(refunds.status, "COMPLETED")
          )
        );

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

      // Reconcile membership payment status and release seat on full refund
      const allocs = await tx
        .select()
        .from(paymentAllocations)
        .where(
          and(
            eq(paymentAllocations.paymentId, payment.id),
            eq(paymentAllocations.organizationId, ctx.organizationId)
          )
        );

      let remainingToReverse = body.amountPaise;
      for (const alloc of allocs) {
        if (remainingToReverse <= 0) break;
        const [mem] = await tx
          .select()
          .from(memberships)
          .where(
            and(
              eq(memberships.id, alloc.membershipId),
              eq(memberships.organizationId, ctx.organizationId)
            )
          )
          .for("update")
          .limit(1);
        if (!mem) continue;

        const deduct = Math.min(remainingToReverse, mem.amountPaidPaise);
        remainingToReverse -= deduct;
        const nextPaid = Math.max(0, mem.amountPaidPaise - deduct);
        const nextPayStatus =
          nextPaid >= mem.netPayablePaise ? "PAID" : nextPaid > 0 ? "PARTIAL" : "UNPAID";

        await tx
          .update(memberships)
          .set({
            amountPaidPaise: nextPaid,
            paymentStatus: nextPayStatus,
            ...(nextStatus === "REFUNDED" && nextPaid === 0 ? { status: "CANCELLED" } : {}),
            updatedAt: new Date(),
          })
          .where(eq(memberships.id, mem.id));

        if (nextStatus === "REFUNDED" && nextPaid === 0) {
          const releasedRows = await tx
            .update(seatAssignments)
            .set({ status: "RELEASED", releasedAt: new Date() })
            .where(
              and(
                eq(seatAssignments.organizationId, ctx.organizationId),
                eq(seatAssignments.membershipId, mem.id),
                eq(seatAssignments.status, "ACTIVE")
              )
            )
            .returning({ seatId: seatAssignments.seatId });

          for (const rel of releasedRows) {
            await tx
              .update(seats)
              .set({ status: "AVAILABLE", occupantGender: null, updatedAt: new Date() })
              .where(and(eq(seats.id, rel.seatId), eq(seats.organizationId, ctx.organizationId)));
          }
        }
      }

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
