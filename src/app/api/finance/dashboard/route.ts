import { NextRequest } from "next/server";
import { and, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { withTenant } from "@/db/client";
import {
  branches,
  cashPaymentRequests,
  memberships,
  paymentOrders,
  payments,
  receipts,
  refunds,
  students,
  whatsappMessages,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "payments:read" });
    const sp = req.nextUrl.searchParams;
    const branchId = sp.get("branchId");
    const from = sp.get("from");
    const to = sp.get("to");
    const month = sp.get("month"); // YYYY-MM
    const method = sp.get("method"); // ALL | CASH | ONLINE | RAZORPAY | CASHFREE | UPI_MANUAL ...
    const status = sp.get("status"); // ALL | COMPLETED | PENDING | FAILED | REFUNDED

    if (branchId && branchId !== "ALL" && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
    }

    const fromDate = from
      ? new Date(`${from}T00:00:00+05:30`)
      : month
        ? new Date(`${month}-01T00:00:00+05:30`)
        : null;
    const toDate = to
      ? new Date(`${to}T23:59:59+05:30`)
      : month
        ? new Date(
            new Date(`${month}-01T00:00:00+05:30`).setMonth(
              new Date(`${month}-01T00:00:00+05:30`).getMonth() + 1
            ) - 1
          )
        : null;

    const todayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

    const data = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return null;
      }

      const authBranchFilter = (col: AnyPgColumn) =>
        branchId && branchId !== "ALL"
          ? eq(col, branchId)
          : !ctx.isOrgOwner
            ? inArray(col, ctx.allowedBranchIds)
            : undefined;

      const payRows = await tx
        .select({
          payment: payments,
          studentName: students.fullName,
          studentCode: students.studentCode,
          studentMobile: students.mobileE164,
          branchName: branches.name,
          receiptNumber: receipts.receiptNumber,
        })
        .from(payments)
        .innerJoin(students, eq(payments.studentId, students.id))
        .innerJoin(branches, eq(payments.branchId, branches.id))
        .leftJoin(receipts, eq(receipts.paymentId, payments.id))
        .where(
          and(
            eq(payments.organizationId, ctx.organizationId),
            authBranchFilter(payments.branchId),
            fromDate ? gte(payments.paidAt, fromDate) : undefined,
            toDate ? lte(payments.paidAt, toDate) : undefined
          )
        )
        .orderBy(desc(payments.paidAt))
        .limit(300);

      const orderRows = await tx
        .select({
          order: paymentOrders,
          studentName: students.fullName,
          studentMobile: students.mobileE164,
          branchName: branches.name,
        })
        .from(paymentOrders)
        .innerJoin(students, eq(paymentOrders.studentId, students.id))
        .innerJoin(branches, eq(paymentOrders.branchId, branches.id))
        .where(
          and(
            eq(paymentOrders.organizationId, ctx.organizationId),
            authBranchFilter(paymentOrders.branchId),
            fromDate ? gte(paymentOrders.createdAt, fromDate) : undefined,
            toDate ? lte(paymentOrders.createdAt, toDate) : undefined
          )
        )
        .orderBy(desc(paymentOrders.createdAt))
        .limit(150);

      const refundRows = await tx
        .select({
          refund: refunds,
          branchName: branches.name,
        })
        .from(refunds)
        .innerJoin(branches, eq(refunds.branchId, branches.id))
        .where(
          and(
            eq(refunds.organizationId, ctx.organizationId),
            authBranchFilter(refunds.branchId),
            fromDate ? gte(refunds.createdAt, fromDate) : undefined,
            toDate ? lte(refunds.createdAt, toDate) : undefined
          )
        )
        .orderBy(desc(refunds.createdAt))
        .limit(100);

      const membershipRows = await tx
        .select({
          membership: memberships,
          studentName: students.fullName,
          studentCode: students.studentCode,
          studentMobile: students.mobileE164,
          branchName: branches.name,
        })
        .from(memberships)
        .innerJoin(students, eq(memberships.studentId, students.id))
        .innerJoin(branches, eq(memberships.branchId, branches.id))
        .where(
          and(
            eq(memberships.organizationId, ctx.organizationId),
            isNull(students.deletedAt),
            eq(students.status, "ACTIVE"),
            authBranchFilter(memberships.branchId),
            or(eq(memberships.status, "ACTIVE"), eq(memberships.status, "EXPIRED"), eq(memberships.status, "PENDING_PAYMENT"))
          )
        )
        .orderBy(desc(memberships.endDate))
        .limit(300);

      const pendingCashRows = await tx
        .select()
        .from(cashPaymentRequests)
        .where(
          and(
            eq(cashPaymentRequests.organizationId, ctx.organizationId),
            authBranchFilter(cashPaymentRequests.branchId),
            inArray(cashPaymentRequests.status, ["CASH_PENDING", "CASH_SUBMITTED", "CASH_UNDER_VERIFICATION"])
          )
        );

      const waRows = await tx
        .select()
        .from(whatsappMessages)
        .where(
          and(
            eq(whatsappMessages.organizationId, ctx.organizationId),
            authBranchFilter(whatsappMessages.branchId)
          )
        )
        .orderBy(desc(whatsappMessages.createdAt))
        .limit(300);

      const latestWaByStudent = new Map<string, typeof waRows[number]>();
      for (const w of waRows) {
        if (!latestWaByStudent.has(w.studentId)) {
          latestWaByStudent.set(w.studentId, w);
        }
      }

      const payAggRows = await tx
        .select({
          branchId: payments.branchId,
          branchName: branches.name,
          grossPaise: sql<number>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('COMPLETED','PARTIALLY_REFUNDED','REFUNDED') THEN ${payments.amountPaise} ELSE 0 END), 0)::bigint`,
          onlinePaise: sql<number>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('COMPLETED','PARTIALLY_REFUNDED','REFUNDED') AND ${payments.paymentMethod} IN ('RAZORPAY','CASHFREE','OTHER_GATEWAY') THEN ${payments.amountPaise} ELSE 0 END), 0)::bigint`,
          cashPaise: sql<number>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('COMPLETED','PARTIALLY_REFUNDED','REFUNDED') AND ${payments.paymentMethod} = 'CASH' THEN ${payments.amountPaise} ELSE 0 END), 0)::bigint`,
          feePaise: sql<number>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('COMPLETED','PARTIALLY_REFUNDED','REFUNDED') THEN ${payments.gatewayFeePaise} ELSE 0 END), 0)::bigint`,
          gstPaise: sql<number>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('COMPLETED','PARTIALLY_REFUNDED','REFUNDED') THEN ${payments.gatewayGstPaise} ELSE 0 END), 0)::bigint`,
          netPaise: sql<number>`COALESCE(SUM(CASE WHEN ${payments.status} IN ('COMPLETED','PARTIALLY_REFUNDED','REFUNDED') THEN ${payments.netSettlementPaise} ELSE 0 END), 0)::bigint`,
        })
        .from(payments)
        .innerJoin(branches, eq(payments.branchId, branches.id))
        .where(
          and(
            eq(payments.organizationId, ctx.organizationId),
            authBranchFilter(payments.branchId),
            fromDate ? gte(payments.paidAt, fromDate) : undefined,
            toDate ? lte(payments.paidAt, toDate) : undefined
          )
        )
        .groupBy(payments.branchId, branches.name);

      const refundAggRows = await tx
        .select({
          branchId: refunds.branchId,
          branchName: branches.name,
          totalRefundPaise: sql<number>`COALESCE(SUM(${refunds.amountPaise}), 0)::bigint`,
        })
        .from(refunds)
        .innerJoin(branches, eq(refunds.branchId, branches.id))
        .where(
          and(
            eq(refunds.organizationId, ctx.organizationId),
            eq(refunds.status, "COMPLETED"),
            authBranchFilter(refunds.branchId),
            fromDate ? gte(refunds.createdAt, fromDate) : undefined,
            toDate ? lte(refunds.createdAt, toDate) : undefined
          )
        )
        .groupBy(refunds.branchId, branches.name);

      const dueAggRows = await tx
        .select({
          branchId: memberships.branchId,
          branchName: branches.name,
          outstandingDuesPaise: sql<number>`COALESCE(SUM(GREATEST(0, ${memberships.netPayablePaise} - ${memberships.amountPaidPaise})), 0)::bigint`,
        })
        .from(memberships)
        .innerJoin(students, eq(memberships.studentId, students.id))
        .innerJoin(branches, eq(memberships.branchId, branches.id))
        .where(
          and(
            eq(memberships.organizationId, ctx.organizationId),
            isNull(students.deletedAt),
            eq(students.status, "ACTIVE"),
            authBranchFilter(memberships.branchId),
            or(eq(memberships.status, "ACTIVE"), eq(memberships.status, "EXPIRED"), eq(memberships.status, "PENDING_PAYMENT"))
          )
        )
        .groupBy(memberships.branchId, branches.name);

      let grossCollectionPaise = 0;
      let onlineCollectionPaise = 0;
      let cashCollectionPaise = 0;
      let gatewayChargesPaise = 0;
      let gatewayGstPaise = 0;
      let refundAmountPaise = 0;

      const branchStats = new Map<
        string,
        {
          branchId: string;
          branchName: string;
          grossPaise: number;
          onlinePaise: number;
          cashPaise: number;
          netSettlementPaise: number;
          outstandingDuesPaise: number;
        }
      >();

      const getBranchBucket = (bId: string, bName: string) => {
        let bucket = branchStats.get(bId);
        if (!bucket) {
          bucket = {
            branchId: bId,
            branchName: bName,
            grossPaise: 0,
            onlinePaise: 0,
            cashPaise: 0,
            netSettlementPaise: 0,
            outstandingDuesPaise: 0,
          };
          branchStats.set(bId, bucket);
        }
        return bucket;
      };

      for (const agg of payAggRows) {
        const gross = Number(agg.grossPaise);
        const online = Number(agg.onlinePaise);
        const cash = Number(agg.cashPaise);
        const fee = Number(agg.feePaise);
        const gst = Number(agg.gstPaise);
        const net = Number(agg.netPaise);

        grossCollectionPaise += gross;
        onlineCollectionPaise += online;
        cashCollectionPaise += cash;
        gatewayChargesPaise += fee;
        gatewayGstPaise += gst;

        const b = getBranchBucket(agg.branchId, agg.branchName);
        b.grossPaise += gross;
        b.onlinePaise += online;
        b.cashPaise += cash;
        b.netSettlementPaise += net;
      }

      for (const rfAgg of refundAggRows) {
        const refAmt = Number(rfAgg.totalRefundPaise);
        refundAmountPaise += refAmt;
        const b = getBranchBucket(rfAgg.branchId, rfAgg.branchName);
        b.netSettlementPaise -= refAmt;
      }

      let outstandingDuesPaise = 0;
      for (const dAgg of dueAggRows) {
        const dueAmt = Number(dAgg.outstandingDuesPaise);
        outstandingDuesPaise += dueAmt;
        const b = getBranchBucket(dAgg.branchId, dAgg.branchName);
        b.outstandingDuesPaise += dueAmt;
      }

      const monthlyDues: Array<{
        membershipId: string;
        studentId: string;
        studentName: string;
        studentCode: string;
        studentMobile: string;
        branchName: string;
        planName: string;
        endDate: string;
        duePaise: number;
        paymentStatus: string;
      }> = [];
      const overdueMemberships: Array<{
        membershipId: string;
        studentId: string;
        studentName: string;
        studentCode: string;
        studentMobile: string;
        branchName: string;
        planName: string;
        endDate: string;
        daysOverdue: number;
        duePaise: number;
        paymentStatus: string;
        whatsappSent: boolean;
        whatsappTemplate: string | null;
        whatsappStatus: string | null;
      }> = [];

      const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

      for (const mRow of membershipRows) {
        const m = mRow.membership;
        const due = Math.max(0, Number(m.netPayablePaise) - Number(m.amountPaidPaise));

        if (due > 0 || m.paymentStatus !== "PAID") {
          monthlyDues.push({
            membershipId: m.id,
            studentId: m.studentId,
            studentName: mRow.studentName,
            studentCode: mRow.studentCode,
            studentMobile: mRow.studentMobile,
            branchName: mRow.branchName,
            planName: m.planNameSnapshot,
            endDate: m.endDate,
            duePaise: due > 0 ? due : Number(m.baseFeePaise),
            paymentStatus: m.paymentStatus,
          });
        }

        const endMs = new Date(`${m.endDate}T00:00:00Z`).getTime();
        const daysOverdue = Math.round((todayMs - endMs) / (24 * 60 * 60 * 1000));
        if (daysOverdue >= 0 && (due > 0 || m.paymentStatus !== "PAID")) {
          const wa = latestWaByStudent.get(m.studentId);
          overdueMemberships.push({
            membershipId: m.id,
            studentId: m.studentId,
            studentName: mRow.studentName,
            studentCode: mRow.studentCode,
            studentMobile: mRow.studentMobile,
            branchName: mRow.branchName,
            planName: m.planNameSnapshot,
            endDate: m.endDate,
            daysOverdue,
            duePaise: due > 0 ? due : Number(m.baseFeePaise),
            paymentStatus: m.paymentStatus,
            whatsappSent: Boolean(wa),
            whatsappTemplate: wa?.templateKey ?? null,
            whatsappStatus: wa?.deliveryStatus ?? null,
          });
        }
      }

      const pendingCashPaise = pendingCashRows.reduce((s, r) => s + Number(r.amountPaise), 0);
      const netSettlementPaise = Math.max(
        0,
        grossCollectionPaise - gatewayChargesPaise - gatewayGstPaise - refundAmountPaise
      );

      const filteredPayments = payRows.filter((row) => {
        if (method && method !== "ALL") {
          if (method === "ONLINE") {
            const isOnline =
              row.payment.paymentMethod === "RAZORPAY" ||
              row.payment.paymentMethod === "CASHFREE" ||
              row.payment.paymentMethod === "OTHER_GATEWAY";
            if (!isOnline) return false;
          } else if (row.payment.paymentMethod !== method) {
            return false;
          }
        }
        if (status && status !== "ALL" && row.payment.status !== status) {
          return false;
        }
        return true;
      });

      const failedOrders = orderRows.filter((o) => o.order.status === "FAILED");
      const pendingOrders = orderRows.filter(
        (o) => o.order.status === "CREATED" || o.order.status === "PENDING"
      );

      return {
        summary: {
          grossCollectionPaise,
          onlineCollectionPaise,
          cashCollectionPaise,
          gatewayChargesPaise,
          gatewayGstPaise,
          refundAmountPaise,
          netSettlementPaise,
          outstandingDuesPaise,
          pendingCashPaise,
          overdueCount: overdueMemberships.length,
        },
        branchWiseRevenue: Array.from(branchStats.values()),
        payments: filteredPayments.map((r) => ({
          ...r.payment,
          amountPaise: Number(r.payment.amountPaise),
          gatewayFeePaise: Number(r.payment.gatewayFeePaise ?? 0),
          gatewayGstPaise: Number(r.payment.gatewayGstPaise ?? 0),
          netSettlementPaise: Number(r.payment.netSettlementPaise ?? 0),
          studentName: r.studentName,
          studentCode: r.studentCode,
          studentMobile: r.studentMobile,
          branchName: r.branchName,
          receiptNumber: r.receiptNumber,
        })),
        pendingOrders: pendingOrders.map((o) => ({
          ...o.order,
          amountPaise: Number(o.order.amountPaise),
          studentName: o.studentName,
          studentMobile: o.studentMobile,
          branchName: o.branchName,
        })),
        failedOrders: failedOrders.map((o) => ({
          ...o.order,
          amountPaise: Number(o.order.amountPaise),
          studentName: o.studentName,
          studentMobile: o.studentMobile,
          branchName: o.branchName,
        })),
        refunds: refundRows.map((r) => ({
          ...r.refund,
          amountPaise: Number(r.refund.amountPaise),
          branchName: r.branchName,
        })),
        monthlyDues,
        overdueMemberships,
      };
    });

    if (!data) {
      return ok({
        summary: {
          grossCollectionPaise: 0,
          onlineCollectionPaise: 0,
          cashCollectionPaise: 0,
          gatewayChargesPaise: 0,
          gatewayGstPaise: 0,
          refundAmountPaise: 0,
          netSettlementPaise: 0,
          outstandingDuesPaise: 0,
          pendingCashPaise: 0,
          overdueCount: 0,
        },
        branchWiseRevenue: [],
        payments: [],
        pendingOrders: [],
        failedOrders: [],
        refunds: [],
        monthlyDues: [],
        overdueMemberships: [],
      });
    }

    return ok(data);
  } catch (error) {
    return fail(error);
  }
}
