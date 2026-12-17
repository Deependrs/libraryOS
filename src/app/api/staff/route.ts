import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { branches, roles, userBranchAccess, userRoles, users } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { generateRandomToken, hashPassword } from "@/lib/crypto";
import { normalizePhoneE164 } from "@/lib/phone";
import { requireTenantContext } from "@/server/auth/session";
import { assertAndIncrementQuota, assertFeatureEnabled } from "@/server/entitlements/engine";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "staff:manage" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can view staff accounts", 403);
    }
    const rows = await withTenant(ctx.organizationId, async (tx) => {
      const staffUsers = await tx
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          mobileE164: users.mobileE164,
          isActive: users.isActive,
          preferredLanguage: users.preferredLanguage,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(and(eq(users.organizationId, ctx.organizationId), eq(users.isActive, true)));

      const assignedRoles = await tx
        .select({
          userId: userRoles.userId,
          roleCode: roles.code,
          roleName: roles.name,
        })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.organizationId, ctx.organizationId));

      const branchAssignments = await tx
        .select({
          userId: userBranchAccess.userId,
          branchId: userBranchAccess.branchId,
          branchName: branches.name,
          branchCode: branches.code,
        })
        .from(userBranchAccess)
        .innerJoin(branches, eq(userBranchAccess.branchId, branches.id))
        .where(eq(userBranchAccess.organizationId, ctx.organizationId));

      return staffUsers.map((u) => {
        const userRoleList = assignedRoles.filter((r) => r.userId === u.id);
        const userBranches = branchAssignments.filter((b) => b.userId === u.id);
        return {
          ...u,
          isOwner: userRoleList.some((r) => r.roleCode === "ORG_OWNER"),
          roles: userRoleList,
          branchIds: userBranches.map((b) => b.branchId),
          branches: userBranches.map((b) => ({
            id: b.branchId,
            name: b.branchName,
            code: b.branchCode,
          })),
        };
      });
    });

    return ok({ staff: rows });
  } catch (error) {
    return fail(error);
  }
}

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  mobile: z.string().trim().min(10, "Enter a valid 10-digit mobile number"),
  email: z.string().trim().email("Enter a valid email address").optional().or(z.literal("")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .optional()
    .or(z.literal("")),
  roleCode: z.enum(["BRANCH_MANAGER", "ACCOUNTANT", "RECEPTIONIST", "STAFF"]),
  branchIds: z.array(z.string().uuid()).min(1, "Select at least one library branch"),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "staff:manage" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can add staff members", 403);
    }
    const body = createStaffSchema.parse(await req.json());
    const mobileE164 = normalizePhoneE164(body.mobile);
    const uniqueBranchIds = Array.from(new Set(body.branchIds));

    const email =
      body.email && body.email.trim().length > 0
        ? body.email.trim().toLowerCase()
        : `staff.${mobileE164.replace(/\D/g, "")}.${generateRandomToken(3)}@staff.libraryos.local`;

    const [roleRow] = await getAdminDb()
      .select()
      .from(roles)
      .where(eq(roles.code, body.roleCode))
      .limit(1);

    if (!roleRow) throw new AppError("NOT_FOUND", "Role not found", 404);

    const rawPassword =
      body.password && body.password.length >= 8 ? body.password : generateRandomToken(24);
    const passwordHash = await hashPassword(rawPassword);

    const created = await withTenant(ctx.organizationId, async (tx) => {
      await assertFeatureEnabled(ctx.organizationId, "rbac_roles", tx);

      const validBranches = await tx
        .select({ id: branches.id, name: branches.name, code: branches.code })
        .from(branches)
        .where(and(eq(branches.organizationId, ctx.organizationId), inArray(branches.id, uniqueBranchIds)));

      if (validBranches.length !== uniqueBranchIds.length) {
        throw new AppError("VALIDATION_ERROR", "Selected library branch does not belong to your organization", 400);
      }

      const existingMobile = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.organizationId, ctx.organizationId), eq(users.mobileE164, mobileE164)))
        .limit(1);

      if (existingMobile.length > 0) {
        throw new AppError(
          "DUPLICATE_RECORD",
          "A staff account with this mobile number already exists in your organization",
          409
        );
      }

      const existingEmail = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.organizationId, ctx.organizationId), eq(users.email, email)))
        .limit(1);

      if (existingEmail.length > 0) {
        throw new AppError("DUPLICATE_RECORD", "A user with this email already exists in your organization", 409);
      }

      await assertAndIncrementQuota(tx, ctx.organizationId, "staff_accounts", 1);

      const [staffUser] = await tx
        .insert(users)
        .values({
          organizationId: ctx.organizationId,
          fullName: body.fullName.trim(),
          email,
          mobileE164,
          passwordHash,
          preferredLanguage: "en",
          mobileVerifiedAt: new Date(),
        })
        .returning({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          mobileE164: users.mobileE164,
        });

      await tx.insert(userRoles).values({
        organizationId: ctx.organizationId,
        userId: staffUser.id,
        roleId: roleRow.id,
      });

      for (const branchId of uniqueBranchIds) {
        await tx
          .insert(userBranchAccess)
          .values({
            organizationId: ctx.organizationId,
            userId: staffUser.id,
            branchId,
          })
          .onConflictDoNothing();
      }

      return {
        ...staffUser,
        isOwner: false,
        roles: [{ roleCode: roleRow.code, roleName: roleRow.name }],
        branchIds: uniqueBranchIds,
        branches: validBranches,
      };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "staff.created",
      entityType: "user",
      entityId: created.id,
      metadata: { roleCode: body.roleCode, branchIds: uniqueBranchIds },
    });

    return ok({ staff: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
