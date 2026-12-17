import { NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { whatsappAccounts } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";
import { connectWhatsappAccount } from "@/server/whatsapp/service";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "whatsapp:read" });
    const accounts = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select({
          id: whatsappAccounts.id,
          mode: whatsappAccounts.mode,
          wabaId: whatsappAccounts.wabaId,
          phoneNumberId: whatsappAccounts.phoneNumberId,
          displayPhone: whatsappAccounts.displayPhone,
          status: whatsappAccounts.status,
          createdAt: whatsappAccounts.createdAt,
        })
        .from(whatsappAccounts)
        .where(eq(whatsappAccounts.organizationId, ctx.organizationId))
    );
    return ok({ accounts });
  } catch (error) {
    return fail(error);
  }
}

const connectSchema = z.object({
  mode: z.enum(["PLATFORM_MANAGED", "BYO_WABA"]),
  wabaId: z.string().optional(),
  phoneNumberId: z.string().min(4),
  displayPhone: z.string().min(8),
  accessToken: z.string().min(10).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "org:settings" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can connect WhatsApp accounts", 403);
    }
    await assertFeatureEnabled(ctx.organizationId, "whatsapp_automation");
    const body = connectSchema.parse(await req.json());
    const account = await connectWhatsappAccount({
      organizationId: ctx.organizationId,
      ...body,
    });
    return ok({ account }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
