import { cookies } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  sessions,
  users,
  organizations,
  userRoles,
  roles,
  rolePermissions,
  permissions,
  userBranchAccess,
  platformAdmins,
  students,
} from "@/db/schema";
import { generateRandomToken, hmacSha256Hex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/api-response";

export const SESSION_COOKIE_NAME = "libraryos_session";
export const ADMIN_SESSION_COOKIE_NAME = "libraryos_admin_session";
export const STUDENT_SESSION_COOKIE_NAME = "libraryos_student_session";
const SESSION_TTL_DAYS = 7;

export interface TenantSessionContext {
  actorType: "TENANT_USER";
  sessionId: string;
  userId: string;
  organizationId: string;
  organizationStatus: string;
  fullName: string;
  email: string;
  preferredLanguage: "en" | "hi";
  roleCodes: string[];
  permissions: Set<string>;
  isOrgOwner: boolean;
  allowedBranchIds: string[]; // empty unless non-owner; owners can access all org branches
}

export interface PlatformAdminContext {
  actorType: "PLATFORM_ADMIN";
  sessionId: string;
  adminId: string;
  email: string;
  fullName: string;
  role: "SUPER_ADMIN" | "PLATFORM_SUPPORT";
}

function hashSessionToken(rawToken: string): string {
  return hmacSha256Hex(getEnv().SESSION_SECRET, rawToken);
}

export async function createTenantSession(params: {
  userId: string;
  organizationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await getAdminDb().insert(sessions).values({
    actorType: "TENANT_USER",
    userId: params.userId,
    organizationId: params.organizationId,
    tokenHash,
    ipAddress: params.ipAddress ?? null,
    userAgent: params.userAgent ?? null,
    expiresAt,
  });

  return { rawToken, expiresAt };
}

export async function createPlatformAdminSession(params: {
  adminId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12h admin session

  await getAdminDb().insert(sessions).values({
    actorType: "PLATFORM_ADMIN",
    platformAdminId: params.adminId,
    tokenHash,
    ipAddress: params.ipAddress ?? null,
    userAgent: params.userAgent ?? null,
    expiresAt,
  });

  return { rawToken, expiresAt };
}

export async function setSessionCookie(
  rawToken: string,
  expiresAt: Date,
  cookieName: string = SESSION_COOKIE_NAME
) {
  const cookieStore = await cookies();
  cookieStore.set(cookieName, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(ADMIN_SESSION_COOKIE_NAME);
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  for (const name of [SESSION_COOKIE_NAME, ADMIN_SESSION_COOKIE_NAME, STUDENT_SESSION_COOKIE_NAME]) {
    const rawToken = cookieStore.get(name)?.value;
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      await getAdminDb()
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.tokenHash, tokenHash));
    }
    cookieStore.delete(name);
  }
}

export async function resolveTenantSessionFromToken(rawToken: string): Promise<TenantSessionContext | null> {
  const tokenHash = hashSessionToken(rawToken);
  const db = getAdminDb();

  const [sess] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        eq(sessions.actorType, "TENANT_USER"),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!sess || !sess.userId || !sess.organizationId) return null;

  const [userRow] = await db
    .select({
      user: users,
      orgStatus: organizations.status,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(and(eq(users.id, sess.userId), eq(users.organizationId, sess.organizationId)))
    .limit(1);

  if (!userRow || !userRow.user.isActive) return null;

  const roleRows = await db
    .select({
      roleCode: roles.code,
      permCode: permissions.code,
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .leftJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
    .leftJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(and(eq(userRoles.organizationId, sess.organizationId), eq(userRoles.userId, sess.userId)));

  const roleCodes = Array.from(new Set(roleRows.map((r) => r.roleCode)));
  const permSet = new Set<string>();
  for (const r of roleRows) {
    if (r.permCode) permSet.add(r.permCode);
  }

  const isOrgOwner = roleCodes.includes("ORG_OWNER");
  let allowedBranchIds: string[] = [];
  if (!isOrgOwner) {
    const branchRows = await db
      .select({ branchId: userBranchAccess.branchId })
      .from(userBranchAccess)
      .where(and(eq(userBranchAccess.organizationId, sess.organizationId), eq(userBranchAccess.userId, sess.userId)));
    allowedBranchIds = branchRows.map((b) => b.branchId);
  }

  return {
    actorType: "TENANT_USER",
    sessionId: sess.id,
    userId: userRow.user.id,
    organizationId: sess.organizationId,
    organizationStatus: userRow.orgStatus,
    fullName: userRow.user.fullName,
    email: userRow.user.email,
    preferredLanguage: userRow.user.preferredLanguage === "hi" ? "hi" : "en",
    roleCodes,
    permissions: permSet,
    isOrgOwner,
    allowedBranchIds,
  };
}

export async function requireTenantContext(options?: {
  permission?: string;
  branchId?: string;
  allowSuspended?: boolean;
}): Promise<TenantSessionContext> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401);
  }

  const ctx = await resolveTenantSessionFromToken(rawToken);
  if (!ctx) {
    throw new AppError("UNAUTHORIZED", "Session is invalid or expired", 401);
  }

  if (!options?.allowSuspended && ctx.organizationStatus === "SUSPENDED") {
    throw new AppError("ORG_SUSPENDED", "Organization account is currently suspended", 403);
  }

  if (options?.permission && !ctx.permissions.has(options.permission)) {
    throw new AppError("FORBIDDEN_ROLE", `Missing permission: ${options.permission}`, 403);
  }

  if (options?.branchId && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(options.branchId)) {
    throw new AppError("FORBIDDEN_BRANCH", "You do not have access to this branch", 403);
  }

  return ctx;
}

export interface StudentSessionContext {
  actorType: "STUDENT";
  sessionId: string;
  studentId: string;
  organizationId: string;
  branchId: string;
  studentCode: string;
  fullName: string;
  mobileE164: string;
}

export async function createStudentSession(params: {
  studentId: string;
  organizationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateRandomToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await getAdminDb().insert(sessions).values({
    actorType: "STUDENT",
    studentId: params.studentId,
    organizationId: params.organizationId,
    tokenHash,
    ipAddress: params.ipAddress ?? null,
    userAgent: params.userAgent ?? null,
    expiresAt,
  });

  return { rawToken, expiresAt };
}

export async function resolveStudentSessionFromToken(
  rawToken: string
): Promise<StudentSessionContext | null> {
  const tokenHash = hashSessionToken(rawToken);
  const db = getAdminDb();

  const [row] = await db
    .select({
      sessionId: sessions.id,
      student: students,
      orgStatus: organizations.status,
    })
    .from(sessions)
    .innerJoin(students, eq(sessions.studentId, students.id))
    .innerJoin(organizations, eq(students.organizationId, organizations.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        eq(sessions.actorType, "STUDENT"),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
        isNull(students.deletedAt)
      )
    )
    .limit(1);

  if (!row || row.orgStatus === "SUSPENDED") return null;

  return {
    actorType: "STUDENT",
    sessionId: row.sessionId,
    studentId: row.student.id,
    organizationId: row.student.organizationId,
    branchId: row.student.branchId,
    studentCode: row.student.studentCode,
    fullName: row.student.fullName,
    mobileE164: row.student.mobileE164,
  };
}

export async function requireStudentContext(): Promise<StudentSessionContext> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(STUDENT_SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    throw new AppError("UNAUTHORIZED", "Student authentication required", 401);
  }

  const tokenHash = hashSessionToken(rawToken);
  const db = getAdminDb();

  const [row] = await db
    .select({
      sessionId: sessions.id,
      student: students,
      orgStatus: organizations.status,
    })
    .from(sessions)
    .innerJoin(students, eq(sessions.studentId, students.id))
    .innerJoin(organizations, eq(students.organizationId, organizations.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        eq(sessions.actorType, "STUDENT"),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
        isNull(students.deletedAt)
      )
    )
    .limit(1);

  if (!row) {
    throw new AppError("UNAUTHORIZED", "Student session invalid or expired", 401);
  }
  if (row.orgStatus === "SUSPENDED") {
    throw new AppError("ORG_SUSPENDED", "This library is currently suspended", 403);
  }

  return {
    actorType: "STUDENT",
    sessionId: row.sessionId,
    studentId: row.student.id,
    organizationId: row.student.organizationId,
    branchId: row.student.branchId,
    studentCode: row.student.studentCode,
    fullName: row.student.fullName,
    mobileE164: row.student.mobileE164,
  };
}

export async function requirePlatformAdminContext(superAdminOnly = false): Promise<PlatformAdminContext> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    throw new AppError("UNAUTHORIZED", "Platform admin authentication required", 401);
  }

  const tokenHash = hashSessionToken(rawToken);
  const db = getAdminDb();

  const [row] = await db
    .select({
      sessionId: sessions.id,
      admin: platformAdmins,
    })
    .from(sessions)
    .innerJoin(platformAdmins, eq(sessions.platformAdminId, platformAdmins.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        eq(sessions.actorType, "PLATFORM_ADMIN"),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!row || !row.admin.isActive) {
    throw new AppError("UNAUTHORIZED", "Admin session invalid or expired", 401);
  }

  const role = row.admin.role as "SUPER_ADMIN" | "PLATFORM_SUPPORT";
  if (superAdminOnly && role !== "SUPER_ADMIN") {
    throw new AppError("FORBIDDEN_ROLE", "Super Admin role required", 403);
  }

  return {
    actorType: "PLATFORM_ADMIN",
    sessionId: row.sessionId,
    adminId: row.admin.id,
    email: row.admin.email,
    fullName: row.admin.fullName,
    role,
  };
}
