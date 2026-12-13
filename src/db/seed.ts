import "dotenv/config";
import { hash } from "@node-rs/argon2";
import { getAdminDb, closeDbPools } from "./client";
import {
  platformAdmins,
  subscriptionPlans,
  planFeatures,
  roles,
  permissions,
  rolePermissions,
  whatsappPlanEntitlements,
  whatsappPlatformControls,
} from "./schema";
import { eq, and } from "drizzle-orm";

const PLAN_DEFINITIONS = [
  {
    code: "FREE",
    version: 1,
    displayName: "Free",
    description: "Starter tier for small single-branch reading rooms (up to 30 seats).",
    monthlyPricePaise: 0,
    annualPricePaise: 0,
    trialDays: 0,
    features: [
      { key: "max_branches", type: "INTEGER", intValue: 1 },
      { key: "max_seats", type: "INTEGER", intValue: 30 },
      { key: "max_active_students", type: "INTEGER", intValue: 50 },
      { key: "max_staff_accounts", type: "INTEGER", intValue: 1 },
      { key: "max_whatsapp_monthly", type: "INTEGER", intValue: 0 },
      { key: "custom_membership_plans", type: "BOOLEAN", boolValue: false },
      { key: "pdf_receipts", type: "BOOLEAN", boolValue: false },
      { key: "whatsapp_automation", type: "BOOLEAN", boolValue: false },
      { key: "attendance_management", type: "BOOLEAN", boolValue: false },
      { key: "advanced_reports", type: "BOOLEAN", boolValue: false },
      { key: "csv_excel_export", type: "BOOLEAN", boolValue: false },
      { key: "rbac_roles", type: "BOOLEAN", boolValue: false },
      { key: "branch_analytics", type: "BOOLEAN", boolValue: false },
      { key: "bulk_import_export", type: "BOOLEAN", boolValue: false },
      { key: "api_access", type: "BOOLEAN", boolValue: false },
    ],
  },
  {
    code: "STARTER",
    version: 1,
    displayName: "Starter",
    description: "Single-branch plan for 1 library branch and up to 80 active students.",
    monthlyPricePaise: 99900, // ₹999
    annualPricePaise: 999000, // ₹9,990
    trialDays: 7,
    features: [
      { key: "max_branches", type: "INTEGER", intValue: 1 },
      { key: "max_seats", type: "INTEGER", intValue: 100 },
      { key: "max_active_students", type: "INTEGER", intValue: 80 },
      { key: "max_staff_accounts", type: "INTEGER", intValue: 2 },
      { key: "max_whatsapp_monthly", type: "INTEGER", intValue: 300 },
      { key: "custom_membership_plans", type: "BOOLEAN", boolValue: true },
      { key: "pdf_receipts", type: "BOOLEAN", boolValue: true },
      { key: "whatsapp_automation", type: "BOOLEAN", boolValue: true },
      { key: "attendance_management", type: "BOOLEAN", boolValue: true },
      { key: "advanced_reports", type: "BOOLEAN", boolValue: false },
      { key: "csv_excel_export", type: "BOOLEAN", boolValue: false },
      { key: "rbac_roles", type: "BOOLEAN", boolValue: true },
      { key: "branch_analytics", type: "BOOLEAN", boolValue: false },
      { key: "bulk_import_export", type: "BOOLEAN", boolValue: false },
      { key: "api_access", type: "BOOLEAN", boolValue: false },
    ],
  },
  {
    code: "PROFESSIONAL",
    version: 1,
    displayName: "Professional",
    description: "Dual-branch plan for 2 library branches and up to 180 active students.",
    monthlyPricePaise: 189900, // ₹1,899
    annualPricePaise: 1899000, // ₹18,990
    trialDays: 0,
    features: [
      { key: "max_branches", type: "INTEGER", intValue: 2 },
      { key: "max_seats", type: "INTEGER", intValue: 200 },
      { key: "max_active_students", type: "INTEGER", intValue: 180 },
      { key: "max_staff_accounts", type: "INTEGER", intValue: 5 },
      { key: "max_whatsapp_monthly", type: "INTEGER", intValue: 1000 },
      { key: "custom_membership_plans", type: "BOOLEAN", boolValue: true },
      { key: "pdf_receipts", type: "BOOLEAN", boolValue: true },
      { key: "whatsapp_automation", type: "BOOLEAN", boolValue: true },
      { key: "attendance_management", type: "BOOLEAN", boolValue: true },
      { key: "advanced_reports", type: "BOOLEAN", boolValue: true },
      { key: "csv_excel_export", type: "BOOLEAN", boolValue: true },
      { key: "rbac_roles", type: "BOOLEAN", boolValue: true },
      { key: "branch_analytics", type: "BOOLEAN", boolValue: true },
      { key: "bulk_import_export", type: "BOOLEAN", boolValue: false },
      { key: "api_access", type: "BOOLEAN", boolValue: false },
    ],
  },
  {
    code: "BUSINESS",
    version: 1,
    displayName: "Business",
    description: "Library chains with up to 5 branches, consolidated analytics, bulk tools & API.",
    monthlyPricePaise: 349900, // ₹3,499
    annualPricePaise: 3499000, // ₹34,990
    trialDays: 0,
    features: [
      { key: "max_branches", type: "INTEGER", intValue: 5 },
      { key: "max_seats", type: "INTEGER", intValue: 600 },
      { key: "max_active_students", type: "INTEGER", intValue: 500 },
      { key: "max_staff_accounts", type: "INTEGER", intValue: 15 },
      { key: "max_whatsapp_monthly", type: "INTEGER", intValue: 1500 },
      { key: "custom_membership_plans", type: "BOOLEAN", boolValue: true },
      { key: "pdf_receipts", type: "BOOLEAN", boolValue: true },
      { key: "whatsapp_automation", type: "BOOLEAN", boolValue: true },
      { key: "attendance_management", type: "BOOLEAN", boolValue: true },
      { key: "advanced_reports", type: "BOOLEAN", boolValue: true },
      { key: "csv_excel_export", type: "BOOLEAN", boolValue: true },
      { key: "rbac_roles", type: "BOOLEAN", boolValue: true },
      { key: "branch_analytics", type: "BOOLEAN", boolValue: true },
      { key: "bulk_import_export", type: "BOOLEAN", boolValue: true },
      { key: "api_access", type: "BOOLEAN", boolValue: true },
    ],
  },
  {
    code: "ENTERPRISE",
    version: 1,
    displayName: "Enterprise",
    description: "Custom infrastructure, unlimited quotas, SLA, and dedicated onboarding.",
    monthlyPricePaise: 0, // Custom quoted
    annualPricePaise: 0,
    trialDays: 0,
    features: [
      { key: "max_branches", type: "INTEGER", intValue: null },
      { key: "max_seats", type: "INTEGER", intValue: null },
      { key: "max_active_students", type: "INTEGER", intValue: null },
      { key: "max_staff_accounts", type: "INTEGER", intValue: null },
      { key: "max_whatsapp_monthly", type: "INTEGER", intValue: null },
      { key: "custom_membership_plans", type: "BOOLEAN", boolValue: true },
      { key: "pdf_receipts", type: "BOOLEAN", boolValue: true },
      { key: "whatsapp_automation", type: "BOOLEAN", boolValue: true },
      { key: "attendance_management", type: "BOOLEAN", boolValue: true },
      { key: "advanced_reports", type: "BOOLEAN", boolValue: true },
      { key: "csv_excel_export", type: "BOOLEAN", boolValue: true },
      { key: "rbac_roles", type: "BOOLEAN", boolValue: true },
      { key: "branch_analytics", type: "BOOLEAN", boolValue: true },
      { key: "bulk_import_export", type: "BOOLEAN", boolValue: true },
      { key: "api_access", type: "BOOLEAN", boolValue: true },
    ],
  },
] as const;

