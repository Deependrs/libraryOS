import { NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { organizations } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";
import { syncWalletOnSubscriptionChange } from "@/server/whatsapp/wallet";

const statusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED", "ARCHIVED"]),
  reason: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requirePlatformAdminContext(true); // SUPER_ADMIN only
    const { id } = await context.params;
    const body = statusSchema.parse(await req.json());

    const [updated] = await getAdminDb()
      .update(organizations)
      .set({
        status: body.status,
        suspendedReason: body.status === "SUSPENDED" ? (body.reason ?? "Admin action") : null,
        updatedAt: new Date(),
      })
      .where(eq(organizations.id, id))
      .returning();

    if (!updated) throw new AppError("NOT_FOUND", "Organization not found", 404);

    await getAdminDb().transaction((tx) =>
      syncWalletOnSubscriptionChange(tx, {
        organizationId: id,
        eventType: body.status === "ACTIVE" ? "TENANT_REACTIVATED" : "TENANT_SUSPENDED",
        newPlanCode: "FREE",
        actorId: admin.adminId,
        note: body.reason ?? `Admin status update: ${body.status}`,
      })
    );

    await recordAuditLog({
      organizationId: id,
      actorType: "PLATFORM_ADMIN",
      actorId: admin.adminId,
      action: `organization.status_${body.status.toLowerCase()}`,
      entityType: "organization",
      entityId: id,
      metadata: { reason: body.reason ?? null },
    });

    return ok({ organization: updated });
  } catch (error) {
    return fail(error);
  }
}
