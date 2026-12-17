import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getAppDb } from "@/db/client";

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { ok: false, status: "degraded", db: "missing_configuration" },
      { status: 503 }
    );
  }

  try {
    await getAppDb().execute(sql`SELECT 1 AS alive`);
    return NextResponse.json({
      ok: true,
      status: "healthy",
      db: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "unhealthy",
        db: "unreachable",
      },
      { status: 503 }
    );
  }
}
