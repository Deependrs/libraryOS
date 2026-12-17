import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { libraryOffers, offerBroadcasts } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "memberships:read" });
    const data = await withTenant(ctx.organizationId, async (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return { offers: [], broadcasts: [] };
      }
      const branchScope = !ctx.isOrgOwner
        ? or(isNull(libraryOffers.branchId), inArray(libraryOffers.branchId, ctx.allowedBranchIds))
        : undefined;
      const offers = await tx
        .select()
        .from(libraryOffers)
        .where(and(eq(libraryOffers.organizationId, ctx.organizationId), branchScope))
        .orderBy(desc(libraryOffers.createdAt));

      const broadcasts = await tx
        .select()
        .from(offerBroadcasts)
        .where(
          and(
            eq(offerBroadcasts.organizationId, ctx.organizationId),
            !ctx.isOrgOwner ? inArray(offerBroadcasts.branchId, ctx.allowedBranchIds) : undefined
          )
        )
        .orderBy(desc(offerBroadcasts.createdAt))
        .limit(50);

      return { offers, broadcasts };
    });

    return ok(data);
  } catch (error) {
    return fail(error);
  }
}

const createOfferSchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(500).optional(),
  promoCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,20}$/, "Promo code must be 3-20 alphanumeric chars")
    .optional()
    .or(z.literal("")),
  discountType: z.enum(["PERCENTAGE", "FLAT_PAISE"]),
  discountValue: z.number().int().positive(),
  audience: z.enum(["NEW_STUDENTS", "EXISTING_STUDENTS", "ALL"]).default("ALL"),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function POST(req: NextRequest) {
  try {
    const body = createOfferSchema.parse(await req.json());
    const ctx = await requireTenantContext({
      permission: "memberships:write",
      ...(body.branchId ? { branchId: body.branchId } : {}),
    });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can create promotional offers", 403);
    }

    if (body.discountType === "PERCENTAGE" && body.discountValue > 100) {
      throw new AppError("VALIDATION_ERROR", "Percentage discount cannot exceed 100%", 422);
    }

    const validFrom = body.validFrom ?? new Date().toISOString().slice(0, 10);
    if (body.validUntil < validFrom) {
      throw new AppError("VALIDATION_ERROR", "validUntil must be on or after validFrom", 422);
    }

    const offer = await withTenant(ctx.organizationId, async (tx) => {
      const [ins] = await tx
        .insert(libraryOffers)
        .values({
          organizationId: ctx.organizationId,
          branchId: body.branchId ?? null,
          title: body.title,
          description: body.description || null,
          promoCode: body.promoCode || null,
          discountType: body.discountType,
          discountValue: body.discountValue,
          audience: body.audience,
          validFrom,
          validUntil: body.validUntil,
          isActive: true,
          createdBy: ctx.userId,
        })
        .returning();
      return ins;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "offer.created",
      entityType: "library_offer",
      entityId: offer.id,
    });

    return ok({ offer }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}

const patchOfferSchema = z.object({
  offerId: z.string().uuid(),
  isActive: z.boolean(),
});

export async function PATCH(req: NextRequest) {
  try {
    const body = patchOfferSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "memberships:write" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can modify promotional offers", 403);
    }

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .update(libraryOffers)
        .set({ isActive: body.isActive })
        .where(
          and(
            eq(libraryOffers.id, body.offerId),
            eq(libraryOffers.organizationId, ctx.organizationId)
          )
        )
        .returning();
      if (!row) throw new AppError("NOT_FOUND", "Offer not found", 404);
      return row;
    });

    return ok({ offer: updated });
  } catch (error) {
    return fail(error);
  }
}
