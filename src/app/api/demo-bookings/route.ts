import { NextRequest } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branches, demoBookings } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "branches:read" });
    const branchId = req.nextUrl.searchParams.get("branchId");

    const rows = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) return [];
      return tx
        .select({
          booking: demoBookings,
          branchName: branches.name,
        })
        .from(demoBookings)
        .innerJoin(branches, eq(demoBookings.branchId, branches.id))
        .where(
          and(
            eq(demoBookings.organizationId, ctx.organizationId),
            branchId ? eq(demoBookings.branchId, branchId) : undefined,
            !ctx.isOrgOwner ? inArray(demoBookings.branchId, ctx.allowedBranchIds) : undefined
          )
        )
        .orderBy(desc(demoBookings.createdAt))
        .limit(100);
    });

    const bookings = rows.map((r) => ({
      ...r.booking,
      feePaiseSnapshot: Number(r.booking.feePaiseSnapshot ?? 0),
      branchName: r.branchName,
    }));

    return ok({ bookings });
  } catch (error) {
    return fail(error);
  }
}
