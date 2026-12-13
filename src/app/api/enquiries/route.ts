import { NextRequest } from "next/server";
import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branches, enquiries, membershipPlans } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "students:read" });
    const sp = req.nextUrl.searchParams;
    const branchId = sp.get("branchId");
    const status = sp.get("status"); // ALL | ACTIVE_PENDING | PENDING | JOINED | NOT_JOINED | ARCHIVED
    const q = sp.get("q")?.trim();

    if (branchId && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
    }

    const rows = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) return [];

      const filters = [
        eq(enquiries.organizationId, ctx.organizationId),
        branchId ? eq(enquiries.branchId, branchId) : undefined,
        !ctx.isOrgOwner ? inArray(enquiries.branchId, ctx.allowedBranchIds) : undefined,
      ];

      if (status && status !== "ALL") {
        if (status === "HISTORY") {
          filters.push(inArray(enquiries.status, ["NOT_JOINED", "ARCHIVED"]));
        } else {
          filters.push(eq(enquiries.status, status));
        }
      } else if (!status) {
        // Active enquiries view excludes ARCHIVED/NOT_JOINED by default only when explicitly requested
      }

      if (q) {
        filters.push(
          or(ilike(enquiries.fullName, `%${q}%`), ilike(enquiries.mobileE164, `%${q}%`))
        );
      }

      return tx
        .select({
          enquiry: enquiries,
          branchName: branches.name,
          planName: membershipPlans.name,
        })
        .from(enquiries)
        .innerJoin(branches, eq(enquiries.branchId, branches.id))
        .leftJoin(membershipPlans, eq(enquiries.membershipPlanId, membershipPlans.id))
        .where(and(...filters))
        .orderBy(desc(enquiries.createdAt))
        .limit(150);
    });

    return ok({
      enquiries: rows.map((r) => ({
        ...r.enquiry,
        branchName: r.branchName,
        planName: r.planName,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}
