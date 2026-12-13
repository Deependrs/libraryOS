import { NextRequest } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { studentExtensionRequests, students, memberships } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "memberships:read" });
    const branchId = req.nextUrl.searchParams.get("branchId");
    const status = req.nextUrl.searchParams.get("status");

    const rows = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) return [];
      return tx
        .select({
          request: studentExtensionRequests,
          studentName: students.fullName,
          studentCode: students.studentCode,
          studentMobile: students.mobileE164,
          planName: memberships.planNameSnapshot,
          currentEndDate: memberships.endDate,
          currentGraceUntil: memberships.graceUntil,
        })
        .from(studentExtensionRequests)
        .innerJoin(students, eq(studentExtensionRequests.studentId, students.id))
        .innerJoin(memberships, eq(studentExtensionRequests.membershipId, memberships.id))
        .where(
          and(
            eq(studentExtensionRequests.organizationId, ctx.organizationId),
            branchId ? eq(studentExtensionRequests.branchId, branchId) : undefined,
            !ctx.isOrgOwner ? inArray(studentExtensionRequests.branchId, ctx.allowedBranchIds) : undefined,
            status ? eq(studentExtensionRequests.status, status) : undefined
          )
        )
        .orderBy(desc(studentExtensionRequests.createdAt))
        .limit(100);
    });

    return ok({ requests: rows });
  } catch (error) {
    return fail(error);
  }
}
