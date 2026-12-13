import { NextRequest } from "next/server";
import { z } from "zod";
import { withTenant } from "@/db/client";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { allocateSeatTransactional, releaseSeatTransactional } from "@/server/seats/service";
import { recordAuditLog } from "@/server/audit/logger";

const transferSchema = z.object({
  branchId: z.string().uuid(),
  fromSeatId: z.string().uuid(),
  toSeatId: z.string().uuid(),
  studentId: z.string().uuid(),
  membershipId: z.string().uuid().optional(),
  endsAt: z.string().datetime().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = transferSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "seats:allocate", branchId: body.branchId });

    const assignment = await withTenant(ctx.organizationId, async (tx) => {
      await releaseSeatTransactional(tx, {
        organizationId: ctx.organizationId,
        seatId: body.fromSeatId,
        assignmentStatus: "TRANSFERRED",
      });

      return allocateSeatTransactional(tx, {
        organizationId: ctx.organizationId,
        branchId: body.branchId,
        seatId: body.toSeatId,
        studentId: body.studentId,
        membershipId: body.membershipId,
        endsAt: body.endsAt ? new Date(body.endsAt) : undefined,
        assignedBy: ctx.userId,
      });
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "seat.transferred",
      entityType: "seat_assignment",
      entityId: assignment.id,
      metadata: { fromSeatId: body.fromSeatId, toSeatId: body.toSeatId, studentId: body.studentId },
    });

    return ok({ assignment });
  } catch (error) {
    return fail(error);
  }
}
