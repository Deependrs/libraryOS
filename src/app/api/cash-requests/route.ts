import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  branches,
  cashCollections,
  cashPaymentRequests,
  cashReconciliations,
  librarySettings,
  students,
  users,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "payments:read" });
    const sp = req.nextUrl.searchParams;
    const branchId = sp.get("branchId");
    const status = sp.get("status");
    const q = sp.get("q")?.trim();

    if (branchId && branchId !== "ALL" && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
    }

    const istDateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const dayStart = new Date(`${istDateStr}T00:00:00+05:30`);

    const data = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return { requests: [], summary: null, branchWise: [], reconciliations: [], branchSettings: null };
      }

      const branchFilter =
        branchId && branchId !== "ALL"
          ? eq(cashPaymentRequests.branchId, branchId)
          : !ctx.isOrgOwner
            ? inArray(cashPaymentRequests.branchId, ctx.allowedBranchIds)
            : undefined;

      const allReqRows = await tx
        .select({
          request: cashPaymentRequests,
          studentName: students.fullName,
          studentCode: students.studentCode,
          studentMobile: students.mobileE164,
          branchName: branches.name,
        })
        .from(cashPaymentRequests)
        .innerJoin(students, eq(cashPaymentRequests.studentId, students.id))
        .innerJoin(branches, eq(cashPaymentRequests.branchId, branches.id))
        .where(and(eq(cashPaymentRequests.organizationId, ctx.organizationId), branchFilter))
        .orderBy(desc(cashPaymentRequests.createdAt))
        .limit(200);

      const userIds = Array.from(
        new Set(
          allReqRows
            .flatMap((r) => [r.request.collectedBy, r.request.verifiedBy])
            .filter((x): x is string => Boolean(x))
        )
      );
      const userMap = new Map<string, string>();
      if (userIds.length > 0) {
        const uRows = await tx
          .select({ id: users.id, fullName: users.fullName })
          .from(users)
          .where(inArray(users.id, userIds));
        uRows.forEach((u) => userMap.set(u.id, u.fullName));
      }

      const filteredRequests = allReqRows
        .filter((r) => {
          if (status && status !== "ALL" && r.request.status !== status) return false;
          if (q) {
            const ql = q.toLowerCase();
            return (
              r.request.paymentCode.toLowerCase().includes(ql) ||
              r.studentName.toLowerCase().includes(ql) ||
              r.studentMobile.includes(q)
            );
          }
          return true;
        })
        .map((r) => ({
          ...r.request,
          amountPaise: Number(r.request.amountPaise),
          countedAmountPaise: r.request.countedAmountPaise ? Number(r.request.countedAmountPaise) : null,
          studentName: r.studentName,
          studentCode: r.studentCode,
          studentMobile: r.studentMobile,
          branchName: r.branchName,
          collectedByName: r.request.collectedBy ? userMap.get(r.request.collectedBy) ?? null : null,
          verifiedByName: r.request.verifiedBy ? userMap.get(r.request.verifiedBy) ?? null : null,
        }));

      let pendingCashPaise = 0;
      let pendingCashCount = 0;
      let pendingVerificationCount = 0;
      let rejectedCount = 0;
      let totalCashCollectionPaise = 0;
      let cashCollectedTodayPaise = 0;

      const branchTotalsMap = new Map<string, { branchId: string; branchName: string; totalPaise: number; pendingPaise: number }>();

      for (const r of allReqRows) {
        const amt = Number(r.request.amountPaise);
        const entry = branchTotalsMap.get(r.request.branchId) ?? {
          branchId: r.request.branchId,
          branchName: r.branchName,
          totalPaise: 0,
          pendingPaise: 0,
        };

        if (r.request.status === "CASH_PENDING" || r.request.status === "CASH_SUBMITTED") {
          pendingCashCount += 1;
          pendingCashPaise += amt;
          entry.pendingPaise += amt;
        } else if (r.request.status === "CASH_UNDER_VERIFICATION") {
          pendingVerificationCount += 1;
          pendingCashPaise += amt;
          entry.pendingPaise += amt;
        } else if (r.request.status === "CASH_REJECTED") {
          rejectedCount += 1;
        } else if (r.request.status === "CASH_SUCCESS") {
          const confirmedAmt = Number(r.request.countedAmountPaise ?? amt);
          totalCashCollectionPaise += confirmedAmt;
          entry.totalPaise += confirmedAmt;
          if (r.request.verifiedAt && r.request.verifiedAt >= dayStart) {
            cashCollectedTodayPaise += confirmedAmt;
          }
        }
        branchTotalsMap.set(r.request.branchId, entry);
      }

      const recRows = await tx
        .select({
          rec: cashReconciliations,
          branchName: branches.name,
        })
        .from(cashReconciliations)
        .innerJoin(branches, eq(cashReconciliations.branchId, branches.id))
        .where(
          and(
            eq(cashReconciliations.organizationId, ctx.organizationId),
            branchId && branchId !== "ALL"
              ? eq(cashReconciliations.branchId, branchId)
              : !ctx.isOrgOwner
                ? inArray(cashReconciliations.branchId, ctx.allowedBranchIds)
                : undefined
          )
        )
        .orderBy(desc(cashReconciliations.createdAt))
        .limit(20);

      let branchSettings = null;
      if (branchId && branchId !== "ALL") {
        const [st] = await tx
          .select()
          .from(librarySettings)
          .where(
            and(
              eq(librarySettings.organizationId, ctx.organizationId),
              eq(librarySettings.branchId, branchId)
            )
          )
          .limit(1);
        branchSettings = st ?? null;
      }

      return {
        requests: filteredRequests,
        summary: {
          pendingCashCount,
          pendingCashPaise,
          pendingVerificationCount,
          cashCollectedTodayPaise,
          totalCashCollectionPaise,
          rejectedCount,
        },
        branchWise: Array.from(branchTotalsMap.values()),
        reconciliations: recRows.map((x) => ({
          ...x.rec,
          expectedPaise: Number(x.rec.expectedPaise),
          countedPaise: Number(x.rec.countedPaise),
          variancePaise: Number(x.rec.variancePaise),
          branchName: x.branchName,
        })),
        branchSettings,
      };
    });

    return ok(data);
  } catch (error) {
    return fail(error);
  }
}

