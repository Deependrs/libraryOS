import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branches } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { requireTenantContext } from "@/server/auth/session";
import { decrementQuota } from "@/server/entitlements/engine";
import { recordAuditLog } from "@/server/audit/logger";
import { normalizeShiftPricing } from "@/lib/shifts";

const patchBranchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  addressLine: z.string().min(4).max(250).optional(),
  city: z.string().min(2).max(80).optional(),
  state: z.string().min(2).max(80).optional(),
  pinCode: z.string().regex(/^\d{6}$/).optional(),
  contactMobile: z.string().min(10).optional(),
  declaredCapacity: z.number().int().min(1).max(20000).optional(),
  openingHours: z
    .record(z.object({ open: z.string(), close: z.string(), is24x7: z.boolean().optional() }))
    .optional(),
  demoEnabled: z.boolean().optional(),
  demoIsFree: z.boolean().optional(),
  demoFeePaise: z.number().int().min(0).max(500000).optional(),
  demoDurationDays: z.number().int().min(1).max(30).optional(),
  shiftPricing: z
    .record(z.object({ enabled: z.boolean(), label: z.string(), feePaise: z.number().int().min(0) }))
    .optional(),
  managerUserId: z.string().uuid().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "branches:write", branchId: id });
    const body = patchBranchSchema.parse(await req.json());

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .update(branches)
        .set({
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.addressLine !== undefined ? { addressLine: body.addressLine.trim() } : {}),
          ...(body.city !== undefined ? { city: body.city.trim() } : {}),
          ...(body.state !== undefined ? { state: body.state.trim() } : {}),
          ...(body.pinCode !== undefined ? { pinCode: body.pinCode } : {}),
          ...(body.contactMobile !== undefined
            ? { contactMobileE164: normalizePhoneE164(body.contactMobile) }
            : {}),
          ...(body.declaredCapacity !== undefined
            ? { declaredCapacity: body.declaredCapacity }
            : {}),
          ...(body.openingHours !== undefined ? { openingHours: body.openingHours } : {}),
          ...(body.demoEnabled !== undefined ? { demoEnabled: body.demoEnabled } : {}),
          ...(body.demoIsFree !== undefined ? { demoIsFree: body.demoIsFree } : {}),
          ...(body.demoIsFree === true
            ? { demoFeePaise: 0 }
            : body.demoFeePaise !== undefined
              ? { demoFeePaise: body.demoFeePaise }
              : {}),
          ...(body.demoDurationDays !== undefined
            ? { demoDurationDays: body.demoDurationDays }
            : {}),
          ...(body.shiftPricing !== undefined
            ? { shiftPricing: normalizeShiftPricing(body.shiftPricing) }
            : {}),
          ...(body.managerUserId !== undefined ? { managerUserId: body.managerUserId } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(branches.id, id), eq(branches.organizationId, ctx.organizationId)))
        .returning();

      if (!row) throw new AppError("NOT_FOUND", "Branch not found", 404);
      return row;
    });

    return ok({ branch: updated });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "branches:archive", branchId: id });

    const archived = await withTenant(ctx.organizationId, async (tx) => {
      const activeBranches = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.organizationId, ctx.organizationId), eq(branches.status, "ACTIVE")));

      if (activeBranches.length <= 1) {
        throw new AppError("VALIDATION_ERROR", "Cannot archive the last active branch", 400);
      }

      const [row] = await tx
        .update(branches)
        .set({ status: "ARCHIVED", updatedAt: new Date() })
        .where(
          and(
            eq(branches.id, id),
            eq(branches.organizationId, ctx.organizationId),
            eq(branches.status, "ACTIVE")
          )
        )
        .returning();

      if (!row) throw new AppError("NOT_FOUND", "Active branch not found", 404);
      await decrementQuota(tx, ctx.organizationId, "branches", 1);
      return row;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "branch.archived",
      entityType: "branch",
      entityId: archived.id,
    });

    return ok({ archived: true, branchId: archived.id });
  } catch (error) {
    return fail(error);
  }
}
