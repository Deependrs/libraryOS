import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { whatsappAccounts, whatsappTemplates } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";
import { getWhatsappProviderAdapter } from "@/server/whatsapp/providers";
import { connectWhatsappAccount } from "@/server/whatsapp/service";
import { getEnv } from "@/lib/env";

const onboardingSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("START_EMBEDDED_SIGNUP"),
    redirectUri: z.string().url().optional(),
  }),
  z.object({
    action: z.literal("COMPLETE_CONNECTION"),
    mode: z.enum(["PLATFORM_MANAGED", "BYO_WABA"]).default("PLATFORM_MANAGED"),
    providerType: z.enum(["META_CLOUD", "APPROVED_BSP"]).default("META_CLOUD"),
    branchId: z.string().uuid().nullable().optional(),
    wabaId: z.string().min(3),
    phoneNumberId: z.string().min(3),
    displayPhone: z.string().min(8),
    verifiedName: z.string().max(120).optional(),
    accessToken: z.string().min(10).optional(),
  }),
  z.object({
    action: z.literal("SYNC_TEMPLATES"),
    accountId: z.string().uuid().optional(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "org:settings" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can configure WhatsApp onboarding", 403);
    }
    await assertFeatureEnabled(ctx.organizationId, "whatsapp_automation");
    const body = onboardingSchema.parse(await req.json());
    const env = getEnv();

    if (body.action === "START_EMBEDDED_SIGNUP") {
      const adapter = getWhatsappProviderAdapter("META_CLOUD");
      const stateToken = crypto.randomBytes(24).toString("hex");
      const redirectUri = body.redirectUri || `${env.APP_URL}/app?tab=whatsapp`;
      const result = adapter.createEmbeddedSignupUrl?.({
        organizationId: ctx.organizationId,
        redirectUri,
        stateToken,
      });

      return ok({
        stateToken,
        embeddedSignup: result ?? { configured: false, url: null },
        webhookCallbackUrl: `${env.APP_URL}/api/webhooks/whatsapp`,
      });
    }

    if (body.action === "COMPLETE_CONNECTION") {
      const account = await connectWhatsappAccount({
        organizationId: ctx.organizationId,
        branchId: body.branchId ?? null,
        mode: body.mode,
        providerType: body.providerType,
        wabaId: body.wabaId,
        phoneNumberId: body.phoneNumberId,
        displayPhone: body.displayPhone,
        verifiedName: body.verifiedName,
        accessToken: body.accessToken,
        actorId: ctx.userId,
      });

      return ok(
        {
          account,
          providerConfigured:
            body.providerType === "APPROVED_BSP"
              ? Boolean(env.BSP_PROVIDER_BASE_URL && env.BSP_PROVIDER_API_KEY)
              : Boolean(
                  body.accessToken || env.META_WA_SYSTEM_USER_TOKEN || env.META_WA_ACCESS_TOKEN
                ),
        },
        undefined,
        201
      );
    }

    // SYNC_TEMPLATES — ensures standard Utility & Marketing categories are registered accurately
    const synced = await withTenant(ctx.organizationId, async (tx) => {
      const defaultTemplates = [
        { templateKey: "WELCOME_REGISTRATION", metaTemplateName: "welcome_registration_en", category: "UTILITY", language: "en", bodyPreview: "Welcome {{1}} to {{2}}. Your registration is confirmed." },
        { templateKey: "MEMBERSHIP_ACTIVE", metaTemplateName: "membership_active_en", category: "UTILITY", language: "en", bodyPreview: "Membership {{1}} activated until {{2}}." },
        { templateKey: "PAYMENT_RECEIPT", metaTemplateName: "payment_receipt_en", category: "UTILITY", language: "en", bodyPreview: "Receipt {{1}} generated for ₹{{2}}." },
        { templateKey: "CASH_VERIFIED", metaTemplateName: "cash_verified_en", category: "UTILITY", language: "en", bodyPreview: "Cash request {{1}} of ₹{{2}} physically verified." },
        { templateKey: "RENEWAL_3D", metaTemplateName: "renewal_3d_en", category: "UTILITY", language: "en", bodyPreview: "Hi {{1}}, your seat membership expires on {{2}}." },
        { templateKey: "EXPIRY_0D", metaTemplateName: "expiry_0d_en", category: "UTILITY", language: "en", bodyPreview: "Hi {{1}}, your membership expires today ({{2}})." },
        { templateKey: "OVERDUE_1D", metaTemplateName: "overdue_1d_en", category: "UTILITY", language: "en", bodyPreview: "Hi {{1}}, renewal overdue since {{2}}." },
        { templateKey: "OFFER_PROMO", metaTemplateName: "offer_promo_en", category: "MARKETING", language: "en", bodyPreview: "Special library discount offer from {{1}}." },
      ];

      for (const tpl of defaultTemplates) {
        await tx
          .insert(whatsappTemplates)
          .values({
            organizationId: ctx.organizationId,
            ...tpl,
            metaStatus: "APPROVED",
          })
          .onConflictDoNothing();
      }

      if (body.accountId) {
        await tx
          .update(whatsappAccounts)
          .set({ lastSyncedAt: new Date() })
          .where(
            and(
              eq(whatsappAccounts.id, body.accountId),
              eq(whatsappAccounts.organizationId, ctx.organizationId)
            )
          );
      }

      return tx
        .select()
        .from(whatsappTemplates)
        .where(eq(whatsappTemplates.organizationId, ctx.organizationId));
    });

    return ok({ templates: synced });
  } catch (error) {
    return fail(error);
  }
}