const PERMISSION_CODES = [
  { code: "org:settings", module: "organization", description: "Manage organization profile and settings" },
  { code: "staff:manage", module: "staff", description: "Invite, edit, and assign roles to staff" },
  { code: "billing:read", module: "billing", description: "View SaaS subscription and usage" },
  { code: "billing:manage", module: "billing", description: "Upgrade, downgrade, or cancel subscription" },
  { code: "branches:read", module: "branches", description: "View authorized branches" },
  { code: "branches:write", module: "branches", description: "Create and edit branches" },
  { code: "branches:archive", module: "branches", description: "Archive branches" },
  { code: "students:read", module: "students", description: "Search and view student profiles" },
  { code: "students:write", module: "students", description: "Register, edit, and transfer students" },
  { code: "students:import", module: "students", description: "Bulk import students" },
  { code: "seats:read", module: "seats", description: "View seat map and occupancy" },
  { code: "seats:write", module: "seats", description: "Configure seat inventory and categories" },
  { code: "seats:allocate", module: "seats", description: "Allocate, release, and transfer seats" },
  { code: "attendance:write", module: "attendance", description: "Record student check-in and check-out" },
  { code: "memberships:read", module: "memberships", description: "View memberships and plans" },
  { code: "memberships:write", module: "memberships", description: "Create, renew, extend, and cancel memberships" },
  { code: "payments:read", module: "payments", description: "View payments, dues, and receipts" },
  { code: "payments:write", module: "payments", description: "Record payments and issue receipts" },
  { code: "payments:refund", module: "payments", description: "Issue refunds and reversals" },
  { code: "reports:branch", module: "reports", description: "View branch operational & financial reports" },
  { code: "reports:org", module: "reports", description: "View organization-wide consolidated reports" },
  { code: "reports:export", module: "reports", description: "Export CSV, Excel, and PDF reports" },
  { code: "whatsapp:read", module: "whatsapp", description: "View WhatsApp message history" },
  { code: "whatsapp:send", module: "whatsapp", description: "Send WhatsApp reminders & configure templates" },
  { code: "privacy:manage", module: "privacy", description: "Handle DPDP access, correction, and deletion requests" },
] as const;

