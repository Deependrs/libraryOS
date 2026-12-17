import { NextRequest } from "next/server";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { releaseSeatTransactional } from "@/server/seats/service";
import { recordAuditLog } from "@/server/audit/logger";

const releaseSchema = z.object({
  branchId: z.string().uuid(),
  seatId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
  try {
    const body = releaseSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "seats:allocate", branchId: body.branchId });

    const result = await withTenant(ctx.organizationId, (tx) =>
      releaseSeatTransactional(tx, {
        organizationId: ctx.organizationId,
        branchId: body.branchId,
        seatId: body.seatId,
      })
    );

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "seat.released",
      entityType: "seat",
      entityId: body.seatId,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
