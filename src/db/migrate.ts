import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

function stripRoleGrantsIfMissing(sqlText: string): string {
  return sqlText
    .replace(
      /DO \$\$\s*BEGIN\s*IF NOT EXISTS\s*\(\s*SELECT FROM pg_catalog\.pg_roles WHERE rolname = 'libraryos_app'[\s\S]*?END\s*\$\$;/gi,
      ""
    )
    .replace(/(?:GRANT|ALTER DEFAULT PRIVILEGES)[\s\S]*?\bTO\s+libraryos_app\s*;/gi, "")
    .replace(/REVOKE[\s\S]*?\bFROM\s+libraryos_app\s*;/gi, "");
}

async function runMigrations() {
  const adminUrl =
    process.env.DATABASE_ADMIN_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DATABASE_URL;
  if (!adminUrl) {
    throw new Error(
      "DATABASE_ADMIN_URL, DATABASE_URL_UNPOOLED, or DATABASE_URL must be set to run migrations"
    );
  }

  const isLocal = adminUrl.includes("localhost") || adminUrl.includes("127.0.0.1");
  const sql = postgres(adminUrl, { max: 1, ssl: isLocal ? false : "require" });
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    // On managed cloud Postgres (e.g. Neon) the owner role may lack CREATEROLE.
    await sql`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'libraryos_app') THEN
          CREATE ROLE libraryos_app LOGIN PASSWORD 'libraryos_app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
        END IF;
      EXCEPTION
        WHEN insufficient_privilege OR duplicate_object THEN NULL;
      END
      $$;
    `.catch(() => undefined);

    const roleCheck = await sql<{ exists: boolean }[]>`
      SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname = 'libraryos_app') AS exists
    `;
    const hasAppRole = Boolean(roleCheck[0]?.exists);
    if (!hasAppRole) {
      const msg =
        "[migrate] SECURITY WARNING: Role 'libraryos_app' (NOBYPASSRLS) does not exist. Managed DB owner roles with BYPASSRLS override FORCE ROW LEVEL SECURITY.";
      if (process.env.REQUIRE_STRICT_RLS === "true") {
        throw new Error(msg);
      }
      console.warn(msg);
    }

    const migrationsDir = path.resolve(process.cwd(), "src/db/migrations");
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const existing = await sql`
        SELECT filename FROM schema_migrations WHERE filename = ${file}
      `;
      if (existing.length > 0) {
        console.log(`[migrate] Skipping already applied: ${file}`);
        continue;
      }

      const rawContent = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      const content = hasAppRole ? rawContent : stripRoleGrantsIfMissing(rawContent);
      console.log(`[migrate] Applying ${file}...`);
      await sql.begin(async (tx) => {
        await tx.unsafe(content);
        await tx.unsafe(`INSERT INTO schema_migrations (filename) VALUES ($1)`, [file]);
      });
      console.log(`[migrate] Applied ${file}`);
    }
  } finally {
    await sql.end({ timeout: 2 });
  }
}

runMigrations()
  .then(() => {
    console.log("[migrate] All migrations completed successfully.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("[migrate] Migration failed:", err);
    process.exit(1);
  });
