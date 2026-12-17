import { sql } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { AppError } from "@/lib/api-response";

export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Atomic PostgreSQL sliding/fixed-window rate limiter safe across serverless instances.
 */
export async function enforceRateLimit(params: {
  key: string;
  maxHits: number;
  windowSeconds: number;
  message?: string;
}): Promise<void> {
  const db = getAdminDb();
  const rows = await db.execute<{ hits: number }>(
    sql`INSERT INTO rate_limit_buckets (bucket_key, hits, reset_at)
        VALUES (${params.key}, 1, NOW() + (${params.windowSeconds} * INTERVAL '1 second'))
        ON CONFLICT (bucket_key) DO UPDATE SET
          hits = CASE
            WHEN rate_limit_buckets.reset_at <= NOW() THEN 1
            ELSE rate_limit_buckets.hits + 1
          END,
          reset_at = CASE
            WHEN rate_limit_buckets.reset_at <= NOW()
              THEN NOW() + (${params.windowSeconds} * INTERVAL '1 second')
            ELSE rate_limit_buckets.reset_at
          END
        RETURNING hits`
  );
  const hits = Number(rows[0]?.hits ?? 1);
  if (hits > params.maxHits) {
    throw new AppError(
      "RATE_LIMITED",
      params.message || "Too many requests. Please wait and try again.",
      429
    );
  }
}
