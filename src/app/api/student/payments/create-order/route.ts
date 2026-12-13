import { NextRequest } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { memberships, paymentOrders, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { requireStudentContext } from "@/server/auth/session";
import { createCashfreeOrder, createRazorpayOrder } from "@/server/finance/gateways";
import { recordAuditLog } from "@/server/audit/logger";

const createOrderSchema = z.object({
  membershipId: z.string().uuid(),
  provider: z.enum(["RAZORPAY", "CASHFREE"]).default("RAZORPAY"),
  paymentMethodHint: z.enum(["UPI", "DEBIT_CARD", "CREDIT_CARD", "NET_BANKING", "ALL"]).default("ALL"),
  seatId: z.string().uuid().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireStudentContext();
    const body = createOrderSchema.parse(await req.json());
    const env = getEnv();

    const orderPrep = await withTenant(ctx.organizationId, async (tx) => {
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

      // Server-side amount calculation: outstanding balance if unpaid/partial, else monthly renewal base fee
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
      const payablePaise = outstandingPaise > 0 ? outstandingPaise : membership.baseFeePaise;
      if (payablePaise <= 0) {
        throw new AppError("VALIDATION_ERROR", "No payable balance due for this membership", 400);
      }

      return { student, membership, payablePaise };
    });

    const idempotencyKey =
      req.headers.get("idempotency-key") ||
      `ord_${ctx.studentId}_${body.membershipId}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

    if (body.provider === "RAZORPAY") {
      const rzpOrder = await createRazorpayOrder({
        amountPaise: orderPrep.payablePaise,
        receiptRef: `${orderPrep.student.studentCode}_${Date.now()}`,
        notes: {
          organization_id: ctx.organizationId,
          branch_id: orderPrep.student.branchId,
          student_id: ctx.studentId,
          membership_id: orderPrep.membership.id,
        },
      });

      const saved = await withTenant(ctx.organizationId, async (tx) => {
        const [row] = await tx
          .insert(paymentOrders)
          .values({
            organizationId: ctx.organizationId,
            branchId: orderPrep.student.branchId,
            studentId: ctx.studentId,
            membershipId: orderPrep.membership.id,
            membershipPlanId: orderPrep.membership.membershipPlanId,
            seatId: body.seatId ?? null,
            selectedShift: orderPrep.membership.selectedShift,
            provider: "RAZORPAY",
            paymentMethodHint: body.paymentMethodHint,
            gatewayOrderId: rzpOrder.id,
            amountPaise: orderPrep.payablePaise,
            status: "CREATED",
            idempotencyKey,
            metadata: { flow: "MANUAL_MONTHLY_PAYMENT", autoPayDisabled: true },
          })
          .returning();
        return row;
      });

      await recordAuditLog({
        organizationId: ctx.organizationId,
        actorType: "TENANT_USER",
        actorId: ctx.studentId,
        action: "payment_order.created",
        entityType: "payment_order",
        entityId: saved.id,
        metadata: { provider: "RAZORPAY", amountPaise: saved.amountPaise },
      });

      return ok({
        provider: "RAZORPAY",
        orderId: saved.id,
        gatewayOrderId: rzpOrder.id,
        keyId: rzpOrder.keyId,
        amountPaise: saved.amountPaise,
        currency: "INR",
        studentName: orderPrep.student.fullName,
        studentEmail: orderPrep.student.email,
        studentMobile: orderPrep.student.mobileE164,
      });
    }

    // Alternative Gateway: Cashfree
    const cfOrderId = `CF_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const cfOrder = await createCashfreeOrder({
      orderId: cfOrderId,
      amountPaise: orderPrep.payablePaise,
      customerId: orderPrep.student.studentCode,
      customerName: orderPrep.student.fullName,
      customerPhone: orderPrep.student.mobileE164,
      customerEmail: orderPrep.student.email,
      returnUrl: `${env.APP_URL}/student?cf_order_id={order_id}`,
      notifyUrl: `${env.APP_URL}/api/webhooks/student-payments?provider=CASHFREE`,
    });

    const saved = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .insert(paymentOrders)
        .values({
          organizationId: ctx.organizationId,
          branchId: orderPrep.student.branchId,
          studentId: ctx.studentId,
          membershipId: orderPrep.membership.id,
          membershipPlanId: orderPrep.membership.membershipPlanId,
          seatId: body.seatId ?? null,
          selectedShift: orderPrep.membership.selectedShift,
          provider: "CASHFREE",
          paymentMethodHint: body.paymentMethodHint,
          gatewayOrderId: cfOrder.orderId,
          amountPaise: orderPrep.payablePaise,
          status: "CREATED",
          idempotencyKey,
          metadata: { flow: "MANUAL_MONTHLY_PAYMENT", autoPayDisabled: true },
        })
        .returning();
      return row;
    });

    return ok({
      provider: "CASHFREE",
      orderId: saved.id,
      gatewayOrderId: cfOrder.orderId,
      paymentSessionId: cfOrder.paymentSessionId,
      environment: cfOrder.environment,
      amountPaise: saved.amountPaise,
    });
  } catch (error) {
    return fail(error);
  }
}
