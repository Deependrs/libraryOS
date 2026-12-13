import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { librarySettings, organizationSettings } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: branchId } = await context.params;
    const ctx = await requireTenantContext({ permission: "branches:read", branchId });

    const settings = await withTenant(ctx.organizationId, async (tx) => {
      const [branchRow] = await tx
        .select()
        .from(librarySettings)
        .where(
          and(
            eq(librarySettings.organizationId, ctx.organizationId),
            eq(librarySettings.branchId, branchId)
          )
        )
        .limit(1);

      const [orgRow] = await tx
        .select()
        .from(organizationSettings)
        .where(eq(organizationSettings.organizationId, ctx.organizationId))
        .limit(1);

      return {
        branchSettings: branchRow ?? null,
        defaultGracePeriodDays: orgRow?.defaultGracePeriodDays ?? 3,
      };
    });

    return ok(settings);
  } catch (error) {
    return fail(error);
  }
}

const patchSettingsSchema = z.object({
  reminderOffsetsDays: z.array(z.number().int().min(0).max(30)).optional(),
  postExpiryReminderDays: z.array(z.number().int().min(1).max(60)).optional(),
  defaultGracePeriodDays: z.number().int().min(0).max(60).optional(),
  cashCollectionMethods: z
    .object({
      branchManager: z.boolean(),
      dropBox: z.boolean(),
      cashAcceptor: z.boolean(),
    })
    .optional(),
  dropBoxDualVerify: z.boolean().optional(),
  cashRequestExpiryHours: z.number().int().min(1).max(336).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: branchId } = await context.params;
    const ctx = await requireTenantContext({ permission: "branches:write", branchId });
    const body = patchSettingsSchema.parse(await req.json());

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(librarySettings)
        .where(
          and(
            eq(librarySettings.organizationId, ctx.organizationId),
            eq(librarySettings.branchId, branchId)
          )
        )
        .limit(1);

      let branchRow = existing;
      if (!branchRow) {
        const [created] = await tx
          .insert(librarySettings)
          .values({
            organizationId: ctx.organizationId,
            branchId,
            ...(body.reminderOffsetsDays ? { reminderOffsetsDays: body.reminderOffsetsDays } : {}),
            ...(body.postExpiryReminderDays
              ? { postExpiryReminderDays: body.postExpiryReminderDays }
              : {}),
            ...(body.cashCollectionMethods
              ? { cashCollectionMethods: body.cashCollectionMethods }
              : {}),
            ...(body.dropBoxDualVerify !== undefined
              ? { dropBoxDualVerify: body.dropBoxDualVerify }
              : {}),
            ...(body.cashRequestExpiryHours !== undefined
              ? { cashRequestExpiryHours: body.cashRequestExpiryHours }
              : {}),
          })
          .returning();
        branchRow = created;
      } else {
        const [saved] = await tx
          .update(librarySettings)
          .set({
            ...(body.reminderOffsetsDays ? { reminderOffsetsDays: body.reminderOffsetsDays } : {}),
            ...(body.postExpiryReminderDays
              ? { postExpiryReminderDays: body.postExpiryReminderDays }
              : {}),
            ...(body.cashCollectionMethods
              ? { cashCollectionMethods: body.cashCollectionMethods }
              : {}),
            ...(body.dropBoxDualVerify !== undefined
              ? { dropBoxDualVerify: body.dropBoxDualVerify }
              : {}),
            ...(body.cashRequestExpiryHours !== undefined
              ? { cashRequestExpiryHours: body.cashRequestExpiryHours }
              : {}),
          })
          .where(
            and(
              eq(librarySettings.organizationId, ctx.organizationId),
              eq(librarySettings.branchId, branchId)
            )
          )
          .returning();
        branchRow = saved;
      }

      if (body.defaultGracePeriodDays !== undefined) {
        await tx
          .update(organizationSettings)
          .set({ defaultGracePeriodDays: body.defaultGracePeriodDays, updatedAt: new Date() })
          .where(eq(organizationSettings.organizationId, ctx.organizationId));
      }

      return { branchSettings: branchRow };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "branch_settings.updated",
      entityType: "library_settings",
      entityId: branchId,
    });

    return ok(updated);
  } catch (error) {
    return fail(error);
  }
}
