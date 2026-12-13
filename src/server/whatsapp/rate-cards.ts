import { and, desc, eq, isNull, lte, or, gt } from "drizzle-orm";
import { type DbClient, getAdminDb } from "@/db/client";
import { whatsappAuditLogs, whatsappRateCards } from "@/db/schema";
import type { WhatsappMessageCategory } from "./classification";
import type { WhatsappProviderType } from "./providers";

export interface ResolvedRateCard {
  id: string;
  providerType: string;
  recipientCountry: string;
  currency: string;
  messageCategory: string;
  baseRateMicros: number;
  providerMarkupBps: number;
  effectiveCostMicros: number;
  taxTreatment: string;
  sourceReference: string;
}

/**
 * Looks up the active versioned rate card at `atDate` without ever hardcoding tariffs in app code.
 */
export async function resolveApplicableRateCard(
  db: DbClient,
  params: {
    providerType: WhatsappProviderType;
    recipientCountry: string;
    messageCategory: WhatsappMessageCategory;
    atDate?: Date;
  }
): Promise<ResolvedRateCard | null> {
  const targetAt = params.atDate ?? new Date();

  const [exact] = await db
    .select()
    .from(whatsappRateCards)
    .where(
      and(
        eq(whatsappRateCards.providerType, params.providerType),
        eq(whatsappRateCards.recipientCountry, params.recipientCountry),
        eq(whatsappRateCards.messageCategory, params.messageCategory),
        lte(whatsappRateCards.effectiveFrom, targetAt),
        or(isNull(whatsappRateCards.effectiveTo), gt(whatsappRateCards.effectiveTo, targetAt))
      )
    )
    .orderBy(desc(whatsappRateCards.effectiveFrom))
    .limit(1);

  const row = exact;
  if (!row) return null;

  const base = Number(row.rateMicros);
  const markup = Math.round((base * Number(row.providerMarkupBps)) / 10000);
  return {
    id: row.id,
    providerType: row.providerType,
    recipientCountry: row.recipientCountry,
    currency: row.currency,
    messageCategory: row.messageCategory,
    baseRateMicros: base,
    providerMarkupBps: row.providerMarkupBps,
    effectiveCostMicros: base + markup,
    taxTreatment: row.taxTreatment,
    sourceReference: row.sourceReference,
  };
}

/**
 * Publishes a new rate-card version while preserving prior rate rows for historical transactions.
 */
export async function publishRateCardVersion(params: {
  providerType: WhatsappProviderType;
  recipientCountry: string;
  currency: string;
  messageCategory: WhatsappMessageCategory;
  rateMicros: number;
  providerMarkupBps: number;
  taxTreatment: string;
  effectiveFrom: Date;
  sourceReference: string;
  markVerified?: boolean;
  adminId: string;
}) {
  const db = getAdminDb();

  return db.transaction(async (tx) => {
    // Close active overlapping version at new effectiveFrom so historical rows stay unchanged
    await tx
      .update(whatsappRateCards)
      .set({ effectiveTo: params.effectiveFrom })
      .where(
        and(
          eq(whatsappRateCards.providerType, params.providerType),
          eq(whatsappRateCards.recipientCountry, params.recipientCountry),
          eq(whatsappRateCards.messageCategory, params.messageCategory),
          isNull(whatsappRateCards.effectiveTo)
        )
      );

    const [created] = await tx
      .insert(whatsappRateCards)
      .values({
        providerType: params.providerType,
        recipientCountry: params.recipientCountry.toUpperCase(),
        currency: params.currency.toUpperCase(),
        messageCategory: params.messageCategory,
        rateMicros: params.rateMicros,
        providerMarkupBps: params.providerMarkupBps,
        taxTreatment: params.taxTreatment,
        effectiveFrom: params.effectiveFrom,
        sourceReference: params.sourceReference,
        lastVerifiedAt: params.markVerified ? new Date() : null,
        createdBy: params.adminId,
      })
      .returning();

    await tx.insert(whatsappAuditLogs).values({
      actorType: "PLATFORM_ADMIN",
      actorId: params.adminId,
      action: "whatsapp.rate_card.published",
      entityType: "whatsapp_rate_card",
      entityId: created.id,
      details: {
        providerType: created.providerType,
        recipientCountry: created.recipientCountry,
        messageCategory: created.messageCategory,
        rateMicros: created.rateMicros,
        effectiveFrom: created.effectiveFrom,
      },
    });

    return created;
  });
}
