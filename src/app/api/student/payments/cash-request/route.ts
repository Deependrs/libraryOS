import { NextRequest } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { cashPaymentRequests, librarySettings, memberships, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireStudentContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

const createCashSchema = z.object({
  membershipId: z.string().uuid(),
  collectionMethod: z.enum(["BRANCH_MANAGER", "DROP_BOX", "CASH_ACCEPTOR"]),
  seatId: z.string().uuid().optional().nullable(),
  envelopeNote: z.string().max(250).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireStudentContext();
    const body = createCashSchema.parse(await req.json());

    const created = await withTenant(ctx.organizationId, async (tx) => {
      const [student] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, ctx.studentId), eq(students.organizationId, ctx.organizationId)))
        .limit(1);
      if (!student) throw new AppError("NOT_FOUND", "Student not found", 404);

      const [membership] = await tx
        .select()
        .from(memberships)
        .where(
          and(
            eq(memberships.id, body.membershipId),
            eq(memberships.studentId, ctx.studentId),
            eq(memberships.organizationId, ctx.organizationId)
          )
        )
        .limit(1);
      if (!membership) throw new AppError("NOT_FOUND", "Membership not found", 404);

      const [settings] = await tx
        .select()
        .from(librarySettings)
        .where(
          and(
            eq(librarySettings.organizationId, ctx.organizationId),
            eq(librarySettings.branchId, student.branchId)
          )
        )
        .limit(1);

      const methods = settings?.cashCollectionMethods ?? {
        branchManager: true,
        dropBox: true,
        cashAcceptor: false,
      };

      if (body.collectionMethod === "BRANCH_MANAGER" && !methods.branchManager) {
        throw new AppError("VALIDATION_ERROR", "Branch Manager cash collection is disabled for this branch", 400);
      }
      if (body.collectionMethod === "DROP_BOX" && !methods.dropBox) {
        throw new AppError("VALIDATION_ERROR", "Cash Drop Box collection is disabled for this branch", 400);
      }
      if (body.collectionMethod === "CASH_ACCEPTOR" && !methods.cashAcceptor) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Automatic Cash Acceptor hardware is not configured for this branch",
          400
        );
      }

      // Check existing active pending cash request for this membership so duplicates don't pile up
      const [existingPending] = await tx
        .select()
        .from(cashPaymentRequests)
        .where(
          and(
            eq(cashPaymentRequests.organizationId, ctx.organizationId),
            eq(cashPaymentRequests.studentId, ctx.studentId),
            eq(cashPaymentRequests.membershipId, membership.id),
            inArray(cashPaymentRequests.status, ["CASH_PENDING", "CASH_SUBMITTED", "CASH_UNDER_VERIFICATION"])
          )
        )
        .limit(1);

      if (existingPending) {
        return { cashRequest: existingPending, deduplicated: true };
      }

      const outstandingPaise = Math.max(0, membership.netPayablePaise - membership.amountPaidPaise);
      const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
        new Date()
      );
      const daysRemaining = Math.round(
        (new Date(`${membership.endDate}T00:00:00Z`).getTime() -
          new Date(`${todayStr}T00:00:00Z`).getTime()) /
          (24 * 60 * 60 * 1000)
      );
      if (outstandingPaise === 0 && membership.paymentStatus === "PAID" && daysRemaining > 2) {
        throw new AppError(
          "VALIDATION_ERROR",
          `Fee already paid. Pay Now unlocks automatically 2 days before your due date (${membership.endDate}).`,
          400
        );
      }
      const amountPaise = outstandingPaise > 0 ? outstandingPaise : membership.baseFeePaise;
      if (amountPaise <= 0) {
        throw new AppError("VALIDATION_ERROR", "No payable cash due for this membership", 400);
      }

      const year = new Date().getFullYear();
      const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
      const paymentCode = `CASH-${year}-${suffix}`;
      const expiryHours = settings?.cashRequestExpiryHours ?? 48;
      const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

      const [row] = await tx
        .insert(cashPaymentRequests)
        .values({
          organizationId: ctx.organizationId,
          branchId: student.branchId,
          studentId: ctx.studentId,
          membershipId: membership.id,
          seatId: body.seatId ?? null,
          paymentCode,
          amountPaise,
          collectionMethod: body.collectionMethod,
          status: "CASH_PENDING",
          envelopeNote: body.envelopeNote?.trim() || null,
          expiresAt,
        })
        .returning();

      return { cashRequest: row, deduplicated: false };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.studentId,
      action: "cash_payment_request.created",
      entityType: "cash_payment_request",
      entityId: created.cashRequest.id,
      metadata: {
        paymentCode: created.cashRequest.paymentCode,
        method: created.cashRequest.collectionMethod,
        amountPaise: Number(created.cashRequest.amountPaise),
      },
    });

    return ok(
      {
        cashRequest: {
          ...created.cashRequest,
          amountPaise: Number(created.cashRequest.amountPaise),
        },
        deduplicated: created.deduplicated,
      },
      undefined,
      created.deduplicated ? 200 : 201
    );
  } catch (error) {
    return fail(error);
  }
}

const submitEnvelopeSchema = z.object({
  cashRequestId: z.string().uuid(),
  envelopeNote: z.string().max(250).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireStudentContext();
    const body = submitEnvelopeSchema.parse(await req.json());

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .select()
        .from(cashPaymentRequests)
        .where(
          and(
            eq(cashPaymentRequests.id, body.cashRequestId),
            eq(cashPaymentRequests.organizationId, ctx.organizationId),
            eq(cashPaymentRequests.studentId, ctx.studentId)
          )
        )
        .limit(1);

      if (!row) throw new AppError("NOT_FOUND", "Cash payment request not found", 404);
      if (row.status !== "CASH_PENDING") {
        throw new AppError("VALIDATION_ERROR", `Request is already ${row.status}`, 400);
      }

      const [saved] = await tx
        .update(cashPaymentRequests)
        .set({
          status: "CASH_SUBMITTED",
          studentSubmittedAt: new Date(),
          ...(body.envelopeNote !== undefined ? { envelopeNote: body.envelopeNote.trim() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(cashPaymentRequests.id, row.id))
        .returning();

      return saved;
    });

    return ok({
      cashRequest: { ...updated, amountPaise: Number(updated.amountPaise) },
    });
  } catch (error) {
    return fail(error);
  }
}
