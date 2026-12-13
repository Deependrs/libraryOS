import { NextRequest } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { whatsappMessages, students } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "whatsapp:read" });
    const branchId = req.nextUrl.searchParams.get("branchId");

    const rows = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select({
          message: whatsappMessages,
          studentName: students.fullName,
          studentCode: students.studentCode,
        })
        .from(whatsappMessages)
        .innerJoin(students, eq(whatsappMessages.studentId, students.id))
        .where(
          and(
            eq(whatsappMessages.organizationId, ctx.organizationId),
            branchId ? eq(whatsappMessages.branchId, branchId) : undefined,
            !ctx.isOrgOwner && ctx.allowedBranchIds.length > 0
              ? inArray(whatsappMessages.branchId, ctx.allowedBranchIds)
              : undefined
          )
        )
        .orderBy(desc(whatsappMessages.createdAt))
        .limit(100)
    );

    return ok({ messages: rows });
  } catch (error) {
    return fail(error);
  }
}