const ROLE_DEFINITIONS: Record<string, { name: string; description: string; perms: string[] }> = {
  ORG_OWNER: {
    name: "Organization Owner",
    description: "Full access across all branches, staff, billing, and consolidated analytics.",
    perms: PERMISSION_CODES.map((p) => p.code),
  },
  BRANCH_MANAGER: {
    name: "Branch Manager",
    description: "Full operational control for assigned branches (read-only on owner billing/reports/staff).",
    perms: [
      "billing:read",
      "branches:read",
      "students:read",
      "students:write",
      "students:import",
      "seats:read",
      "seats:write",
      "seats:allocate",
      "attendance:write",
      "memberships:read",
      "memberships:write",
      "payments:read",
      "payments:write",
      "reports:branch",
      "whatsapp:read",
      "whatsapp:send",
    ],
  },
  ACCOUNTANT: {
    name: "Accountant",
    description: "Financial ledger, collections, refunds, dues, and reports for assigned branches.",
    perms: [
      "billing:read",
      "branches:read",
      "students:read",
      "seats:read",
      "memberships:read",
      "payments:read",
      "payments:write",
      "payments:refund",
      "reports:branch",
      "whatsapp:read",
    ],
  },
  RECEPTIONIST: {
    name: "Receptionist",
    description: "Front-desk student onboarding, seat allocation, attendance, renewals & 1-click WhatsApp reminders.",
    perms: [
      "billing:read",
      "branches:read",
      "students:read",
      "students:write",
      "seats:read",
      "seats:allocate",
      "attendance:write",
      "memberships:read",
      "memberships:write",
      "payments:read",
      "payments:write",
      "reports:branch",
      "whatsapp:read",
      "whatsapp:send",
    ],
  },
  STAFF: {
    name: "Staff",
    description: "Floor staff for viewing branch overview, student lookup, and daily attendance check-in/out.",
    perms: [
      "billing:read",
      "branches:read",
      "students:read",
      "seats:read",
      "attendance:write",
      "memberships:read",
      "payments:read",
      "reports:branch",
      "whatsapp:read",
    ],
  },
};

