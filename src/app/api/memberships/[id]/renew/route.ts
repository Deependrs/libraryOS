import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { memberships, membershipPlans, seatAssignments } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { triggerLibraryEventNotification } from "@/server/whatsapp/service";

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const renewSchema = z.object({
  membershipPlanId: z.string().uuid().optional(),
  durationDays: z.number().int().min(1).max(3650).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  baseFeePaise: z.number().int().min(0).optional(),
  discountPaise: z.number().int().min(0).default(0),
  lateFeePaise: z.number().int().min(0).default(0),
  extendSeatAssignment: z.boolean().default(true),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = renewSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "memberships:write" });

    const renewed = await withTenant(ctx.organizationId, async (tx) => {
      const [prev] = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.id, id), eq(memberships.organizationId, ctx.organizationId)))
        .limit(1);

      if (!prev) throw new AppError("NOT_FOUND", "Membership not found", 404);
      if (!ctx.isOrgOwner && !ctx.allowedBranchIds.includes(prev.branchId)) {
        throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
      }

      const todayISO = new Date().toISOString().slice(0, 10);
      const startDate = prev.endDate >= todayISO ? addDaysISO(prev.endDate, 1) : todayISO;

      const planId = body.membershipPlanId ?? prev.membershipPlanId;
      let planNameSnapshot = prev.planNameSnapshot;
      let baseFeePaise = body.baseFeePaise ?? prev.baseFeePaise;
      let durationDays = body.durationDays ?? 30;
      let graceDays = 3;

      if (planId) {
        const [plan] = await tx
          .select()
          .from(membershipPlans)
          .where(and(eq(membershipPlans.id, planId), eq(membershipPlans.organizationId, ctx.organizationId)))
          .limit(1);
        if (plan) {
          planNameSnapshot = plan.name;
          baseFeePaise = body.baseFeePaise ?? plan.feePaise;
          durationDays = body.durationDays ?? plan.durationDays ?? 30;
          graceDays = plan.gracePeriodDays;
        }
      }

      const endDate = body.endDate ?? addDaysISO(startDate, durationDays - 1);
      const netPayablePaise = Math.max(0, baseFeePaise - body.discountPaise + body.lateFeePaise);
      const graceUntil = addDaysISO(endDate, graceDays);

      const [nextMembership] = await tx
        .insert(memberships)
        .values({
          organizationId: ctx.organizationId,
          branchId: prev.branchId,
          studentId: prev.studentId,
          membershipPlanId: planId,
          planNameSnapshot,
          startDate,
          endDate,
          baseFeePaise,
          discountPaise: body.discountPaise,
          lateFeePaise: body.lateFeePaise,
          netPayablePaise,
          amountPaidPaise: 0,
          paymentStatus: netPayablePaise === 0 ? "PAID" : "UNPAID",
          status: "ACTIVE",
          graceUntil,
          renewedFromId: prev.id,
          createdBy: ctx.userId,
        })
        .returning();

      if (body.extendSeatAssignment) {
        await tx
          .update(seatAssignments)
          .set({
            membershipId: nextMembership.id,
            endsAt: new Date(`${endDate}T23:59:59+05:30`),
          })
          .where(
            and(
              eq(seatAssignments.organizationId, ctx.organizationId),
              eq(seatAssignments.studentId, prev.studentId),
              eq(seatAssignments.status, "ACTIVE"),
              eq(seatAssignments.assignmentType, "RESERVED")
            )
          );
      }

      return nextMembership;
    });

    await triggerLibraryEventNotification({
      organizationId: ctx.organizationId,
      branchId: renewed.branchId,
      studentId: renewed.studentId,
      templateKey: "MEMBERSHIP_RENEWED",
      idempotencyKey: `mem_renewed:${renewed.id}`,
      variables: [renewed.planNameSnapshot, renewed.endDate],
    });

    return ok({ membership: renewed }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
