import { and, eq, sql } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  whatsappAuditLogs,
  whatsappMonthlyInvoices,
  whatsappProviderCosts,
  whatsappUsageRecords,
} from "@/db/schema";
import type { WhatsappProviderType } from "./providers";

export interface InvoiceLineInput {
  organizationId?: string;
  category: string;
  providerBillableCount: number;
  actualSubtotalMicros: number;
  taxMicros: number;
  adjustmentMicros?: number;
  note?: string;
}

/**
 * Compares internal delivered WhatsApp usage & estimated provider costs against actual Meta/BSP monthly invoice lines.
 * Preserves configurable tax/adjustment values from the provider invoice without assuming a hardcoded GST rate.
 */
export async function reconcileMonthlyProviderInvoice(params: {
  providerType: WhatsappProviderType;
  periodKey: string; // YYYY-MM
  invoiceReference: string;
  currency: string;
  taxNotes?: string;
  lineItems: InvoiceLineInput[];
  adminId: string;
}) {
  const db = getAdminDb();

  return db.transaction(async (tx) => {
    const [internalStats] = await tx
      .select({
        deliveredCount: sql<number>`count(*)::int`,
        estimatedMicros: sql<number>`coalesce(sum(${whatsappUsageRecords.estimatedCostMicros}), 0)::bigint`,
      })
      .from(whatsappUsageRecords)
      .where(
        and(
          eq(whatsappUsageRecords.providerType, params.providerType),
          eq(whatsappUsageRecords.periodKey, params.periodKey)
        )
      );

    const internalDeliveredCount = Number(internalStats?.deliveredCount ?? 0);
    const internalEstimatedMicros = Number(internalStats?.estimatedMicros ?? 0);

    const providerReportedBillableCount = params.lineItems.reduce(
      (sum, li) => sum + Math.max(0, li.providerBillableCount),
      0
    );
    const providerSubtotalMicros = params.lineItems.reduce(
      (sum, li) => sum + li.actualSubtotalMicros,
      0
    );
    const providerTaxMicros = params.lineItems.reduce((sum, li) => sum + li.taxMicros, 0);
    const providerAdjustmentMicros = params.lineItems.reduce(
      (sum, li) => sum + (li.adjustmentMicros ?? 0),
      0
    );
    const providerTotalMicros =
      providerSubtotalMicros + providerTaxMicros + providerAdjustmentMicros;

    const discrepancyCount = providerReportedBillableCount - internalDeliveredCount;
    const discrepancyMicros = providerSubtotalMicros - internalEstimatedMicros;

    const hasDiscrepancy = discrepancyCount !== 0 || Math.abs(discrepancyMicros) > 1000;
    const reconciliationStatus = hasDiscrepancy ? "DISCREPANCY_FLAGGED" : "RECONCILED";

    const [invoice] = await tx
      .insert(whatsappMonthlyInvoices)
      .values({
        providerType: params.providerType,
        periodKey: params.periodKey,
        invoiceReference: params.invoiceReference,
        currency: params.currency.toUpperCase(),
        providerReportedBillableCount,
        providerSubtotalMicros,
        providerTaxMicros,
        providerAdjustmentMicros,
        providerTotalMicros,
        internalDeliveredCount,
        internalEstimatedMicros,
        discrepancyCount,
        discrepancyMicros,
        reconciliationStatus,
        taxNotes: params.taxNotes ?? null,
        lineItemsJson: params.lineItems as unknown as Array<Record<string, unknown>>,
        reconciledBy: params.adminId,
        reconciledAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          whatsappMonthlyInvoices.providerType,
          whatsappMonthlyInvoices.periodKey,
          whatsappMonthlyInvoices.invoiceReference,
        ],
        set: {
          providerReportedBillableCount,
          providerSubtotalMicros,
          providerTaxMicros,
          providerAdjustmentMicros,
          providerTotalMicros,
          internalDeliveredCount,
          internalEstimatedMicros,
          discrepancyCount,
          discrepancyMicros,
          reconciliationStatus,
          taxNotes: params.taxNotes ?? null,
          lineItemsJson: params.lineItems as unknown as Array<Record<string, unknown>>,
          reconciledBy: params.adminId,
          reconciledAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    // Record per-organization actual invoice cost & tax adjustment rows when tenant org IDs are provided
    for (const line of params.lineItems) {
      if (line.organizationId) {
        await tx.insert(whatsappProviderCosts).values({
          organizationId: line.organizationId,
          invoiceId: invoice.id,
          periodKey: params.periodKey,
          providerType: params.providerType,
          currency: params.currency.toUpperCase(),
          estimatedCostMicros: 0,
          actualCostMicros: line.actualSubtotalMicros,
          taxMicros: line.taxMicros,
          adjustmentMicros: line.adjustmentMicros ?? 0,
        });
      }
    }

    await tx.insert(whatsappAuditLogs).values({
      actorType: "PLATFORM_ADMIN",
      actorId: params.adminId,
      action: "whatsapp.invoice.reconciled",
      entityType: "whatsapp_monthly_invoice",
      entityId: invoice.id,
      details: {
        providerType: params.providerType,
        periodKey: params.periodKey,
        invoiceReference: params.invoiceReference,
        discrepancyCount,
        discrepancyMicros,
        reconciliationStatus,
      },
    });

    return invoice;
  });
}
