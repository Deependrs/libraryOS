import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { studentExtensionRequests, memberships, seatAssignments } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const reviewSchema = z.object({
  decision: z.enum(["APPROVE", "DENY"]),
  approvedDays: z.number().int().min(1).max(365).optional(),
  approvedUntilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  adminNote: z.string().max(500).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = reviewSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "memberships:write" });

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [reqRow] = await tx
        .select()
        .from(studentExtensionRequests)
        .where(
          and(
            eq(studentExtensionRequests.id, id),
            eq(studentExtensionRequests.organizationId, ctx.organizationId)
          )
        )
        .limit(1);

      if (!reqRow) throw new AppError("NOT_FOUND", "Extension request not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(reqRow.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }
      if (reqRow.status !== "PENDING") {
        throw new AppError("VALIDATION_ERROR", `Request is already ${reqRow.status}`, 400);
      }

      const now = new Date();
      if (body.decision === "DENY") {
        const [denied] = await tx
          .update(studentExtensionRequests)
          .set({
            status: "DENIED",
            adminNote: body.adminNote ?? "Request declined by library admin",
            reviewedBy: ctx.userId,
            reviewedAt: now,
          })
          .where(eq(studentExtensionRequests.id, id))
          .returning();
        return { request: denied, updatedMembership: null };
      }

      const [mem] = await tx
        .select()
        .from(memberships)
        .where(eq(memberships.id, reqRow.membershipId))
        .limit(1);
      if (!mem) throw new AppError("NOT_FOUND", "Membership not found", 404);

      let updatedMembership = mem;

      if (reqRow.requestType === "MEMBERSHIP_EXTEND") {
        const targetEnd =
          body.approvedUntilDate ??
          reqRow.requestedUntilDate ??
          addDaysISO(mem.endDate, body.approvedDays ?? reqRow.requestedDays ?? 1);

        const [mUpd] = await tx
          .update(memberships)
          .set({ endDate: targetEnd, status: "ACTIVE", updatedAt: now })
          .where(eq(memberships.id, mem.id))
          .returning();
        updatedMembership = mUpd;

        // Extend active reserved seat assignment to match approved date
        await tx
          .update(seatAssignments)
          .set({ endsAt: new Date(`${targetEnd}T23:59:59+05:30`) })
          .where(
            and(
              eq(seatAssignments.organizationId, ctx.organizationId),
              eq(seatAssignments.studentId, reqRow.studentId),
              eq(seatAssignments.status, "ACTIVE"),
              eq(seatAssignments.assignmentType, "RESERVED")
            )
          );
      } else {
        const baseGrace = mem.graceUntil ?? mem.endDate;
        const targetGrace =
          body.approvedUntilDate ??
          reqRow.requestedUntilDate ??
          addDaysISO(baseGrace, body.approvedDays ?? reqRow.requestedDays ?? 1);

        const [mUpd] = await tx
          .update(memberships)
          .set({ graceUntil: targetGrace, updatedAt: now })
          .where(eq(memberships.id, mem.id))
          .returning();
        updatedMembership = mUpd;
      }

      const [approved] = await tx
        .update(studentExtensionRequests)
        .set({
          status: "APPROVED",
          adminNote: body.adminNote ?? "Approved",
          reviewedBy: ctx.userId,
          reviewedAt: now,
        })
        .where(eq(studentExtensionRequests.id, id))
        .returning();

      return { request: approved, updatedMembership };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: `extension_request.${body.decision.toLowerCase()}`,
      entityType: "student_extension_request",
      entityId: id,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
