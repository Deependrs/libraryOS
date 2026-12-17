import { NextRequest } from "next/server";
import { AppError, fail, ok } from "@/lib/api-response";
import { timingSafeEqualHex } from "@/lib/crypto";
import { getEnv } from "@/lib/env";
import { runScheduledSweeps } from "@/workers/index";
import crypto from "node:crypto";

export async function GET(req: NextRequest) {
  try {
    const secret = getEnv().CRON_SECRET || process.env.CRON_SECRET;
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!secret || !token) {
      throw new AppError("UNAUTHORIZED", "Invalid cron authorization", 401);
    }
    const expectedHash = crypto.createHash("sha256").update(secret).digest("hex");
    const givenHash = crypto.createHash("sha256").update(token).digest("hex");
    if (!timingSafeEqualHex(expectedHash, givenHash)) {
      throw new AppError("UNAUTHORIZED", "Invalid cron authorization", 401);
    }

    const res = await runScheduledSweeps();
    return ok(res);
  } catch (error) {
    return fail(error);
  }
}
