import { NextResponse } from "next/server";
import postgres from "postgres";

export async function GET() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    return NextResponse.json(
      { ok: false, status: "degraded", db: "missing_DATABASE_URL" },
      { status: 503 }
    );
  }

  let sql: ReturnType<typeof postgres> | null = null;
  try {
    sql = postgres(dbUrl, { max: 1, connect_timeout: 3 });
    const rows = await sql`SELECT 1 AS alive, current_user AS db_user`;
    return NextResponse.json({
      ok: true,
      status: "healthy",
      db: "connected",
      dbUser: rows[0]?.db_user,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        status: "unhealthy",
        db: "unreachable",
        error: error instanceof Error ? error.message : "Unknown DB error",
      },
      { status: 503 }
    );
  } finally {
    if (sql) {
      await sql.end({ timeout: 2 }).catch(() => undefined);
    }
  }
}
