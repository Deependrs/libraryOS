import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";
import { adminAdjustTenantWhatsappWallet } from "@/server/whatsapp/wallet";

const adjustSchema = z.object({
  action: z.enum(["GRANT_CREDITS", "TEMP_EXTENSION", "PAUSE", "RESUME", "SET_OVERRIDES"]),
  creditsDelta: z.number().int().optional(),
  extensionHours: z.number().int().min(1).max(720).optional(),
  dailyLimitOverride: z.number().int().min(0).nullable().optional(),
  monthlyLimitOverride: z.number().int().min(0).nullable().optional(),
  marketingEnabledOverride: z.boolean().nullable().optional(),
  reason: z.string().min(3).max(300),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  try {
    const admin = await requirePlatformAdminContext(true);
    const { orgId } = await context.params;
    const body = adjustSchema.parse(await req.json());

    const wallet = await adminAdjustTenantWhatsappWallet({
      organizationId: orgId,
      adminId: admin.adminId,
      ...body,
    });

    return ok({ wallet });
  } catch (error) {
    return fail(error);
  }
}
