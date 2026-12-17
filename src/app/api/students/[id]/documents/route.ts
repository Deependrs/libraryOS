import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { students } from "@/db/schema";
import { AppError, fail } from "@/lib/api-response";
import { requireStudentContext, requireTenantContext } from "@/server/auth/session";
import { readStudentDocument } from "@/server/storage/student-docs";
import { recordAuditLog } from "@/server/audit/logger";

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Strictly private student document endpoint (Photo & Aadhaar Card).
 * Accessible ONLY to:
 *  1) Authorized library staff/owner in the SAME organization & branch, OR
 *  2) The authenticated student themselves (studentId === id).
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      throw new AppError("VALIDATION_ERROR", "Invalid student identifier", 400);
    }
    const docType = req.nextUrl.searchParams.get("type") === "aadhaar" ? "aadhaar" : "photo";

    let organizationId: string;
    let actorId: string;
    let actorType: "TENANT_USER" | "STUDENT";
    let allowedBranchIds: string[] | null = null;

    // Try staff/owner session first, else student self-session
    try {
      const tenantCtx = await requireTenantContext({ permission: "students:read" });
      organizationId = tenantCtx.organizationId;
      actorId = tenantCtx.userId;
      actorType = "TENANT_USER";
      if (!tenantCtx.isOrgOwner) {
        allowedBranchIds = tenantCtx.allowedBranchIds;
      }
    } catch {
      const studentCtx = await requireStudentContext();
      if (studentCtx.studentId !== id) {
        throw new AppError("FORBIDDEN_ROLE", "You cannot access another student's documents", 403);
      }
      organizationId = studentCtx.organizationId;
      actorId = studentCtx.studentId;
      actorType = "STUDENT";
    }

    const student = await withTenant(organizationId, async (tx) => {
      const [row] = await tx
        .select({
          id: students.id,
          branchId: students.branchId,
          photoObjectKey: students.photoObjectKey,
          aadhaarDocKey: students.aadhaarDocKey,
        })
        .from(students)
        .where(and(eq(students.id, id), eq(students.organizationId, organizationId), isNull(students.deletedAt)))
        .limit(1);
      return row;
    });

    if (!student) throw new AppError("NOT_FOUND", "Student not found", 404);
    if (allowedBranchIds && !allowedBranchIds.includes(student.branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
    }

    const key = docType === "aadhaar" ? student.aadhaarDocKey : student.photoObjectKey;
    if (!key) throw new AppError("NOT_FOUND", "Document not uploaded", 404);

    const { buffer, contentType } = await readStudentDocument(key);
    await recordAuditLog({
      organizationId,
      actorType,
      actorId,
      action: "student.document_viewed",
      entityType: "student",
      entityId: id,
      metadata: { docType },
    });

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return fail(error);
  }
}
