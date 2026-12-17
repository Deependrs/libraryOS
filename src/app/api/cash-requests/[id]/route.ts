import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  cashCollections,
  cashPaymentRequests,
  librarySettings,
  seatHolds,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { finalizeVerifiedPayment } from "@/server/finance/payment-settlement";
import { recordAuditLog } from "@/server/audit/logger";
import { triggerLibraryEventNotification } from "@/server/whatsapp/service";

const cashActionSchema = z.object({
  action: z.enum(["START_VERIFICATION", "CONFIRM_CASH_RECEIVED", "REJECT_CASH"]),
  countedAmountPaise: z.number().int().positive().optional(),
  rejectionReason: z.string().max(400).optional(),
  notes: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = cashActionSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "payments:write" });

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [reqRow] = await tx
        .select()
        .from(cashPaymentRequests)
        .where(
          and(
            eq(cashPaymentRequests.id, id),
            eq(cashPaymentRequests.organizationId, ctx.organizationId)
          )
        )
        .for("update")
        .limit(1);

      if (!reqRow) throw new AppError("NOT_FOUND", "Cash payment request not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(reqRow.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      if (
        reqRow.status === "CASH_SUCCESS" ||
        reqRow.status === "CASH_REJECTED" ||
        reqRow.status === "CASH_EXPIRED"
      ) {
        throw new AppError(
          "IMMUTABLE_TRANSACTION",
          `Cash request is already finalized (${reqRow.status}) and cannot be silently modified`,
          409
        );
      }

      const now = new Date();
      if (reqRow.expiresAt <= now) {
        await tx
          .update(cashPaymentRequests)
          .set({ status: "CASH_EXPIRED", updatedAt: now })
          .where(eq(cashPaymentRequests.id, reqRow.id));
        if (reqRow.seatId) {
          await tx
            .update(seatHolds)
            .set({ status: "EXPIRED" })
            .where(
              and(
                eq(seatHolds.organizationId, ctx.organizationId),
                eq(seatHolds.studentId, reqRow.studentId),
                eq(seatHolds.seatId, reqRow.seatId),
                eq(seatHolds.status, "ACTIVE")
              )
            );
        }
        throw new AppError("PAYMENT_PENDING", "Cash payment request has expired", 409);
      }

      const [settings] = await tx
        .select()
        .from(librarySettings)
        .where(
          and(
            eq(librarySettings.organizationId, ctx.organizationId),
            eq(librarySettings.branchId, reqRow.branchId)
          )
        )
        .limit(1);

      if (body.action === "START_VERIFICATION") {
        const counted = body.countedAmountPaise ?? Number(reqRow.amountPaise);
        const [updated] = await tx
          .update(cashPaymentRequests)
          .set({
            status: "CASH_UNDER_VERIFICATION",
            countedAmountPaise: counted,
            collectedBy: ctx.userId,
            collectedAt: now,
            updatedAt: now,
          })
          .where(eq(cashPaymentRequests.id, reqRow.id))
          .returning();
        return {
          cashRequest: { ...updated, amountPaise: Number(updated.amountPaise) },
        };
      }

      if (body.action === "REJECT_CASH") {
        if (!body.rejectionReason?.trim()) {
          throw new AppError("VALIDATION_ERROR", "Rejection reason is required", 400);
        }
        const [updated] = await tx
          .update(cashPaymentRequests)
          .set({
            status: "CASH_REJECTED",
            rejectionReason: body.rejectionReason.trim(),
            verifiedBy: ctx.userId,
            verifiedAt: now,
            updatedAt: now,
          })
          .where(eq(cashPaymentRequests.id, reqRow.id))
          .returning();
        if (reqRow.seatId) {
          await tx
            .update(seatHolds)
            .set({ status: "RELEASED" })
            .where(
              and(
                eq(seatHolds.organizationId, ctx.organizationId),
                eq(seatHolds.studentId, reqRow.studentId),
                eq(seatHolds.seatId, reqRow.seatId),
                eq(seatHolds.status, "ACTIVE")
              )
            );
        }
        return {
          cashRequest: { ...updated, amountPaise: Number(updated.amountPaise) },
        };
      }

      // CONFIRM_CASH_RECEIVED
      const requireDualVerify =
        reqRow.collectionMethod === "DROP_BOX" && (settings?.dropBoxDualVerify ?? true);
      if (requireDualVerify) {
        if (reqRow.status !== "CASH_UNDER_VERIFICATION") {
          throw new AppError(
            "DUAL_VERIFICATION_REQUIRED",
            "Drop Box dual verification requires START_VERIFICATION before a second staff member can confirm receipt.",
            403
          );
        }
        if (!reqRow.collectedBy || reqRow.collectedBy === ctx.userId) {
          throw new AppError(
            "DUAL_VERIFICATION_REQUIRED",
            "Drop Box dual verification is enabled: a second authorized user must confirm this cash receipt.",
            403
          );
        }
      }

      const actualAmountPaise =
        body.countedAmountPaise ??
        (reqRow.countedAmountPaise ? Number(reqRow.countedAmountPaise) : Number(reqRow.amountPaise));

      if (actualAmountPaise !== Number(reqRow.amountPaise)) {
        throw new AppError(
          "VALIDATION_ERROR",
          `Counted cash (₹${(actualAmountPaise / 100).toFixed(0)}) does not match requested amount (₹${(Number(reqRow.amountPaise) / 100).toFixed(0)}). Reject or recount.`,
          400
        );
      }

      const settled = await finalizeVerifiedPayment(tx, {
        organizationId: ctx.organizationId,
        branchId: reqRow.branchId,
        studentId: reqRow.studentId,
        amountPaise: actualAmountPaise,
        paymentMethod: "CASH",
        verificationSource: "MANUAL_STAFF",
        idempotencyKey: `cash_req_${reqRow.id}`,
        externalReference: reqRow.paymentCode,
        gatewayName: "CASH",
        cashPaymentRequestId: reqRow.id,
        recordedBy: ctx.userId,
        notes:
          body.notes?.trim() ||
          `Physical cash verified (${reqRow.collectionMethod}) • Ref: ${reqRow.paymentCode}`,
        allocations: reqRow.membershipId
          ? [{ membershipId: reqRow.membershipId, allocatedPaise: actualAmountPaise }]
          : undefined,
        seatIdToConfirm: reqRow.seatId,
      });

      const collectorId = reqRow.collectedBy || ctx.userId;
      await tx.insert(cashCollections).values({
        organizationId: ctx.organizationId,
        branchId: reqRow.branchId,
        cashPaymentRequestId: reqRow.id,
        paymentId: settled.payment.id,
        actualCountedPaise: actualAmountPaise,
        collectionMethod: reqRow.collectionMethod,
        collectedBy: collectorId,
        verifiedBy: ctx.userId,
        notes: body.notes?.trim() || null,
      });

      const [updated] = await tx
        .update(cashPaymentRequests)
        .set({
          status: "CASH_SUCCESS",
          countedAmountPaise: actualAmountPaise,
          collectedBy: collectorId,
          collectedAt: reqRow.collectedAt ?? now,
          verifiedBy: ctx.userId,
          verifiedAt: now,
          paymentId: settled.payment.id,
          updatedAt: now,
        })
        .where(eq(cashPaymentRequests.id, reqRow.id))
        .returning();

      return {
        cashRequest: { ...updated, amountPaise: Number(updated.amountPaise) },
        payment: settled.payment,
        receipt: settled.receipt,
      };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: `cash_request.${body.action.toLowerCase()}`,
      entityType: "cash_payment_request",
      entityId: id,
    });

    if (body.action === "CONFIRM_CASH_RECEIVED" && "payment" in result && result.payment) {
      await triggerLibraryEventNotification({
        organizationId: ctx.organizationId,
        branchId: result.cashRequest.branchId,
        studentId: result.cashRequest.studentId,
        templateKey: "CASH_VERIFIED",
        idempotencyKey: `cash_verified:${result.cashRequest.id}`,
        variables: [
          result.cashRequest.paymentCode,
          String(Math.round(result.cashRequest.amountPaise / 100)),
        ],
      });
    }

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
