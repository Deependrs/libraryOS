import "dotenv/config";
import postgres from "postgres";
import { closeDbPools } from "./client";
import { runSeed } from "./seed";

const PRESERVED_SYSTEM_TABLES = new Set([
  "schema_migrations",
  "subscription_plans",
  "plan_features",
  "permissions",
  "roles",
  "role_permissions",
  "platform_admins",
  "whatsapp_plan_entitlements",
  "whatsapp_rate_cards",
  "whatsapp_platform_controls",
]);

async function resetDataForFreshStart() {
  const url = process.env.DATABASE_ADMIN_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_ADMIN_URL or DATABASE_URL must be configured to reset database.");
  }

  const sql = postgres(url, { max: 1 });
  try {
    const tables = await sql<{ tablename: string }[]>`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `;

    const targets = tables
      .map((t) => t.tablename)
      .filter((name) => !PRESERVED_SYSTEM_TABLES.has(name));

    if (targets.length > 0) {
      const quoted = targets.map((t) => `"${t}"`).join(", ");
      await sql.begin(async (tx) => {
        await tx.unsafe(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
      });
    }

    console.log(`[db:reset] Cleared ${targets.length} tenant/operational tables cleanly.`);
  } finally {
    await sql.end();
  }

  await runSeed();
  await closeDbPools();
  console.log("[db:reset] Clean starting state ready (plans, RBAC roles, and super admin preserved).");
}

resetDataForFreshStart()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[db:reset] Failed:", err);
    process.exit(1);
  });
