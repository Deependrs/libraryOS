import { and, eq, sql } from "drizzle-orm";
import { type DbClient } from "@/db/client";
import {
  branches,
  enquiries,
  memberships,
  organizations,
  paymentAllocations,
  payments,
  paymentTransactions,
  receipts,
  seatAssignments,
  students,
} from "@/db/schema";
import { AppError } from "@/lib/api-response";
import { allocateSeatTransactional } from "@/server/seats/service";
import { resolveFeeBreakdownForPayment } from "@/server/finance/fee-calculator";
import type { ReceiptSnapshot } from "@/server/finance/receipt-pdf";

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function finalizeVerifiedPayment(
  tx: DbClient,
  params: {
    organizationId: string;
    branchId: string;
    studentId: string;
    amountPaise: number;
    paymentMethod: "CASH" | "UPI_MANUAL" | "BANK_TRANSFER" | "CARD_MANUAL" | "RAZORPAY" | "CASHFREE" | "OTHER_GATEWAY";
    verificationSource: "MANUAL_STAFF" | "GATEWAY_VERIFIED";
    idempotencyKey: string;
    externalReference?: string | null;
    gatewayName?: "RAZORPAY" | "CASHFREE" | "CASH" | null;
    gatewayPaymentMethod?: string;
    gatewayEventId?: string | null;
    paymentOrderId?: string | null;
    cashPaymentRequestId?: string | null;
    recordedBy?: string | null;
    notes?: string | null;
    language?: "en" | "hi";
    allocations?: Array<{ membershipId: string; allocatedPaise: number }>;
    seatIdToConfirm?: string | null;
  }
) {
  const existing = await tx
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.organizationId, params.organizationId),
        eq(payments.idempotencyKey, params.idempotencyKey)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    const [rcpt] = await tx
      .select()
      .from(receipts)
      .where(eq(receipts.paymentId, existing[0].id))
      .limit(1);
    return { payment: existing[0], receipt: rcpt ?? null, deduplicated: true };
  }

  const [student] = await tx
    .select()
    .from(students)
    .where(and(eq(students.id, params.studentId), eq(students.organizationId, params.organizationId)))
    .limit(1);
  if (!student) throw new AppError("NOT_FOUND", "Student not found", 404);

  const [branch] = await tx
    .select()
    .from(branches)
    .where(and(eq(branches.id, params.branchId), eq(branches.organizationId, params.organizationId)))
    .limit(1);
  if (!branch) throw new AppError("NOT_FOUND", "Branch not found", 404);

  const [org] = await tx
    .select()
    .from(organizations)
    .where(eq(organizations.id, params.organizationId))
    .limit(1);

  const feeProvider: "RAZORPAY" | "CASHFREE" | "CASH" =
    params.gatewayName === "RAZORPAY" || params.paymentMethod === "RAZORPAY"
      ? "RAZORPAY"
      : params.gatewayName === "CASHFREE" || params.paymentMethod === "CASHFREE"
        ? "CASHFREE"
        : "CASH";

  const feeBreakdown = await resolveFeeBreakdownForPayment(tx, {
    organizationId: params.organizationId,
    provider: feeProvider,
    paymentMethod: params.gatewayPaymentMethod,
    amountPaise: params.amountPaise,
  });

  const [payment] = await tx
    .insert(payments)
    .values({
      organizationId: params.organizationId,
      branchId: params.branchId,
      studentId: params.studentId,
      amountPaise: params.amountPaise,
      paymentMethod: params.paymentMethod,
      verificationSource: params.verificationSource,
      status: "COMPLETED",
      externalReference: params.externalReference ?? null,
      idempotencyKey: params.idempotencyKey,
      paymentOrderId: params.paymentOrderId ?? null,
      cashPaymentRequestId: params.cashPaymentRequestId ?? null,
      gatewayName: params.gatewayName ?? (feeProvider === "CASH" ? "CASH" : feeProvider),
      gatewayFeePaise: feeBreakdown.gatewayFeePaise,
      gatewayGstPaise: feeBreakdown.gatewayGstPaise,
      netSettlementPaise: feeBreakdown.netSettlementPaise,
      recordedBy: params.recordedBy ?? null,
      notes: params.notes ?? null,
    })
    .returning();

  await tx.insert(paymentTransactions).values({
    organizationId: params.organizationId,
    branchId: params.branchId,
    paymentId: payment.id,
    entryType: "CREDIT_COLLECTION",
    signedAmountPaise: params.amountPaise,
    gatewayName: feeProvider,
    gatewayEventId: params.gatewayEventId ?? null,
    rawMetadata: {
      externalReference: params.externalReference ?? null,
      paymentOrderId: params.paymentOrderId ?? null,
      cashPaymentRequestId: params.cashPaymentRequestId ?? null,
    },
  });

  if (feeBreakdown.totalFeePaise > 0) {
    await tx.insert(paymentTransactions).values({
      organizationId: params.organizationId,
      branchId: params.branchId,
      paymentId: payment.id,
      entryType: "GATEWAY_FEE",
      signedAmountPaise: -feeBreakdown.totalFeePaise,
      gatewayName: feeProvider,
      gatewayEventId: params.gatewayEventId ?? null,
      rawMetadata: {
        gatewayFeePaise: feeBreakdown.gatewayFeePaise,
        gatewayGstPaise: feeBreakdown.gatewayGstPaise,
        gatewayPctBps: feeBreakdown.gatewayPctBps,
        gstPctBps: feeBreakdown.gstPctBps,
      },
    });
  }

  const snapshotAllocations: ReceiptSnapshot["allocations"] = [];
  const todayStr = new Date().toISOString().slice(0, 10);

  for (const alloc of params.allocations ?? []) {
    const [mem] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.id, alloc.membershipId),
          eq(memberships.organizationId, params.organizationId)
        )
      )
      .limit(1);
    if (!mem) throw new AppError("NOT_FOUND", `Membership ${alloc.membershipId} not found`, 404);

    await tx.insert(paymentAllocations).values({
      organizationId: params.organizationId,
      paymentId: payment.id,
      membershipId: mem.id,
      allocatedPaise: alloc.allocatedPaise,
    });

    const isAlreadyFullyPaidRenewal = mem.paymentStatus === "PAID";
    let nextStart = mem.startDate;
    let nextEnd = mem.endDate;
    let nextPayable = mem.netPayablePaise;
    let nextPaid = mem.amountPaidPaise + alloc.allocatedPaise;
    let nextGrace = mem.graceUntil;

    if (isAlreadyFullyPaidRenewal) {
      // Extending/renewing an already paid membership for another 30-day cycle
      const anchor = mem.endDate >= todayStr ? addDaysISO(mem.endDate, 1) : todayStr;
      nextStart = mem.startDate;
      nextEnd = addDaysISO(anchor, 29);
      nextGrace = addDaysISO(nextEnd, 3);
      nextPayable = mem.netPayablePaise + alloc.allocatedPaise;
      nextPaid = mem.amountPaidPaise + alloc.allocatedPaise;
    }

    const nextPaymentStatus = nextPaid >= nextPayable ? "PAID" : "PARTIAL";

    await tx
      .update(memberships)
      .set({
        startDate: nextStart,
        endDate: nextEnd,
        graceUntil: nextGrace,
        netPayablePaise: nextPayable,
        amountPaidPaise: nextPaid,
        paymentStatus: nextPaymentStatus,
        status: "ACTIVE",
        updatedAt: new Date(),
      })
      .where(eq(memberships.id, mem.id));

    snapshotAllocations.push({
      planName: mem.planNameSnapshot,
      allocatedPaise: alloc.allocatedPaise,
      period: `${nextStart} to ${nextEnd}`,
    });
  }

  // Confirm Reserved seat only upon verified payment or authorized cash confirmation
  if (params.seatIdToConfirm) {
    const existingSeat = await tx
      .select({ id: seatAssignments.id })
      .from(seatAssignments)
      .where(
        and(
          eq(seatAssignments.organizationId, params.organizationId),
          eq(seatAssignments.studentId, params.studentId),
          eq(seatAssignments.seatId, params.seatIdToConfirm),
          eq(seatAssignments.status, "ACTIVE")
        )
      )
      .limit(1);

    if (existingSeat.length === 0) {
      await allocateSeatTransactional(tx, {
        organizationId: params.organizationId,
        branchId: params.branchId,
        seatId: params.seatIdToConfirm,
        studentId: params.studentId,
        membershipId: params.allocations?.[0]?.membershipId ?? null,
        assignedBy: params.recordedBy ?? null,
      });
    }
  }

  const seqRows = await tx.execute<{ receipt_prefix: string; next_seq: number }>(
    sql`UPDATE organization_settings
        SET receipt_next_seq = receipt_next_seq + 1
        WHERE organization_id = ${params.organizationId}
        RETURNING receipt_prefix, (receipt_next_seq - 1) AS next_seq`
  );
  const prefix = seqRows[0]?.receipt_prefix || "LIB";
  const seq = Number(seqRows[0]?.next_seq || 1);
  const receiptNumber = `${prefix}-${String(seq).padStart(6, "0")}`;

  const snapshot: ReceiptSnapshot = {
    receiptNumber,
    issuedAt: new Date().toISOString(),
    organizationName: org?.name || "Library",
    organizationGstin: org?.gstin,
    branchName: branch.name,
    branchAddress: `${branch.addressLine}, ${branch.city}`,
    studentName: student.fullName,
    studentCode: student.studentCode,
    studentMobile: student.mobileE164,
    amountPaise: payment.amountPaise,
    paymentMethod: payment.paymentMethod,
    verificationSource: payment.verificationSource,
    externalReference: payment.externalReference,
    allocations: snapshotAllocations,
  };

  const [receipt] = await tx
    .insert(receipts)
    .values({
      organizationId: params.organizationId,
      branchId: params.branchId,
      paymentId: payment.id,
      receiptNumber,
      language: params.language ?? "en",
      snapshotJson: snapshot as unknown as Record<string, unknown>,
    })
    .returning();

  // If this student came from a tracked PENDING enquiry, mark the enquiry JOINED upon verified payment/cash activation
  await tx
    .update(enquiries)
    .set({
      status: "JOINED",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(enquiries.organizationId, params.organizationId),
        eq(enquiries.joinedStudentId, params.studentId),
        eq(enquiries.status, "PENDING")
      )
    );

  return { payment, receipt, deduplicated: false };
}
