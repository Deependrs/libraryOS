import { NextRequest } from "next/server";
import { z } from "zod";
import { desc } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { whatsappRateCards } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";
import { publishRateCardVersion } from "@/server/whatsapp/rate-cards";

export async function GET() {
  try {
    await requirePlatformAdminContext(false);
    const rateCards = await getAdminDb()
      .select()
      .from(whatsappRateCards)
      .orderBy(desc(whatsappRateCards.effectiveFrom));
    return ok({ rateCards });
  } catch (error) {
    return fail(error);
  }
}

const createRateCardSchema = z.object({
  providerType: z.enum(["META_CLOUD", "APPROVED_BSP"]),
  recipientCountry: z.string().min(2).max(4).default("IN"),
  currency: z.string().min(3).max(5).default("INR"),
  messageCategory: z.enum(["UTILITY", "AUTHENTICATION", "SERVICE", "MARKETING"]),
  rateMicros: z.number().int().min(0),
  providerMarkupBps: z.number().int().min(0).max(10000).default(0),
  taxTreatment: z.string().min(2).max(120).default("EXCLUSIVE_PER_INVOICE"),
  effectiveFrom: z.string().datetime().optional(),
  sourceReference: z.string().min(3).max(300),
  markVerified: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requirePlatformAdminContext(true);
    const body = createRateCardSchema.parse(await req.json());

    const created = await publishRateCardVersion({
      providerType: body.providerType,
      recipientCountry: body.recipientCountry,
      currency: body.currency,
      messageCategory: body.messageCategory,
      rateMicros: body.rateMicros,
      providerMarkupBps: body.providerMarkupBps,
      taxTreatment: body.taxTreatment,
      effectiveFrom: body.effectiveFrom ? new Date(body.effectiveFrom) : new Date(),
      sourceReference: body.sourceReference,
      markVerified: body.markVerified,
      adminId: admin.adminId,
    });

    return ok({ rateCard: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
