import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { libraryOffers, offerBroadcasts, studentOfferInbox, students } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { assertFeatureEnabled } from "@/server/entitlements/engine";
import { queueAndSendWhatsappMessage } from "@/server/whatsapp/service";
import { recordAuditLog } from "@/server/audit/logger";

const broadcastSchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  targetSegment: z.enum(["ALL", "ACTIVE", "EXPIRED"]).default("ALL"),
  sendWhatsapp: z.boolean().default(false),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: offerId } = await context.params;
    const body = broadcastSchema.parse(await req.json());
    const ctx = await requireTenantContext({
      permission: "memberships:write",
      ...(body.branchId ? { branchId: body.branchId } : {}),
    });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can broadcast promotional offers", 403);
    }

    if (body.sendWhatsapp) {
      await assertFeatureEnabled(ctx.organizationId, "whatsapp_automation");
    }

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [offer] = await tx
        .select()
        .from(libraryOffers)
        .where(
          and(
            eq(libraryOffers.id, offerId),
            eq(libraryOffers.organizationId, ctx.organizationId)
          )
        )
        .limit(1);

      if (!offer) throw new AppError("NOT_FOUND", "Offer not found", 404);

      const branchFilter = body.branchId ?? offer.branchId;
      if (branchFilter && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(branchFilter)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      const studentRows = await tx
        .select({
          id: students.id,
          branchId: students.branchId,
          fullName: students.fullName,
        })
        .from(students)
        .where(
          and(
            eq(students.organizationId, ctx.organizationId),
            isNull(students.deletedAt),
            branchFilter ? eq(students.branchId, branchFilter) : undefined,
            !ctx.isOrgOwner && ctx.allowedBranchIds.length > 0
              ? inArray(students.branchId, ctx.allowedBranchIds)
              : undefined,
            body.targetSegment !== "ALL" ? eq(students.status, body.targetSegment) : undefined
          )
        );

      const [broadcast] = await tx
        .insert(offerBroadcasts)
        .values({
          organizationId: ctx.organizationId,
          branchId: branchFilter ?? null,
          offerId: offer.id,
          targetSegment: body.targetSegment,
          sendWhatsapp: body.sendWhatsapp,
          totalTargeted: studentRows.length,
          sentBy: ctx.userId,
        })
        .returning();

      let inAppDelivered = 0;
      for (const s of studentRows) {
        const ins = await tx
          .insert(studentOfferInbox)
          .values({
            organizationId: ctx.organizationId,
            offerId: offer.id,
            broadcastId: broadcast.id,
            studentId: s.id,
          })
          .onConflictDoNothing()
          .returning({ id: studentOfferInbox.id });
        if (ins.length > 0) inAppDelivered += 1;
      }

      await tx
        .update(offerBroadcasts)
        .set({ inAppDelivered })
        .where(eq(offerBroadcasts.id, broadcast.id));

      return { offer, broadcast, studentRows, inAppDelivered };
    });

    // Optional WhatsApp bulk broadcast (respects opt-in & monthly quota)
    let whatsappDispatched = 0;
    let whatsappSkipped = 0;

    if (body.sendWhatsapp) {
      for (const s of result.studentRows) {
        try {
          const wa = await queueAndSendWhatsappMessage({
            organizationId: ctx.organizationId,
            branchId: s.branchId,
            studentId: s.id,
            templateKey: "OFFER_PROMO",
            idempotencyKey: `offer:${result.offer.id}:student:${s.id}`,
            variables: [s.fullName, result.offer.title, result.offer.promoCode || "DIRECT"],
          });
          if (wa.dispatched) whatsappDispatched += 1;
          else whatsappSkipped += 1;
        } catch {
          whatsappSkipped += 1;
        }
      }

      await withTenant(ctx.organizationId, (tx) =>
        tx
          .update(offerBroadcasts)
          .set({ whatsappDispatched, whatsappSkipped })
          .where(eq(offerBroadcasts.id, result.broadcast.id))
      );
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "offer.broadcasted",
      entityType: "offer_broadcast",
      entityId: result.broadcast.id,
      metadata: {
        offerId: result.offer.id,
        totalTargeted: result.studentRows.length,
        inAppDelivered: result.inAppDelivered,
        whatsappDispatched,
        whatsappSkipped,
      },
    });

    return ok(
      {
        broadcastId: result.broadcast.id,
        totalTargeted: result.studentRows.length,
        inAppDelivered: result.inAppDelivered,
        whatsappDispatched,
        whatsappSkipped,
      },
      undefined,
      201
    );
  } catch (error) {
    return fail(error);
  }
}
