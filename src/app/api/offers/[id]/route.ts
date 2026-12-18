import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { libraryOffers } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: offerId } = await context.params;
    if (!UUID_REGEX.test(offerId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid offer id", 400);
    }

    const ctx = await requireTenantContext({ permission: "memberships:write" });
    if (!ctx.isOrgOwner) {
      throw new AppError(
        "FORBIDDEN_ROLE",
        "Only the library owner can delete promotional offers",
        403
      );
    }

    const deletedOffer = await withTenant(ctx.organizationId, async (tx) => {
      const [deleted] = await tx
        .delete(libraryOffers)
        .where(
          and(
            eq(libraryOffers.id, offerId),
            eq(libraryOffers.organizationId, ctx.organizationId)
          )
        )
        .returning();

      if (!deleted) {
        throw new AppError("NOT_FOUND", "Offer not found", 404);
      }

      return deleted;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "offer.deleted",
      entityType: "library_offer",
      entityId: deletedOffer.id,
      metadata: { title: deletedOffer.title, promoCode: deletedOffer.promoCode },
    });

    return ok({ deleted: true, id: deletedOffer.id });
  } catch (error) {
    return fail(error);
  }
}
