import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { payments, receipts } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireStudentContext } from "@/server/auth/session";
import { generateReceiptPdfBuffer, type ReceiptSnapshot } from "@/server/finance/receipt-pdf";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireStudentContext();
    const format = req.nextUrl.searchParams.get("format") || "pdf";
    const langParam = req.nextUrl.searchParams.get("lang");

    const receipt = await withTenant(ctx.organizationId, async (tx) => {
      const [pay] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.id, id),
            eq(payments.organizationId, ctx.organizationId),
            eq(payments.studentId, ctx.studentId)
          )
        )
        .limit(1);
      if (!pay) throw new AppError("NOT_FOUND", "Payment receipt not found", 404);

      const [row] = await tx
        .select()
        .from(receipts)
        .where(and(eq(receipts.paymentId, id), eq(receipts.organizationId, ctx.organizationId)))
        .limit(1);
      if (!row) throw new AppError("NOT_FOUND", "Receipt not found", 404);
      return row;
    });

    if (format === "pdf") {
      const language: "en" | "hi" =
        langParam === "hi" || (!langParam && receipt.language === "hi") ? "hi" : "en";
      const pdfBuffer = await generateReceiptPdfBuffer(
        receipt.snapshotJson as unknown as ReceiptSnapshot,
        language
      );

      return new NextResponse(new Uint8Array(pdfBuffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${receipt.receiptNumber}.pdf"`,
        },
      });
    }

    return ok({ receipt });
  } catch (error) {
    return fail(error);
  }
}
