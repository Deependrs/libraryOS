import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { memberships, studentExtensionRequests } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireStudentContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET() {
  try {
    const ctx = await requireStudentContext();
    const rows = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select()
        .from(studentExtensionRequests)
        .where(
          and(
            eq(studentExtensionRequests.organizationId, ctx.organizationId),
            eq(studentExtensionRequests.studentId, ctx.studentId)
          )
        )
        .orderBy(desc(studentExtensionRequests.createdAt))
    );
    return ok({ requests: rows });
  } catch (error) {
    return fail(error);
  }
}

const createExtensionRequestSchema = z
  .object({
    membershipId: z.string().uuid(),
    requestType: z.enum(["MEMBERSHIP_EXTEND", "RENEWAL_GRACE_EXTEND"]),
    requestedDays: z
      .number()
      .int()
      .min(2, "Extension must be at least 2 days")
      .max(4, "Extension limit is maximum 4 days")
      .optional(),
    requestedUntilDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    reason: z.string().trim().min(5, "Please explain your reason clearly").max(1000),
  })
  .refine((d) => d.requestedDays !== undefined || d.requestedUntilDate !== undefined, {
    message: "Select 2, 3, or 4 days",
  });

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireStudentContext();
    const body = createExtensionRequestSchema.parse(await req.json());

    const created = await withTenant(ctx.organizationId, async (tx) => {
      // Strictly ensure the membership belongs to THIS student in THIS organization
      const [mem] = await tx
        .select()
        .from(memberships)
        .where(
          and(
            eq(memberships.id, body.membershipId),
            eq(memberships.studentId, ctx.studentId),
            eq(memberships.organizationId, ctx.organizationId)
          )
        )
        .limit(1);

      if (!mem) {
        throw new AppError("NOT_FOUND", "Membership record not found for your account", 404);
      }

      let resolvedDays = body.requestedDays ?? null;
      if (body.requestedUntilDate) {
        const endMs = new Date(`${mem.endDate}T00:00:00Z`).getTime();
        const targetMs = new Date(`${body.requestedUntilDate}T00:00:00Z`).getTime();
        const diffDays = Math.round((targetMs - endMs) / (24 * 60 * 60 * 1000));
        if (diffDays < 2 || diffDays > 4) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Extension date must be 2, 3, or 4 days past your current end date.",
            422
          );
        }
        resolvedDays = resolvedDays ?? diffDays;
      }
      if (resolvedDays === null || resolvedDays < 2 || resolvedDays > 4) {
        throw new AppError("VALIDATION_ERROR", "Extension limit is 2, 3, or maximum 4 days.", 422);
      }

      const [ins] = await tx
        .insert(studentExtensionRequests)
        .values({
          organizationId: ctx.organizationId,
          branchId: mem.branchId,
          studentId: ctx.studentId,
          membershipId: mem.id,
          requestType: body.requestType,
          requestedDays: resolvedDays,
          requestedUntilDate: body.requestedUntilDate ?? null,
          reason: body.reason,
          status: "PENDING",
        })
        .returning();

      return ins;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.studentId,
      action: `student.extension_requested_${body.requestType.toLowerCase()}`,
      entityType: "student_extension_request",
      entityId: created.id,
    });

    return ok({ request: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
