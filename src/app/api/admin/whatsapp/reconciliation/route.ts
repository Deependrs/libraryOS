import { NextRequest } from "next/server";
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { whatsappMonthlyInvoices } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";
import { reconcileMonthlyProviderInvoice } from "@/server/whatsapp/reconciliation";

export async function GET(req: NextRequest) {
  try {
    await requirePlatformAdminContext(false);
    const periodKey = req.nextUrl.searchParams.get("month");
    const db = getAdminDb();

    const invoices = periodKey
      ? await db
          .select()
          .from(whatsappMonthlyInvoices)
          .where(eq(whatsappMonthlyInvoices.periodKey, periodKey))
          .orderBy(desc(whatsappMonthlyInvoices.createdAt))
      : await db
          .select()
          .from(whatsappMonthlyInvoices)
          .orderBy(desc(whatsappMonthlyInvoices.createdAt))
          .limit(30);

    return ok({ invoices });
  } catch (error) {
    return fail(error);
  }
}

const reconcileSchema = z.object({
  providerType: z.enum(["META_CLOUD", "APPROVED_BSP"]),
  periodKey: z.string().regex(/^\d{4}-\d{2}$/),
  invoiceReference: z.string().min(2).max(120),
  currency: z.string().min(3).max(5).default("INR"),
  taxNotes: z.string().max(400).optional(),
  lineItems: z
    .array(
      z.object({
        organizationId: z.string().uuid().optional(),
        category: z.string().min(2),
        providerBillableCount: z.number().int().min(0),
        actualSubtotalMicros: z.number().int().min(0),
        taxMicros: z.number().int().min(0),
        adjustmentMicros: z.number().int().optional(),
        note: z.string().optional(),
      })
    )
    .min(1),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requirePlatformAdminContext(true);
    const body = reconcileSchema.parse(await req.json());

    const invoice = await reconcileMonthlyProviderInvoice({
      ...body,
      adminId: admin.adminId,
    });

    return ok({ invoice }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
