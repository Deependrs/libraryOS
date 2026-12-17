import { NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { tenantWhatsappWallets, whatsappAuditLogs } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { ensureTenantWhatsappWallet } from "@/server/whatsapp/wallet";

const killSwitchSchema = z.object({
  paused: z.boolean(),
  reason: z.string().max(240).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "org:settings" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can toggle organization-wide WhatsApp kill-switch", 403);
    }
    const body = killSwitchSchema.parse(await req.json());

    const wallet = await withTenant(ctx.organizationId, async (tx) => {
      const { wallet: current } = await ensureTenantWhatsappWallet(tx, ctx.organizationId);
      const [updated] = await tx
        .update(tenantWhatsappWallets)
        .set({
          isPaused: body.paused,
          pauseReason: body.paused ? body.reason || "Paused by library administrator" : null,
          updatedAt: new Date(),
        })
        .where(eq(tenantWhatsappWallets.id, current.id))
        .returning();

      await tx.insert(whatsappAuditLogs).values({
        organizationId: ctx.organizationId,
        actorType: "TENANT_USER",
        actorId: ctx.userId,
        action: body.paused ? "whatsapp.tenant.kill_switch_on" : "whatsapp.tenant.kill_switch_off",
        entityType: "tenant_whatsapp_wallet",
        entityId: current.id,
        details: { reason: body.reason ?? null },
      });

      return updated;
    });

    return ok({ wallet });
  } catch (error) {
    return fail(error);
  }
}
