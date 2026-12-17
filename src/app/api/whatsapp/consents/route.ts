import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  notificationPreferences,
  students,
  whatsappAuditLogs,
  whatsappConsents,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";

const consentSchema = z.object({
  studentId: z.string().uuid(),
  utilityOptIn: z.boolean(),
  marketingOptIn: z.boolean(),
  optOutReason: z.string().max(240).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "whatsapp:send" });
    const body = consentSchema.parse(await req.json());

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [st] = await tx
        .select({ id: students.id, branchId: students.branchId })
        .from(students)
        .where(and(eq(students.id, body.studentId), eq(students.organizationId, ctx.organizationId)))
        .limit(1);
      if (!st) throw new AppError("NOT_FOUND", "Student not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(st.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch for this student", 403);
      }

      const isOptOut = !body.utilityOptIn && !body.marketingOptIn;
      const now = new Date();

      const [consent] = await tx
        .insert(whatsappConsents)
        .values({
          organizationId: ctx.organizationId,
          studentId: body.studentId,
          utilityOptIn: body.utilityOptIn,
          marketingOptIn: body.marketingOptIn,
          consentSource: "ADMIN_CONSOLE",
          capturedAt: isOptOut ? null : now,
          optedOutAt: isOptOut ? now : null,
          optOutReason: isOptOut ? body.optOutReason || "ADMIN_OPT_OUT" : null,
        })
        .onConflictDoUpdate({
          target: [whatsappConsents.organizationId, whatsappConsents.studentId],
          set: {
            utilityOptIn: body.utilityOptIn,
            marketingOptIn: body.marketingOptIn,
            optedOutAt: isOptOut ? now : null,
            optOutReason: isOptOut ? body.optOutReason || "ADMIN_OPT_OUT" : null,
            updatedAt: now,
          },
        })
        .returning();

      await tx
        .insert(notificationPreferences)
        .values({
          organizationId: ctx.organizationId,
          studentId: body.studentId,
          whatsappOptIn: body.utilityOptIn,
          consentCapturedAt: body.utilityOptIn ? now : null,
          optedOutAt: isOptOut ? now : null,
          optOutReason: isOptOut ? body.optOutReason || "ADMIN_OPT_OUT" : null,
        })
        .onConflictDoUpdate({
          target: [notificationPreferences.organizationId, notificationPreferences.studentId],
          set: {
            whatsappOptIn: body.utilityOptIn,
            consentCapturedAt: body.utilityOptIn ? now : null,
            optedOutAt: isOptOut ? now : null,
            optOutReason: isOptOut ? body.optOutReason || "ADMIN_OPT_OUT" : null,
          },
        });

      await tx.insert(whatsappAuditLogs).values({
        organizationId: ctx.organizationId,
        actorType: "TENANT_USER",
        actorId: ctx.userId,
        action: "whatsapp.consent.updated",
        entityType: "student",
        entityId: body.studentId,
        details: {
          utilityOptIn: body.utilityOptIn,
          marketingOptIn: body.marketingOptIn,
        },
      });

      return consent;
    });

    return ok({ consent: updated });
  } catch (error) {
    return fail(error);
  }
}
