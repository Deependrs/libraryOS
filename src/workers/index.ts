import "dotenv/config";
import { sql } from "drizzle-orm";
import { getAdminDb, closeDbPools, withTenant } from "@/db/client";
import { backgroundJobs, whatsappMessages } from "@/db/schema";
import { processExpiredTrials } from "@/server/subscriptions/service";
import {
  dispatchQueuedWhatsappJob,
  scheduleMembershipRenewalReminders,
} from "@/server/whatsapp/service";

const POLL_INTERVAL_MS = 5000;

async function processNextJobBatch() {
  const db = getAdminDb();

  // Atomically claim due pending jobs using PostgreSQL SKIP LOCKED
  const claimed = await db.execute<{
    id: string;
    queue_name: string;
    payload: Record<string, unknown>;
    attempts: number;
    max_attempts: number;
  }>(
    sql`WITH next_jobs AS (
          SELECT id FROM background_jobs
          WHERE status IN ('PENDING', 'FAILED')
            AND run_after <= NOW()
            AND attempts < max_attempts
          ORDER BY run_after ASC
          LIMIT 10
          FOR UPDATE SKIP LOCKED
        )
        UPDATE background_jobs
        SET status = 'RUNNING', attempts = attempts + 1
        FROM next_jobs
        WHERE background_jobs.id = next_jobs.id
        RETURNING background_jobs.id, background_jobs.queue_name, background_jobs.payload, background_jobs.attempts, background_jobs.max_attempts`
  );

  for (const job of claimed) {
    try {
      if (job.queue_name === "trial_expiry_sweep") {
        await processExpiredTrials();
      } else if (job.queue_name === "whatsapp_renewal_sweep") {
        await scheduleMembershipRenewalReminders();
      } else if (job.queue_name === "whatsapp_send_dispatch") {
        const msgId = String(job.payload?.whatsappMessageId || "");
        const vars = Array.isArray(job.payload?.variables)
          ? (job.payload.variables as string[])
          : [];
        if (msgId) {
          await dispatchQueuedWhatsappJob(msgId, vars);
        }
      }

      await db
        .update(backgroundJobs)
        .set({ status: "COMPLETED", completedAt: new Date() })
        .where(sql`id = ${job.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown worker error";
      const isDead = job.attempts >= job.max_attempts;
      const backoffSec = Math.min(3600, 15 * 2 ** job.attempts);
      await db.execute(
        sql`UPDATE background_jobs
            SET status = ${isDead ? "DEAD_LETTER" : "FAILED"},
                last_error = ${msg},
                run_after = NOW() + (${backoffSec} * INTERVAL '1 second')
            WHERE id = ${job.id}`
      );
      if (isDead && job.queue_name === "whatsapp_send_dispatch") {
        const msgId = String(job.payload?.whatsappMessageId || "");
        if (msgId) {
          const rows = await db
            .select({ organizationId: whatsappMessages.organizationId })
            .from(whatsappMessages)
            .where(sql`id = ${msgId}`)
            .limit(1);
          if (rows[0]) {
            await withTenant(rows[0].organizationId, (tx) =>
              tx
                .update(whatsappMessages)
                .set({ deliveryStatus: "FAILED", errorMessage: msg })
                .where(sql`id = ${msgId} AND delivery_status = 'QUEUED'`)
            );
          }
        }
      }
    }
  }
}

export async function runScheduledSweeps() {
  const trials = await processExpiredTrials();
  const reminders = await scheduleMembershipRenewalReminders();
  const db = getAdminDb();
  await db.execute(
    sql`UPDATE seat_holds SET status = 'EXPIRED' WHERE status = 'ACTIVE' AND expires_at <= NOW()`
  );
  if (trials.transitionedCount > 0 || reminders.scheduled > 0) {
    console.log(
      `[worker] Sweep complete: expiredTrials=${trials.transitionedCount}, whatsappScheduled=${reminders.scheduled}`
    );
  }
  return { expiredTrials: trials.transitionedCount, whatsappScheduled: reminders.scheduled };
}

async function main() {
  console.log("[worker] LibraryOS India durable worker started.");
  let lastHourlyTick = 0;

  while (true) {
    try {
      await processNextJobBatch();
      const now = Date.now();
      if (now - lastHourlyTick >= 60 * 60 * 1000) {
        await runScheduledSweeps();
        lastHourlyTick = now;
      }
    } catch (err) {
      console.error("[worker] Loop error:", err);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

if (require.main === module) {
  process.on("SIGINT", async () => {
    await closeDbPools();
    process.exit(0);
  });
  main();
}
