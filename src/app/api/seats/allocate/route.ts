import { NextRequest } from "next/server";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { allocateSeatTransactional } from "@/server/seats/service";
import { recordAuditLog } from "@/server/audit/logger";

const allocateSchema = z.object({
  branchId: z.string().uuid(),
  seatId: z.string().uuid(),
  studentId: z.string().uuid(),
  membershipId: z.string().uuid().optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = allocateSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "seats:allocate", branchId: body.branchId });

    const assignment = await withTenant(ctx.organizationId, (tx) =>
      allocateSeatTransactional(tx, {
        organizationId: ctx.organizationId,
        branchId: body.branchId,
        seatId: body.seatId,
        studentId: body.studentId,
        membershipId: body.membershipId,
        startsAt: body.startsAt ? new Date(body.startsAt) : undefined,
        endsAt: body.endsAt ? new Date(body.endsAt) : undefined,
        assignedBy: ctx.userId,
      })
    );

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "seat.allocated",
      entityType: "seat_assignment",
      entityId: assignment.id,
      metadata: { seatId: body.seatId, studentId: body.studentId },
    });

    return ok({ assignment }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