const reconcileSchema = z.object({
  branchId: z.string().uuid(),
  countedPaise: z.number().int().min(0),
  notes: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = reconcileSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "payments:write", branchId: body.branchId });

    const istDateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const dayStart = new Date(`${istDateStr}T00:00:00+05:30`);

    const rec = await withTenant(ctx.organizationId, async (tx) => {
      const [sumRow] = await tx
        .select({
          expected: sql<number>`COALESCE(SUM(${cashCollections.actualCountedPaise}), 0)::bigint`,
        })
        .from(cashCollections)
        .where(
          and(
            eq(cashCollections.organizationId, ctx.organizationId),
            eq(cashCollections.branchId, body.branchId),
            gte(cashCollections.createdAt, dayStart)
          )
        );

      const expectedPaise = Number(sumRow?.expected ?? 0);
      const variancePaise = body.countedPaise - expectedPaise;

      const [row] = await tx
        .insert(cashReconciliations)
        .values({
          organizationId: ctx.organizationId,
          branchId: body.branchId,
          reconciliationDate: istDateStr,
          expectedPaise,
          countedPaise: body.countedPaise,
          variancePaise,
          reconciledBy: ctx.userId,
          notes: body.notes?.trim() || null,
        })
        .returning();

      return {
        ...row,
        expectedPaise: Number(row.expectedPaise),
        countedPaise: Number(row.countedPaise),
        variancePaise: Number(row.variancePaise),
      };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "cash.reconciled",
      entityType: "cash_reconciliation",
      entityId: rec.id,
      metadata: { branchId: body.branchId, variancePaise: rec.variancePaise },
    });

    return ok({ reconciliation: rec }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
