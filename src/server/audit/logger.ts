import { getAdminDb } from "@/db/client";
import { auditLogs } from "@/db/schema";

export async function recordAuditLog(params: {
  organizationId?: string | null;
  actorType: "TENANT_USER" | "PLATFORM_ADMIN" | "SYSTEM_JOB" | "WEBHOOK" | "STUDENT";
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}) {
  await getAdminDb().insert(auditLogs).values({
    organizationId: params.organizationId ?? null,
    actorType: params.actorType,
    actorId: params.actorId ?? null,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    ipAddress: params.ipAddress ?? null,
    metadata: params.metadata ?? {},
  });
}
