import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { receipts } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";
import { generateReceiptPdfBuffer, type ReceiptSnapshot } from "@/server/finance/receipt-pdf";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "payments:read" });
    const format = req.nextUrl.searchParams.get("format") || "json";
    const langParam = req.nextUrl.searchParams.get("lang");

    const receipt = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .select()
        .from(receipts)
        .where(and(eq(receipts.paymentId, id), eq(receipts.organizationId, ctx.organizationId)))
        .limit(1);
      if (!row) throw new AppError("NOT_FOUND", "Receipt not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(row.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }
      return row;
    });

    if (format === "pdf") {
      await assertFeatureEnabled(ctx.organizationId, "pdf_receipts");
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
