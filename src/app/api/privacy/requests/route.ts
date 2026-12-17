import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  dataPrivacyRequests,
  students,
  memberships,
  payments,
  notificationPreferences,
  seatHolds,
  whatsappConsents,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { decrementQuota } from "@/server/entitlements/engine";
import { recordAuditLog } from "@/server/audit/logger";
import { deleteStorageObject } from "@/server/storage/blob-driver";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "privacy:manage" });
    const requests = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select()
        .from(dataPrivacyRequests)
        .where(eq(dataPrivacyRequests.organizationId, ctx.organizationId))
        .orderBy(desc(dataPrivacyRequests.createdAt))
    );
    return ok({ requests });
  } catch (error) {
    return fail(error);
  }
}

const createPrivacySchema = z.object({
  studentId: z.string().uuid(),
  requestType: z.enum(["ACCESS_EXPORT", "CORRECTION", "DELETION_ANONYMIZE"]),
  notes: z.string().max(1000).optional(),
});

/**
 * Executes Indian DPDP Act technical workflows:
 * - ACCESS_EXPORT: Returns machine-readable JSON dossier for the student.
 * - DELETION_ANONYMIZE: Scrubs student PII while preserving anonymized financial ledger rows.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "privacy:manage" });
    const body = createPrivacySchema.parse(await req.json());

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [student] = await tx
        .select()
        .from(students)
        .where(and(eq(students.id, body.studentId), eq(students.organizationId, ctx.organizationId)))
        .limit(1);

      if (!student) throw new AppError("NOT_FOUND", "Student not found", 404);

      if (body.requestType === "ACCESS_EXPORT") {
        const mems = await tx
          .select()
          .from(memberships)
          .where(and(eq(memberships.studentId, student.id), eq(memberships.organizationId, ctx.organizationId)));
        const pays = await tx
          .select()
          .from(payments)
          .where(and(eq(payments.studentId, student.id), eq(payments.organizationId, ctx.organizationId)));
        const [prefs] = await tx
          .select()
          .from(notificationPreferences)
          .where(
            and(
              eq(notificationPreferences.studentId, student.id),
              eq(notificationPreferences.organizationId, ctx.organizationId)
            )
          )
          .limit(1);

        const [reqRow] = await tx
          .insert(dataPrivacyRequests)
          .values({
            organizationId: ctx.organizationId,
            studentId: student.id,
            requestType: "ACCESS_EXPORT",
            status: "COMPLETED",
            requestedBy: ctx.userId,
            resolvedBy: ctx.userId,
            notes: body.notes ?? null,
            resolvedAt: new Date(),
          })
          .returning();

        const { passwordHash: _pw, aadhaarDocKey: _doc, ...safeStudent } = student;
        void _pw;
        void _doc;
        return {
          request: reqRow,
          exportData: { student: safeStudent, notificationPreferences: prefs ?? null, memberships: mems, payments: pays },
        };
      }

      if (body.requestType === "DELETION_ANONYMIZE") {
        const now = new Date();
        await tx
          .update(students)
          .set({
            fullName: "Anonymized Student",
            mobileE164: `+00${student.id.slice(0, 10)}`,
            whatsappE164: null,
            email: null,
            passwordHash: null,
            photoObjectKey: null,
            aadhaarLast4: null,
            aadhaarDocKey: null,
            notes: null,
            status: "ARCHIVED",
            anonymizedAt: now,
            deletedAt: now,
            updatedAt: now,
          })
          .where(and(eq(students.id, student.id), eq(students.organizationId, ctx.organizationId)));

        await tx
          .update(notificationPreferences)
          .set({ whatsappOptIn: false, optedOutAt: now, optOutReason: "DPDP_DELETION" })
          .where(
            and(
              eq(notificationPreferences.studentId, student.id),
              eq(notificationPreferences.organizationId, ctx.organizationId)
            )
          );

        await tx
          .update(whatsappConsents)
          .set({
            utilityOptIn: false,
            marketingOptIn: false,
            optedOutAt: now,
            optOutReason: "DPDP_DELETION",
            updatedAt: now,
          })
          .where(
            and(
              eq(whatsappConsents.studentId, student.id),
              eq(whatsappConsents.organizationId, ctx.organizationId)
            )
          );

        await tx
          .update(seatHolds)
          .set({ status: "RELEASED" })
          .where(
            and(
              eq(seatHolds.studentId, student.id),
              eq(seatHolds.organizationId, ctx.organizationId),
              eq(seatHolds.status, "ACTIVE")
            )
          );

        if (student.status === "ACTIVE") {
          await decrementQuota(tx, ctx.organizationId, "active_students", 1);
        }

        const [reqRow] = await tx
          .insert(dataPrivacyRequests)
          .values({
            organizationId: ctx.organizationId,
            studentId: student.id,
            requestType: "DELETION_ANONYMIZE",
            status: "COMPLETED",
            requestedBy: ctx.userId,
            resolvedBy: ctx.userId,
            notes: body.notes ?? "PII anonymized; financial ledger retained for statutory compliance",
            resolvedAt: now,
          })
          .returning();

        return {
          request: reqRow,
          anonymized: true,
          keysToDelete: [student.photoObjectKey, student.aadhaarDocKey].filter(Boolean) as string[],
        };
      }

      const [reqRow] = await tx
        .insert(dataPrivacyRequests)
        .values({
          organizationId: ctx.organizationId,
          studentId: student.id,
          requestType: "CORRECTION",
          status: "IN_REVIEW",
          requestedBy: ctx.userId,
          notes: body.notes ?? null,
        })
        .returning();

      return { request: reqRow };
    });

    if ("keysToDelete" in result && Array.isArray(result.keysToDelete)) {
      await Promise.all(
        result.keysToDelete.map((k) => deleteStorageObject(k).catch(() => undefined))
      );
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: `privacy.${body.requestType.toLowerCase()}`,
      entityType: "student",
      entityId: body.studentId,
    });

    const { keysToDelete: _ignored, ...safeResult } = result as typeof result & {
      keysToDelete?: string[];
    };
    void _ignored;
    return ok(safeResult, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
