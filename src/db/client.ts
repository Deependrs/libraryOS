import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

export type DbClient = PostgresJsDatabase<typeof schema>;

let appSqlInstance: ReturnType<typeof postgres> | null = null;
let adminSqlInstance: ReturnType<typeof postgres> | null = null;

function getAppSql() {
  if (!appSqlInstance) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not configured");
    const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
    appSqlInstance = postgres(url, {
      max: process.env.VERCEL ? 3 : 20,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: isLocal ? false : "require",
    });
  }
  return appSqlInstance;
}

function getAdminSql() {
  if (!adminSqlInstance) {
    const url =
      process.env.DATABASE_ADMIN_URL ||
      process.env.DATABASE_URL_UNPOOLED ||
      process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_ADMIN_URL / DATABASE_URL is not configured");
    const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
    adminSqlInstance = postgres(url, {
      max: process.env.VERCEL ? 2 : 5,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: isLocal ? false : "require",
    });
  }
  return adminSqlInstance;
}

export function getAppDb(): DbClient {
  return drizzle(getAppSql(), { schema });
}

export function getAdminDb(): DbClient {
  return drizzle(getAdminSql(), { schema });
}

export async function getDbRlsStatus(): Promise<{ rlsEnforced: boolean }> {
  const rows = await getAppSql()<{ rolsuper: boolean; rolbypassrls: boolean }[]>`
    SELECT r.rolsuper, r.rolbypassrls
    FROM pg_roles r
    WHERE r.rolname = current_user
    LIMIT 1
  `;
  const role = rows[0];
  return { rlsEnforced: Boolean(role && !role.rolsuper && !role.rolbypassrls) };
}

/**
 * Executes a callback inside a PostgreSQL transaction with session-local RLS tenant context.
 * Uses `set_config(..., true)` (SET LOCAL) so pooled connections never leak tenant identity.
 */
export async function withTenant<T>(
  organizationId: string,
  fn: (tx: DbClient) => Promise<T>
): Promise<T> {
  if (
    !organizationId ||
    !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
      organizationId
    )
  ) {
    throw new Error("Invalid organizationId for tenant transaction");
  }
  const db = getAppDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_org_id', ${organizationId}, true), set_config('app.is_platform_admin', 'false', true)`
    );
    return fn(tx as unknown as DbClient);
  });
}

/**
 * Executes a callback inside a PostgreSQL transaction with Platform Admin RLS scope.
 */
export async function withPlatformAdmin<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
  const db = getAppDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_org_id', '', true), set_config('app.is_platform_admin', 'true', true)`
    );
    return fn(tx as unknown as DbClient);
  });
}

export async function closeDbPools() {
  if (appSqlInstance) {
    await appSqlInstance.end({ timeout: 2 }).catch(() => undefined);
    appSqlInstance = null;
  }
  if (adminSqlInstance) {
    await adminSqlInstance.end({ timeout: 2 }).catch(() => undefined);
    adminSqlInstance = null;
  }
}