export async function runSeed() {
  const db = getAdminDb();

  // 1. Seed Subscription Plans & Features
  for (const planDef of PLAN_DEFINITIONS) {
    const existing = await db
      .select()
      .from(subscriptionPlans)
      .where(and(eq(subscriptionPlans.code, planDef.code), eq(subscriptionPlans.version, planDef.version)))
      .limit(1);

    let planId: string;
    if (existing.length > 0) {
      planId = existing[0].id;
      await db
        .update(subscriptionPlans)
        .set({
          displayName: planDef.displayName,
          description: planDef.description,
          monthlyPricePaise: planDef.monthlyPricePaise,
          annualPricePaise: planDef.annualPricePaise,
          trialDays: planDef.trialDays,
          isPublic: planDef.code !== "ENTERPRISE",
          isActiveForNew: true,
        })
        .where(eq(subscriptionPlans.id, planId));
    } else {
      const [inserted] = await db
        .insert(subscriptionPlans)
        .values({
          code: planDef.code,
          version: planDef.version,
          displayName: planDef.displayName,
          description: planDef.description,
          monthlyPricePaise: planDef.monthlyPricePaise,
          annualPricePaise: planDef.annualPricePaise,
          trialDays: planDef.trialDays,
          isPublic: planDef.code !== "ENTERPRISE",
          isActiveForNew: true,
        })
        .returning({ id: subscriptionPlans.id });
      planId = inserted.id;
    }

    for (const feat of planDef.features) {
      await db
        .insert(planFeatures)
        .values({
          planId,
          featureKey: feat.key,
          valueType: feat.type,
          intValue: feat.type === "INTEGER" ? (feat.intValue ?? null) : null,
          boolValue: feat.type === "BOOLEAN" ? (feat.boolValue ?? null) : null,
        })
        .onConflictDoUpdate({
          target: [planFeatures.planId, planFeatures.featureKey],
          set: {
            valueType: feat.type,
            intValue: feat.type === "INTEGER" ? (feat.intValue ?? null) : null,
            boolValue: feat.type === "BOOLEAN" ? (feat.boolValue ?? null) : null,
          },
        });
    }
  }

  // 2. Seed Permissions & Roles
  const permIdMap = new Map<string, string>();
  for (const p of PERMISSION_CODES) {
    const existing = await db.select().from(permissions).where(eq(permissions.code, p.code)).limit(1);
    if (existing.length > 0) {
      permIdMap.set(p.code, existing[0].id);
    } else {
      const [inserted] = await db
        .insert(permissions)
        .values({ code: p.code, module: p.module, description: p.description })
        .returning({ id: permissions.id });
      permIdMap.set(p.code, inserted.id);
    }
  }

  for (const [code, roleDef] of Object.entries(ROLE_DEFINITIONS)) {
    const existing = await db.select().from(roles).where(eq(roles.code, code)).limit(1);
    let roleId: string;
    if (existing.length > 0) {
      roleId = existing[0].id;
    } else {
      const [inserted] = await db
        .insert(roles)
        .values({ code, name: roleDef.name, description: roleDef.description })
        .returning({ id: roles.id });
      roleId = inserted.id;
    }

    for (const permCode of roleDef.perms) {
      const permId = permIdMap.get(permCode);
      if (permId) {
        await db.insert(rolePermissions).values({ roleId, permissionId: permId }).onConflictDoNothing();
      }
    }
  }

  // 3. Seed Default Super Admin (only in dev/initial setup; password comes from env or safe dev default)
  const adminEmail = process.env.SEED_SUPER_ADMIN_EMAIL || "admin@libraryos.in";
  const adminPassword = process.env.SEED_SUPER_ADMIN_PASSWORD || "Admin@LibraryOS2026!";
  const existingAdmin = await db
    .select()
    .from(platformAdmins)
    .where(eq(platformAdmins.email, adminEmail))
    .limit(1);

  if (existingAdmin.length === 0) {
    const passwordHash = await hash(adminPassword, {
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    await db.insert(platformAdmins).values({
      email: adminEmail,
      fullName: "LibraryOS Super Admin",
      passwordHash,
      role: "SUPER_ADMIN",
      isActive: true,
    });
  }

  // 4. Seed Default Platform WhatsApp Entitlements & Controls
  await db.insert(whatsappPlatformControls).values({ id: 1 }).onConflictDoNothing();
  const waEntitlementDefaults = [
    { planCode: "FREE", monthlyCredits: 0, trialCredits: 0, dailyMessageLimit: 0, monthlyMessageLimit: 0, marketingEnabled: false, maxMarketingMessages: 0, maxConnectedNumbers: 0, maxBranchesUsingWa: 0, overagePolicy: "BLOCK" },
    { planCode: "STARTER", monthlyCredits: 300, trialCredits: 0, dailyMessageLimit: 100, monthlyMessageLimit: 300, marketingEnabled: false, maxMarketingMessages: 0, maxConnectedNumbers: 1, maxBranchesUsingWa: 1, overagePolicy: "BLOCK" },
    { planCode: "PROFESSIONAL", monthlyCredits: 1000, trialCredits: 250, dailyMessageLimit: 250, monthlyMessageLimit: 1000, marketingEnabled: true, maxMarketingMessages: 100, maxConnectedNumbers: 2, maxBranchesUsingWa: 2, overagePolicy: "ALLOW_ADMIN_EXTENSION" },
    { planCode: "BUSINESS", monthlyCredits: 3000, trialCredits: 250, dailyMessageLimit: 600, monthlyMessageLimit: 3000, marketingEnabled: true, maxMarketingMessages: 300, maxConnectedNumbers: 5, maxBranchesUsingWa: 5, overagePolicy: "ALLOW_ADMIN_EXTENSION" },
    { planCode: "ENTERPRISE", monthlyCredits: 10000, trialCredits: 500, dailyMessageLimit: null, monthlyMessageLimit: null, marketingEnabled: true, maxMarketingMessages: null, maxConnectedNumbers: 25, maxBranchesUsingWa: 50, overagePolicy: "ALLOW_ADMIN_EXTENSION" },
  ];
  for (const row of waEntitlementDefaults) {
    await db.insert(whatsappPlanEntitlements).values(row).onConflictDoNothing();
  }

  console.log("[seed] Subscription plans, RBAC roles/permissions, Super Admin, and WhatsApp entitlements seeded.");
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await closeDbPools();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("[seed] Seed failed:", err);
      await closeDbPools();
      process.exit(1);
    });
}
