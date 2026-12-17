import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { and, desc, eq, inArray } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { payments, students, branches } from "@/db/schema";
import { AppError, fail } from "@/lib/api-response";
import { formatINR, formatISTDate } from "@/lib/phone";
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

    const format = req.nextUrl.searchParams.get("format") || "csv";
    const branchId = req.nextUrl.searchParams.get("branchId");
    if (branchId && !UUID_REGEX.test(branchId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid branchId parameter", 400);
    }

    const rows = await withTenant(ctx.organizationId, async (tx) => {
      await assertFeatureEnabled(ctx.organizationId, "csv_excel_export", tx);
      return tx
        .select({
          paidAt: payments.paidAt,
          amountPaise: payments.amountPaise,
          paymentMethod: payments.paymentMethod,
          verificationSource: payments.verificationSource,
          status: payments.status,
          studentName: students.fullName,
          studentCode: students.studentCode,
          branchName: branches.name,
        })
        .from(payments)
        .innerJoin(students, eq(payments.studentId, students.id))
        .innerJoin(branches, eq(payments.branchId, branches.id))
        .where(
          and(
            eq(payments.organizationId, ctx.organizationId),
            branchId ? eq(payments.branchId, branchId) : undefined,
            !ctx.isOrgOwner && ctx.allowedBranchIds.length > 0
              ? inArray(payments.branchId, ctx.allowedBranchIds)
              : undefined
          )
        )
        .orderBy(desc(payments.paidAt))
        .limit(1000);
    });

    if (format === "xlsx") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("FinancialReport");
      ws.columns = [
        { header: "Date (IST)", key: "date", width: 14 },
        { header: "Branch", key: "branchName", width: 22 },
        { header: "Student Code", key: "studentCode", width: 15 },
        { header: "Student Name", key: "studentName", width: 24 },
        { header: "Method", key: "paymentMethod", width: 16 },
        { header: "Source", key: "verificationSource", width: 18 },
        { header: "Amount (INR)", key: "amountInr", width: 16 },
        { header: "Status", key: "status", width: 14 },
      ];
      rows.forEach((r) =>
        ws.addRow({
          date: safeCell(formatISTDate(r.paidAt, "en")),
          branchName: safeCell(r.branchName),
          studentCode: safeCell(r.studentCode),
          studentName: safeCell(r.studentName),
          paymentMethod: safeCell(r.paymentMethod),
          verificationSource: safeCell(r.verificationSource),
          amountInr: r.amountPaise / 100,
          status: safeCell(r.status),
        })
      );
      const buf = await wb.xlsx.writeBuffer();
      return new NextResponse(Buffer.from(buf), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="libraryos-financial-report.xlsx"',
        },
      });
    }

    if (format === "pdf") {
      const doc = new PDFDocument({ size: "A4", margin: 40 });
      const chunks: Buffer[] = [];
      doc.on("data", (c: Buffer) => chunks.push(c));
      const done = new Promise<Buffer>((res, rej) => {
        doc.on("end", () => res(Buffer.concat(chunks)));
        doc.on("error", rej);
      });
      doc.font("Helvetica").fontSize(16).text("ChapterAtoZ Libraries — Financial Report");
      doc.moveDown(0.5);
      doc.fontSize(10);
      rows.slice(0, 100).forEach((r) => {
        doc.text(
          `${formatISTDate(r.paidAt, "en")} | ${r.branchName} | ${r.studentName} | ${r.paymentMethod} | ${formatINR(r.amountPaise, "en")} | ${r.status}`
        );
      });
      doc.end();
      const pdfBuf = await done;
      return new NextResponse(new Uint8Array(pdfBuf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="libraryos-financial-report.pdf"',
        },
      });
    }

    const header = "date_ist,branch,student_code,student_name,method,verification,amount_inr,status";
    const csvLines = rows.map((r) =>
      [
        formatISTDate(r.paidAt, "en"),
        r.branchName,
        r.studentCode,
        r.studentName,
        r.paymentMethod,
        r.verificationSource,
        (r.amountPaise / 100).toFixed(2),
        r.status,
      ]
        .map((v) => `"${safeCell(v).replace(/"/g, '""')}"`)
        .join(",")
    );

    return new NextResponse([header, ...csvLines].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="libraryos-financial-report.csv"',
      },
    });
  } catch (error) {
    return fail(error);
  }
}
