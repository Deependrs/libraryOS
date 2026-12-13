import { and, eq, isNull, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branches, seats, students, paymentTransactions } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "reports:org" });
    await assertFeatureEnabled(ctx.organizationId, "branch_analytics");

    const report = await withTenant(ctx.organizationId, async (tx) => {
      const branchList = await tx
        .select()
        .from(branches)
        .where(and(eq(branches.organizationId, ctx.organizationId), eq(branches.status, "ACTIVE")));

      const seatByBranch = await tx
        .select({
          branchId: seats.branchId,
          totalSeats: sql<number>`count(*)::int`,
          occupiedSeats: sql<number>`count(*) FILTER (WHERE ${seats.status} = 'OCCUPIED')::int`,
        })
        .from(seats)
        .where(and(eq(seats.organizationId, ctx.organizationId), eq(seats.isArchived, false)))
        .groupBy(seats.branchId);

      const studentsByBranch = await tx
        .select({
          branchId: students.branchId,
          activeStudents: sql<number>`count(*) FILTER (WHERE ${students.status} = 'ACTIVE')::int`,
        })
        .from(students)
        .where(and(eq(students.organizationId, ctx.organizationId), isNull(students.deletedAt)))
        .groupBy(students.branchId);

      const revByBranch = await tx
        .select({
          branchId: paymentTransactions.branchId,
          totalRevenuePaise: sql<number>`COALESCE(SUM(${paymentTransactions.signedAmountPaise}), 0)::bigint`,
        })
        .from(paymentTransactions)
        .where(eq(paymentTransactions.organizationId, ctx.organizationId))
        .groupBy(paymentTransactions.branchId);

      const comparison = branchList.map((b) => {
        const s = seatByBranch.find((x) => x.branchId === b.id);
        const st = studentsByBranch.find((x) => x.branchId === b.id);
        const rev = revByBranch.find((x) => x.branchId === b.id);
        const totalSeats = s?.totalSeats ?? 0;
        const occupiedSeats = s?.occupiedSeats ?? 0;
        return {
          branchId: b.id,
          branchName: b.name,
          branchCode: b.code,
          totalSeats,
          occupiedSeats,
          occupancyPct: totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 1000) / 10 : 0,
          activeStudents: st?.activeStudents ?? 0,
          totalRevenuePaise: Number(rev?.totalRevenuePaise ?? 0),
        };
      });

      return {
        totals: {
          branches: comparison.length,
          totalSeats: comparison.reduce((a, c) => a + c.totalSeats, 0),
          occupiedSeats: comparison.reduce((a, c) => a + c.occupiedSeats, 0),
          activeStudents: comparison.reduce((a, c) => a + c.activeStudents, 0),
          consolidatedRevenuePaise: comparison.reduce((a, c) => a + c.totalRevenuePaise, 0),
        },
        branches: comparison,
      };
    });

    return ok({ report });
  } catch (error) {
    return fail(error);
  }
}
