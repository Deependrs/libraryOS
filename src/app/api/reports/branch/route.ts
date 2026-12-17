import { NextRequest } from "next/server";
import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  seats,
  seatCategories,
  seatAssignments,
  students,
  memberships,
  payments,
  paymentTransactions,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const branchId = req.nextUrl.searchParams.get("branchId");
    if (!branchId) throw new AppError("VALIDATION_ERROR", "branchId is required", 400);

    const ctx = await requireTenantContext({ permission: "reports:branch", branchId });
    const istDateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const next7Str = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const monthStart = new Date(`${istDateStr.slice(0, 7)}-01T00:00:00+05:30`);
    const dayStart = new Date(`${istDateStr}T00:00:00+05:30`);

    const report = await withTenant(ctx.organizationId, async (tx) => {
      const seatStats = await tx
        .select({
          total: sql<number>`count(*)::int`,
          occupied: sql<number>`count(*) FILTER (WHERE ${seats.status} = 'OCCUPIED')::int`,
          available: sql<number>`count(*) FILTER (WHERE ${seats.status} = 'AVAILABLE')::int`,
          reservedTotal: sql<number>`count(*) FILTER (WHERE ${seatCategories.isReservedType} = true)::int`,
          reservedOccupied: sql<number>`count(*) FILTER (WHERE ${seatCategories.isReservedType} = true AND ${seats.status} = 'OCCUPIED')::int`,
          reservedAvailable: sql<number>`count(*) FILTER (WHERE ${seatCategories.isReservedType} = true AND ${seats.status} = 'AVAILABLE')::int`,
          nonReservedTotal: sql<number>`count(*) FILTER (WHERE ${seatCategories.isReservedType} = false)::int`,
          nonReservedAvailable: sql<number>`count(*) FILTER (WHERE ${seatCategories.isReservedType} = false AND ${seats.status} = 'AVAILABLE')::int`,
        })
        .from(seats)
        .innerJoin(seatCategories, eq(seats.categoryId, seatCategories.id))
        .where(
          and(
            eq(seats.organizationId, ctx.organizationId),
            eq(seats.branchId, branchId),
            eq(seats.isArchived, false)
          )
        );

      const studentStats = await tx
        .select({
          activeStudents: sql<number>`count(*) FILTER (WHERE ${students.status} = 'ACTIVE')::int`,
          totalStudents: sql<number>`count(*)::int`,
          reservedStudents: sql<number>`count(*) FILTER (WHERE ${students.status} = 'ACTIVE' AND (
            EXISTS (
              SELECT 1 FROM ${seatAssignments} sa
              WHERE sa.student_id = ${students.id}
                AND sa.organization_id = ${ctx.organizationId}
                AND sa.status = 'ACTIVE'
                AND sa.assignment_type = 'RESERVED'
            )
            OR (
              COALESCE(${students.notes}, '') ILIKE '%Reserved%'
              AND COALESCE(${students.notes}, '') NOT ILIKE '%Non-Reserved%'
            )
            OR EXISTS (
              SELECT 1 FROM ${memberships} m
              WHERE m.student_id = ${students.id}
                AND m.organization_id = ${ctx.organizationId}
                AND m.status = 'ACTIVE'
                AND m.plan_name_snapshot ILIKE '%Reserved%'
                AND m.plan_name_snapshot NOT ILIKE '%Non-Reserved%'
            )
          ))::int`,
          nonReservedStudents: sql<number>`count(*) FILTER (WHERE ${students.status} = 'ACTIVE' AND (
            NOT EXISTS (
              SELECT 1 FROM ${seatAssignments} sa
              WHERE sa.student_id = ${students.id}
                AND sa.organization_id = ${ctx.organizationId}
                AND sa.status = 'ACTIVE'
                AND sa.assignment_type = 'RESERVED'
            )
            AND (
              COALESCE(${students.notes}, '') ILIKE '%Non-Reserved%'
              OR EXISTS (
                SELECT 1 FROM ${memberships} m
                WHERE m.student_id = ${students.id}
                  AND m.organization_id = ${ctx.organizationId}
                  AND m.status = 'ACTIVE'
                  AND m.plan_name_snapshot ILIKE '%Non-Reserved%'
              )
              OR EXISTS (
                SELECT 1 FROM ${seatAssignments} sa2
                WHERE sa2.student_id = ${students.id}
                  AND sa2.organization_id = ${ctx.organizationId}
                  AND sa2.status = 'ACTIVE'
                  AND sa2.assignment_type = 'NON_RESERVED'
              )
            )
          ))::int`,
        })
        .from(students)
        .where(
          and(
            eq(students.organizationId, ctx.organizationId),
            eq(students.branchId, branchId),
            isNull(students.deletedAt)
          )
        );

      const membershipStats = await tx
        .select({
          expiredCount: sql<number>`count(*) FILTER (WHERE ${memberships.endDate} < ${istDateStr} AND ${memberships.status} = 'ACTIVE')::int`,
          upcomingRenewals7d: sql<number>`count(*) FILTER (WHERE ${memberships.endDate} BETWEEN ${istDateStr} AND ${next7Str} AND ${memberships.status} = 'ACTIVE')::int`,
          pendingDuesPaise: sql<number>`COALESCE(SUM(GREATEST(0, ${memberships.netPayablePaise} - ${memberships.amountPaidPaise})) FILTER (WHERE ${memberships.status} <> 'CANCELLED'), 0)::bigint`,
        })
        .from(memberships)
        .where(and(eq(memberships.organizationId, ctx.organizationId), eq(memberships.branchId, branchId)));

      const dailyCollection = await tx
        .select({
          totalPaise: sql<number>`COALESCE(SUM(${paymentTransactions.signedAmountPaise}), 0)::bigint`,
        })
        .from(paymentTransactions)
        .where(
          and(
            eq(paymentTransactions.organizationId, ctx.organizationId),
            eq(paymentTransactions.branchId, branchId),
            gte(paymentTransactions.createdAt, dayStart)
          )
        );

      const monthlyRevenue = await tx
        .select({
          totalPaise: sql<number>`COALESCE(SUM(${paymentTransactions.signedAmountPaise}), 0)::bigint`,
        })
        .from(paymentTransactions)
        .where(
          and(
            eq(paymentTransactions.organizationId, ctx.organizationId),
            eq(paymentTransactions.branchId, branchId),
            gte(paymentTransactions.createdAt, monthStart)
          )
        );

      const methodBreakdown = await tx
        .select({
          paymentMethod: payments.paymentMethod,
          verificationSource: payments.verificationSource,
          count: sql<number>`count(*)::int`,
          totalPaise: sql<number>`COALESCE(SUM(${payments.amountPaise}), 0)::bigint`,
        })
        .from(payments)
        .where(
          and(
            eq(payments.organizationId, ctx.organizationId),
            eq(payments.branchId, branchId),
            gte(payments.paidAt, monthStart),
            lte(payments.paidAt, new Date())
          )
        )
        .groupBy(payments.paymentMethod, payments.verificationSource);

      const slotRows = await tx
        .select({
          shiftCode: sql<string>`UPPER(COALESCE(${memberships.selectedShift}, 'FULL_TIME'))`,
          activeCount: sql<number>`count(DISTINCT ${memberships.studentId})::int`,
        })
        .from(memberships)
        .innerJoin(
          students,
          and(
            eq(memberships.studentId, students.id),
            isNull(students.deletedAt),
            eq(students.status, "ACTIVE")
          )
        )
        .where(
          and(
            eq(memberships.organizationId, ctx.organizationId),
            eq(memberships.branchId, branchId),
            eq(memberships.status, "ACTIVE")
          )
        )
        .groupBy(sql`UPPER(COALESCE(${memberships.selectedShift}, 'FULL_TIME'))`);

      const slotCounts = {
        morning: 0,
        evening: 0,
        night: 0,
        fullTime: 0,
        halfTime: 0,
      };
      for (const row of slotRows) {
        if (row.shiftCode === "MORNING") slotCounts.morning = row.activeCount;
        else if (row.shiftCode === "EVENING") slotCounts.evening = row.activeCount;
        else if (row.shiftCode === "NIGHT") slotCounts.night = row.activeCount;
        else if (row.shiftCode === "HALF_TIME") slotCounts.halfTime = row.activeCount;
        else slotCounts.fullTime += row.activeCount;
      }

      const totalSeats = seatStats[0]?.total ?? 0;
      const occupiedSeats = seatStats[0]?.occupied ?? 0;

      return {
        branchId,
        slots: slotCounts,
        seats: {
          total: totalSeats,
          occupied: occupiedSeats,
          available: seatStats[0]?.available ?? 0,
          occupancyPct: totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 1000) / 10 : 0,
          reservedTotal: seatStats[0]?.reservedTotal ?? 0,
          reservedOccupied: seatStats[0]?.reservedOccupied ?? 0,
          reservedAvailable: seatStats[0]?.reservedAvailable ?? 0,
          nonReservedTotal: seatStats[0]?.nonReservedTotal ?? 0,
          nonReservedAvailable: seatStats[0]?.nonReservedAvailable ?? 0,
        },
        students: {
          active: studentStats[0]?.activeStudents ?? 0,
          total: studentStats[0]?.totalStudents ?? 0,
          reserved: studentStats[0]?.reservedStudents ?? 0,
          nonReserved: studentStats[0]?.nonReservedStudents ?? 0,
        },
        memberships: {
          expiredCount: membershipStats[0]?.expiredCount ?? 0,
          upcomingRenewals7d: membershipStats[0]?.upcomingRenewals7d ?? 0,
          pendingDuesPaise: Number(membershipStats[0]?.pendingDuesPaise ?? 0),
        },
        finance: {
          dailyCollectionPaise: Number(dailyCollection[0]?.totalPaise ?? 0),
          monthlyRevenuePaise: Number(monthlyRevenue[0]?.totalPaise ?? 0),
          methodBreakdown,
        },
      };
    });

    return ok({ report });
  } catch (error) {
    return fail(error);
  }
}
