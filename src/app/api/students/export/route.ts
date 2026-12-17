import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { students } from "@/db/schema";
import { AppError, fail } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function safeCell(val: unknown): string {
  const s = String(val ?? "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "reports:export" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can download reports", 403);
    }

    const format = req.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
    const branchId = req.nextUrl.searchParams.get("branchId");
    if (branchId && !UUID_REGEX.test(branchId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid branchId parameter", 400);
    }

    const rows = await withTenant(ctx.organizationId, async (tx) => {
      await assertFeatureEnabled(ctx.organizationId, "csv_excel_export", tx);
      return tx
        .select()
        .from(students)
        .where(
          and(
            eq(students.organizationId, ctx.organizationId),
            isNull(students.deletedAt),
            branchId ? eq(students.branchId, branchId) : undefined,
            !ctx.isOrgOwner && ctx.allowedBranchIds.length > 0
              ? inArray(students.branchId, ctx.allowedBranchIds)
              : undefined
          )
        );
    });

    if (format === "xlsx") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Students");
      ws.columns = [
        { header: "Student Code", key: "studentCode", width: 16 },
        { header: "Full Name", key: "fullName", width: 28 },
        { header: "Mobile", key: "mobileE164", width: 18 },
        { header: "Email", key: "email", width: 28 },
        { header: "Joining Date", key: "joiningDate", width: 14 },
        { header: "Status", key: "status", width: 14 },
      ];
      rows.forEach((r) =>
        ws.addRow({
          studentCode: safeCell(r.studentCode),
          fullName: safeCell(r.fullName),
          mobileE164: safeCell(r.mobileE164),
          email: safeCell(r.email ?? ""),
          joiningDate: safeCell(r.joiningDate),
          status: safeCell(r.status),
        })
      );
      const buffer = await wb.xlsx.writeBuffer();
      return new NextResponse(Buffer.from(buffer), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="students.xlsx"',
        },
      });
    }

    const header = "student_code,full_name,mobile_e164,email,joining_date,status";
    const lines = rows.map((r) =>
      [r.studentCode, r.fullName, r.mobileE164, r.email ?? "", r.joiningDate, r.status]
        .map((v) => `"${safeCell(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [header, ...lines].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="students.csv"',
      },
    });
  } catch (error) {
    return fail(error);
  }
}
