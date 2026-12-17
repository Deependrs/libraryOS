import { NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  whatsappAuditLogs,
  whatsappPlatformControls,
  whatsappProviderAccounts,
} from "@/db/schema";
import { encryptSecret } from "@/lib/crypto";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";

export async function GET() {
  try {
    await requirePlatformAdminContext(false);
    const db = getAdminDb();
    const providers = await db
      .select({
        id: whatsappProviderAccounts.id,
        providerType: whatsappProviderAccounts.providerType,
        providerName: whatsappProviderAccounts.providerName,
        accountReference: whatsappProviderAccounts.accountReference,
        businessManagerId: whatsappProviderAccounts.businessManagerId,
        creditLineId: whatsappProviderAccounts.creditLineId,
        apiBaseUrl: whatsappProviderAccounts.apiBaseUrl,
        billingCurrency: whatsappProviderAccounts.billingCurrency,
        monthlyBudgetMicros: whatsappProviderAccounts.monthlyBudgetMicros,
        isDefault: whatsappProviderAccounts.isDefault,
        status: whatsappProviderAccounts.status,
        hasCredentials: whatsappProviderAccounts.credentialsEnc,
        updatedAt: whatsappProviderAccounts.updatedAt,
      })
      .from(whatsappProviderAccounts);

    const [controls] = await db
      .select()
      .from(whatsappPlatformControls)
      .where(eq(whatsappPlatformControls.id, 1))
      .limit(1);

    return ok({
      providers: providers.map((p) => ({
        ...p,
        hasCredentials: Boolean(p.hasCredentials),
      })),
      controls: controls ?? null,
    });
  } catch (error) {
    return fail(error);
  }
}

function isSafePublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host === "::1" ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const upsertProviderSchema = z.object({
  providerType: z.enum(["META_CLOUD", "APPROVED_BSP"]),
  providerName: z.string().min(2).max(120),
  accountReference: z.string().max(120).optional(),
  businessManagerId: z.string().max(120).optional(),
  creditLineId: z.string().max(120).optional(),
  apiBaseUrl: z
    .string()
    .url()
    .refine((v) => isSafePublicHttpsUrl(v), "Provider API Base URL must be a public HTTPS URL")
    .optional()
    .or(z.literal("")),
  credentialsJson: z.string().min(6).optional(),
  webhookSecret: z.string().min(8).optional(),
  billingCurrency: z.string().min(3).max(5).default("INR"),
  monthlyBudgetMicros: z.number().int().min(0).default(0),
  isDefault: z.boolean().default(true),
  status: z.enum(["UNCONFIGURED", "ACTIVE", "PAUSED"]).default("ACTIVE"),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requirePlatformAdminContext(true);
    const body = upsertProviderSchema.parse(await req.json());
    const db = getAdminDb();

    const credentialsEnc = body.credentialsJson
      ? encryptSecret(body.credentialsJson, "platform-whatsapp-provider")
      : null;
    const webhookSecretEnc = body.webhookSecret
      ? encryptSecret(body.webhookSecret, "platform-whatsapp-provider")
      : null;

    if (body.isDefault) {
      await db
        .update(whatsappProviderAccounts)
        .set({ isDefault: false })
        .where(eq(whatsappProviderAccounts.providerType, body.providerType));
    }

    const [created] = await db
      .insert(whatsappProviderAccounts)
      .values({
        providerType: body.providerType,
        providerName: body.providerName,
        accountReference: body.accountReference ?? null,
        businessManagerId: body.businessManagerId ?? null,
        creditLineId: body.creditLineId ?? null,
        apiBaseUrl: body.apiBaseUrl || null,
        credentialsEnc,
        webhookSecretEnc,
        billingCurrency: body.billingCurrency.toUpperCase(),
        monthlyBudgetMicros: body.monthlyBudgetMicros,
        isDefault: body.isDefault,
        status: credentialsEnc || body.creditLineId ? body.status : "UNCONFIGURED",
      })
      .returning({
        id: whatsappProviderAccounts.id,
        providerType: whatsappProviderAccounts.providerType,
        providerName: whatsappProviderAccounts.providerName,
        status: whatsappProviderAccounts.status,
      });

    await db.insert(whatsappAuditLogs).values({
      actorType: "PLATFORM_ADMIN",
      actorId: admin.adminId,
      action: "whatsapp.provider_account.saved",
      entityType: "whatsapp_provider_account",
      entityId: created.id,
      details: {
        providerType: created.providerType,
        providerName: created.providerName,
        status: created.status,
      },
    });

    return ok({ provider: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}

const controlsSchema = z.object({
  globalPaused: z.boolean().optional(),
  pauseReason: z.string().max(240).nullable().optional(),
  monthlyPlatformBudgetMicros: z.number().int().min(0).optional(),
  alertThresholdsPct: z.array(z.number().int().min(1).max(100)).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requirePlatformAdminContext(true);
    const body = controlsSchema.parse(await req.json());
    const db = getAdminDb();

    const [updated] = await db
      .insert(whatsappPlatformControls)
      .values({
        id: 1,
        globalPaused: body.globalPaused ?? false,
        pauseReason: body.pauseReason ?? null,
        ...(body.monthlyPlatformBudgetMicros !== undefined
          ? { monthlyPlatformBudgetMicros: body.monthlyPlatformBudgetMicros }
          : {}),
        ...(body.alertThresholdsPct ? { alertThresholdsPct: body.alertThresholdsPct } : {}),
        updatedBy: admin.adminId,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [whatsappPlatformControls.id],
        set: {
          ...(body.globalPaused !== undefined ? { globalPaused: body.globalPaused } : {}),
          ...(body.pauseReason !== undefined ? { pauseReason: body.pauseReason } : {}),
          ...(body.monthlyPlatformBudgetMicros !== undefined
            ? { monthlyPlatformBudgetMicros: body.monthlyPlatformBudgetMicros }
            : {}),
          ...(body.alertThresholdsPct ? { alertThresholdsPct: body.alertThresholdsPct } : {}),
          updatedBy: admin.adminId,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db.insert(whatsappAuditLogs).values({
      actorType: "PLATFORM_ADMIN",
      actorId: admin.adminId,
      action: "whatsapp.platform_controls.updated",
      entityType: "whatsapp_platform_controls",
      entityId: "1",
      details: body as unknown as Record<string, unknown>,
    });

    return ok({ controls: updated });
  } catch (error) {
    return fail(error);
  }
}
