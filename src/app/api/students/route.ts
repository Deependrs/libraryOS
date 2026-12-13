import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  students,
  seatAssignments,
  seats,
  notificationPreferences,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { requireTenantContext } from "@/server/auth/session";
import { assertAndIncrementQuota } from "@/server/entitlements/engine";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "students:read" });
    const sp = req.nextUrl.searchParams;
    const branchId = sp.get("branchId");
    const status = sp.get("status");
    const q = sp.get("q")?.trim();
    const page = Math.max(1, Number(sp.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") || 25)));
    const offset = (page - 1) * limit;

    if (branchId && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
    }

    const result = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return { rows: [], total: 0 };
      }

      const filters = [
        eq(students.organizationId, ctx.organizationId),
        isNull(students.deletedAt),
        branchId ? eq(students.branchId, branchId) : undefined,
        !ctx.isOrgOwner ? inArray(students.branchId, ctx.allowedBranchIds) : undefined,
        status ? eq(students.status, status) : undefined,
      ];

      if (q) {
        const pattern = `%${q}%`;
        filters.push(
          or(
            ilike(students.fullName, pattern),
            ilike(students.studentCode, pattern),
            ilike(students.mobileE164, pattern),
            ilike(students.email, pattern),
            ilike(seats.seatNumber, pattern)
          )
        );
      }

      const rows = await tx
        .select({
          id: students.id,
          branchId: students.branchId,
          studentCode: students.studentCode,
          fullName: students.fullName,
          mobileE164: students.mobileE164,
          whatsappE164: students.whatsappE164,
          email: students.email,
          joiningDate: students.joiningDate,
          status: students.status,
          aadhaarLast4: students.aadhaarLast4,
          notes: students.notes,
          registrationSource: students.registrationSource,
          hasPhoto: sql<boolean>`${students.photoObjectKey} IS NOT NULL`,
          hasAadhaarDoc: sql<boolean>`${students.aadhaarDocKey} IS NOT NULL`,
          assignedSeatNumber: seats.seatNumber,
          assignedSeatId: seats.id,
          createdAt: students.createdAt,
        })
        .from(students)
        .leftJoin(
          seatAssignments,
          and(
            eq(seatAssignments.studentId, students.id),
            eq(seatAssignments.status, "ACTIVE")
          )
        )
        .leftJoin(seats, eq(seatAssignments.seatId, seats.id))
        .where(and(...filters))
        .orderBy(desc(students.createdAt))
        .limit(limit)
        .offset(offset);

      const countRows = await tx
        .select({ count: sql<number>`count(DISTINCT ${students.id})::int` })
        .from(students)
        .leftJoin(
          seatAssignments,
          and(
            eq(seatAssignments.studentId, students.id),
            eq(seatAssignments.status, "ACTIVE")
          )
        )
        .leftJoin(seats, eq(seatAssignments.seatId, seats.id))
        .where(and(...filters));

      return { rows, total: countRows[0]?.count ?? 0 };
    });

    return ok(
      { students: result.rows },
      { page, limit, total: result.total }
    );
  } catch (error) {
    return fail(error);
  }
}

const createStudentSchema = z.object({
  branchId: z.string().uuid(),
  fullName: z.string().min(2).max(120),
  gender: z.enum(["BOY", "GIRL"]).optional(),
  mobile: z.string().min(10),
  whatsappMobile: z.string().min(10).optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(1000).optional(),
  whatsappOptIn: z.boolean().default(false),
  preferredLanguage: z.enum(["en", "hi"]).default("en"),
});

export async function POST(req: NextRequest) {
  try {
    const body = createStudentSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "students:write", branchId: body.branchId });
    const mobileE164 = normalizePhoneE164(body.mobile);
    const whatsappE164 = body.whatsappMobile ? normalizePhoneE164(body.whatsappMobile) : mobileE164;

    const student = await withTenant(ctx.organizationId, async (tx) => {
      // Check org-scoped duplicate mobile (allowed across different tenants, unique per tenant)
      const dup = await tx
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            eq(students.organizationId, ctx.organizationId),
            eq(students.mobileE164, mobileE164),
            isNull(students.deletedAt)
          )
        )
        .limit(1);

      if (dup.length > 0) {
        throw new AppError(
          "DUPLICATE_RECORD",
          `A student with mobile ${mobileE164} already exists in this library`,
          409
        );
      }

      await assertAndIncrementQuota(tx, ctx.organizationId, "active_students", 1);

      // Atomic student code sequence
      const seqRows = await tx.execute<{ student_code_prefix: string; next_seq: number }>(
        sql`UPDATE organization_settings
            SET student_next_seq = student_next_seq + 1
            WHERE organization_id = ${ctx.organizationId}
            RETURNING student_code_prefix, (student_next_seq - 1) AS next_seq`
      );
      const prefix = seqRows[0]?.student_code_prefix || "STU";
      const seq = Number(seqRows[0]?.next_seq || 1);
      const studentCode = `${prefix}-${String(seq).padStart(5, "0")}`;

      const [inserted] = await tx
        .insert(students)
        .values({
          organizationId: ctx.organizationId,
          branchId: body.branchId,
          studentCode,
          fullName: body.fullName.trim(),
          gender: body.gender ?? null,
          mobileE164,
          whatsappE164,
          email: body.email ? body.email.trim().toLowerCase() : null,
          joiningDate: body.joiningDate ?? new Date().toISOString().slice(0, 10),
          notes: body.notes?.trim() ?? null,
          status: "ACTIVE",
        })
        .returning();

      await tx.insert(notificationPreferences).values({
        organizationId: ctx.organizationId,
        studentId: inserted.id,
        whatsappOptIn: body.whatsappOptIn,
        consentCapturedAt: body.whatsappOptIn ? new Date() : null,
        preferredLanguage: body.preferredLanguage,
      });

      return inserted;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "student.created",
      entityType: "student",
      entityId: student.id,
      metadata: { branchId: body.branchId, studentCode: student.studentCode },
    });

    return ok({ student }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
