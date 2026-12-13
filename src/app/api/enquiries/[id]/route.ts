import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { enquiries, enquiryFollowups, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

const patchEnquirySchema = z.object({
  action: z.enum(["CHECK_JOIN", "MARK_NOT_JOINED", "MARK_ARCHIVED", "ADD_FOLLOWUP"]),
  reason: z.string().max(400).optional(),
  note: z.string().max(400).optional(),
  nextFollowupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = patchEnquirySchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "students:write" });

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [enquiry] = await tx
        .select()
        .from(enquiries)
        .where(and(eq(enquiries.id, id), eq(enquiries.organizationId, ctx.organizationId)))
        .limit(1);

      if (!enquiry) throw new AppError("NOT_FOUND", "Enquiry not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(enquiry.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      if (body.action === "CHECK_JOIN") {
        // Check mobile & tenant isolation to prevent duplicate admissions
        const [existingStudent] = await tx
          .select({
            id: students.id,
            fullName: students.fullName,
            studentCode: students.studentCode,
          })
          .from(students)
          .where(
            and(
              eq(students.organizationId, ctx.organizationId),
              eq(students.mobileE164, enquiry.mobileE164),
              isNull(students.deletedAt)
            )
          )
          .limit(1);

        if (existingStudent) {
          return {
            alreadyRegistered: true,
            message: "Student Already Registered",
            existingStudent,
            enquiry,
          };
        }

        // Do NOT mark JOINED until actual admission + membership activation succeeds
        return {
          alreadyRegistered: false,
          proceedToAdmission: true,
          enquiry,
        };
      }

      if (body.action === "MARK_NOT_JOINED") {
        const [updated] = await tx
          .update(enquiries)
          .set({
            status: "NOT_JOINED",
            notJoinedReason: body.reason?.trim() || "Marked not joined",
            updatedAt: new Date(),
          })
          .where(eq(enquiries.id, enquiry.id))
          .returning();
        return { enquiry: updated };
      }

      if (body.action === "MARK_ARCHIVED") {
        const [updated] = await tx
          .update(enquiries)
          .set({
            status: "ARCHIVED",
            updatedAt: new Date(),
          })
          .where(eq(enquiries.id, enquiry.id))
          .returning();
        return { enquiry: updated };
      }

      // ADD_FOLLOWUP
      if (!body.note?.trim()) {
        throw new AppError("VALIDATION_ERROR", "Follow-up note is required", 400);
      }
      const [followup] = await tx
        .insert(enquiryFollowups)
        .values({
          organizationId: ctx.organizationId,
          enquiryId: enquiry.id,
          createdBy: ctx.userId,
          note: body.note.trim(),
          nextFollowupDate: body.nextFollowupDate ?? null,
        })
        .returning();

      return { followup, enquiry };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: `enquiry.${body.action.toLowerCase()}`,
      entityType: "enquiry",
      entityId: id,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
