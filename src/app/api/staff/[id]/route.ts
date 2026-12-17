import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, inArray, or } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import {
  attendance,
  branches,
  cashCollections,
  cashPaymentRequests,
  cashReconciliations,
  dataPrivacyRequests,
  enquiryFollowups,
  libraryOffers,
  memberships,
  offerBroadcasts,
  payments,
  refunds,
  roles,
  seatAssignments,
  sessions,
  studentExtensionRequests,
  supportTickets,
  userBranchAccess,
  userRoles,
  users,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { decrementQuota } from "@/server/entitlements/engine";
import { recordAuditLog } from "@/server/audit/logger";

const updateStaffSchema = z.object({
  roleCode: z.enum(["BRANCH_MANAGER", "ACCOUNTANT", "RECEPTIONIST", "STAFF"]).optional(),
  branchIds: z.array(z.string().uuid()).min(1).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await requireTenantContext({ permission: "staff:manage" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can modify staff members", 403);
    }
    const body = updateStaffSchema.parse(await req.json());

    if (id === ctx.userId) {
      throw new AppError("VALIDATION_ERROR", "Cannot modify your own owner role from staff panel", 400);
    }

    const updated = await withTenant(ctx.organizationId, async (tx) => {
      const [target] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, id), eq(users.organizationId, ctx.organizationId), eq(users.isActive, true)))
        .limit(1);

      if (!target) throw new AppError("NOT_FOUND", "Staff member not found", 404);

      const targetRoles = await tx
        .select({ roleCode: roles.code })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(and(eq(userRoles.organizationId, ctx.organizationId), eq(userRoles.userId, id)));

      if (targetRoles.some((r) => r.roleCode === "ORG_OWNER")) {
        throw new AppError("FORBIDDEN_ROLE", "Cannot modify organization owner account", 403);
      }

      if (body.roleCode) {
        const [roleRow] = await getAdminDb()
          .select()
          .from(roles)
          .where(eq(roles.code, body.roleCode))
          .limit(1);
        if (!roleRow) throw new AppError("NOT_FOUND", "Role not found", 404);

        await tx
          .delete(userRoles)
          .where(and(eq(userRoles.organizationId, ctx.organizationId), eq(userRoles.userId, id)));
        await tx.insert(userRoles).values({
          organizationId: ctx.organizationId,
          userId: id,
          roleId: roleRow.id,
        });
      }

      if (body.branchIds) {
        const uniqueBranchIds = Array.from(new Set(body.branchIds));
        const validBranches = await tx
          .select({ id: branches.id })
          .from(branches)
          .where(and(eq(branches.organizationId, ctx.organizationId), inArray(branches.id, uniqueBranchIds)));

        if (validBranches.length !== uniqueBranchIds.length) {
          throw new AppError("VALIDATION_ERROR", "Selected branch does not belong to your organization", 400);
        }

        await tx
          .delete(userBranchAccess)
          .where(and(eq(userBranchAccess.organizationId, ctx.organizationId), eq(userBranchAccess.userId, id)));

        for (const branchId of uniqueBranchIds) {
          await tx.insert(userBranchAccess).values({
            organizationId: ctx.organizationId,
            userId: id,
            branchId,
          });
        }
      }

      return target;
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "staff.updated",
      entityType: "user",
      entityId: updated.id,
      metadata: { roleCode: body.roleCode, branchIds: body.branchIds },
    });

    return ok({ updated: true, staffId: updated.id });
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
    const ctx = await requireTenantContext({ permission: "staff:manage" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can delete staff members", 403);
    }

    if (id === ctx.userId) {
      throw new AppError("VALIDATION_ERROR", "You cannot delete your own account", 400);
    }

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [target] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, id), eq(users.organizationId, ctx.organizationId), eq(users.isActive, true)))
        .limit(1);

      if (!target) throw new AppError("NOT_FOUND", "Staff member not found", 404);

      const targetRoles = await tx
        .select({ roleCode: roles.code })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(and(eq(userRoles.organizationId, ctx.organizationId), eq(userRoles.userId, id)));

      if (targetRoles.some((r) => r.roleCode === "ORG_OWNER")) {
        throw new AppError("FORBIDDEN_ROLE", "Organization owner account cannot be deleted", 403);
      }

      // Revoke active sessions and remove role + branch assignments
      await tx
        .delete(sessions)
        .where(and(eq(sessions.userId, id), eq(sessions.organizationId, ctx.organizationId)));
      await tx
        .delete(userRoles)
        .where(and(eq(userRoles.organizationId, ctx.organizationId), eq(userRoles.userId, id)));
      await tx
        .delete(userBranchAccess)
        .where(and(eq(userBranchAccess.organizationId, ctx.organizationId), eq(userBranchAccess.userId, id)));

      // Check all referencing operational/financial tables; if referenced, soft-archive cleanly while freeing mobile/email
      const refs = await Promise.all([
        tx.select({ id: cashPaymentRequests.id }).from(cashPaymentRequests).where(or(eq(cashPaymentRequests.collectedBy, id), eq(cashPaymentRequests.verifiedBy, id))).limit(1),
        tx.select({ id: cashCollections.id }).from(cashCollections).where(or(eq(cashCollections.collectedBy, id), eq(cashCollections.verifiedBy, id))).limit(1),
        tx.select({ id: cashReconciliations.id }).from(cashReconciliations).where(or(eq(cashReconciliations.reconciledBy, id), eq(cashReconciliations.verifiedBy, id))).limit(1),
        tx.select({ id: supportTickets.id }).from(supportTickets).where(eq(supportTickets.createdByUserId, id)).limit(1),
        tx.select({ id: dataPrivacyRequests.id }).from(dataPrivacyRequests).where(or(eq(dataPrivacyRequests.requestedBy, id), eq(dataPrivacyRequests.resolvedBy, id))).limit(1),
        tx.select({ id: payments.id }).from(payments).where(eq(payments.recordedBy, id)).limit(1),
        tx.select({ id: refunds.id }).from(refunds).where(eq(refunds.approvedBy, id)).limit(1),
        tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.createdBy, id)).limit(1),
        tx.select({ id: seatAssignments.id }).from(seatAssignments).where(eq(seatAssignments.assignedBy, id)).limit(1),
        tx.select({ id: attendance.id }).from(attendance).where(eq(attendance.recordedBy, id)).limit(1),
        tx.select({ id: studentExtensionRequests.id }).from(studentExtensionRequests).where(eq(studentExtensionRequests.reviewedBy, id)).limit(1),
        tx.select({ id: libraryOffers.id }).from(libraryOffers).where(eq(libraryOffers.createdBy, id)).limit(1),
        tx.select({ id: offerBroadcasts.id }).from(offerBroadcasts).where(eq(offerBroadcasts.sentBy, id)).limit(1),
        tx.select({ id: enquiryFollowups.id }).from(enquiryFollowups).where(eq(enquiryFollowups.createdBy, id)).limit(1),
      ]);

      const hasLedgerRefs = refs.some((r) => r.length > 0);

      if (hasLedgerRefs) {
        const suffix = `.deleted.${Date.now()}`;
        await tx
          .update(users)
          .set({
            isActive: false,
            mobileE164: `${target.mobileE164}${suffix}`,
            email: `${target.email}${suffix}`,
            updatedAt: new Date(),
          })
          .where(and(eq(users.id, id), eq(users.organizationId, ctx.organizationId)));
      } else {
        await tx
          .delete(users)
          .where(and(eq(users.id, id), eq(users.organizationId, ctx.organizationId)));
      }

      await decrementQuota(tx, ctx.organizationId, "staff_accounts", 1);

      return { id: target.id, fullName: target.fullName, archived: hasLedgerRefs };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "staff.deleted",
      entityType: "user",
      entityId: result.id,
      metadata: { archived: result.archived },
    });

    return ok({ deleted: true, staffId: result.id });
  } catch (error) {
    return fail(error);
  }
}
