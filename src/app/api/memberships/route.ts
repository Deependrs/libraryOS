import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq, inArray, lte } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { memberships, membershipPlans, students, enquiries } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { allocateSeatTransactional } from "@/server/seats/service";
import { triggerLibraryEventNotification } from "@/server/whatsapp/service";

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "memberships:read" });
    const sp = req.nextUrl.searchParams;
    const branchId = sp.get("branchId");
    const status = sp.get("status");
    const expiringBefore = sp.get("expiringBefore");

    if (branchId && !ctx.isOrgOwner && !ctx.allowedBranchIds.includes(branchId)) {
      throw new AppError("FORBIDDEN_BRANCH", "Unauthorized branch", 403);
    }

    const rows = await withTenant(ctx.organizationId, (tx) => {
      if (!ctx.isOrgOwner && ctx.allowedBranchIds.length === 0) {
        return Promise.resolve([]);
      }
      return tx
        .select({
          membership: memberships,
          studentName: students.fullName,
          studentCode: students.studentCode,
          studentMobile: students.mobileE164,
        })
        .from(memberships)
        .innerJoin(students, eq(memberships.studentId, students.id))
        .where(
          and(
            eq(memberships.organizationId, ctx.organizationId),
            branchId ? eq(memberships.branchId, branchId) : undefined,
            !ctx.isOrgOwner ? inArray(memberships.branchId, ctx.allowedBranchIds) : undefined,
            status ? eq(memberships.status, status) : undefined,
            expiringBefore ? lte(memberships.endDate, expiringBefore) : undefined
          )
        )
        .orderBy(desc(memberships.createdAt))
        .limit(100);
    });

    return ok({ memberships: rows });
  } catch (error) {
    return fail(error);
  }
}

const createMembershipSchema = z.object({
  branchId: z.string().uuid(),
  studentId: z.string().uuid(),
  membershipPlanId: z.string().uuid().optional(),
  planName: z.string().min(2).max(100).optional(),
  selectedShift: z.enum(["FULL_TIME", "HALF_TIME", "MORNING", "EVENING", "NIGHT"]).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  baseFeePaise: z.number().int().min(0).optional(),
  discountPaise: z.number().int().min(0).default(0),
  lateFeePaise: z.number().int().min(0).default(0),
  gracePeriodDays: z.number().int().min(0).max(90).optional(),
  seatId: z.string().uuid().optional(),
  enquiryId: z.string().uuid().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = createMembershipSchema.parse(await req.json());
    const ctx = await requireTenantContext({
      permission: "memberships:write",
      branchId: body.branchId,
    });

    const created = await withTenant(ctx.organizationId, async (tx) => {
      const [studentRow] = await tx
        .select({ id: students.id })
        .from(students)
        .where(
          and(
            eq(students.id, body.studentId),
            eq(students.organizationId, ctx.organizationId),
            eq(students.branchId, body.branchId)
          )
        )
        .limit(1);
      if (!studentRow) {
        throw new AppError("NOT_FOUND", "Student not found in selected branch", 404);
      }

      let planNameSnapshot = body.planName ?? "Custom Membership";
      let baseFeePaise = body.baseFeePaise ?? 0;
      let graceDays = body.gracePeriodDays ?? 3;
      let endDate = body.endDate;

      if (body.membershipPlanId) {
        const [plan] = await tx
          .select()
          .from(membershipPlans)
          .where(
            and(
              eq(membershipPlans.id, body.membershipPlanId),
              eq(membershipPlans.organizationId, ctx.organizationId),
              eq(membershipPlans.branchId, body.branchId)
            )
          )
          .limit(1);
        if (!plan) throw new AppError("NOT_FOUND", "Membership plan not found in selected branch", 404);
        planNameSnapshot = plan.name;
        baseFeePaise = body.baseFeePaise ?? plan.feePaise;
        graceDays = body.gracePeriodDays ?? plan.gracePeriodDays;
        if (!endDate && plan.durationDays) {
          endDate = addDaysISO(body.startDate, plan.durationDays - 1);
        }
      }

      if (!endDate) {
        throw new AppError("VALIDATION_ERROR", "endDate is required when plan has no fixed duration", 400);
      }
      if (endDate < body.startDate) {
        throw new AppError("VALIDATION_ERROR", "endDate must be on or after startDate", 400);
      }

      const netPayablePaise = Math.max(0, baseFeePaise - body.discountPaise + body.lateFeePaise);
      const graceUntil = addDaysISO(endDate, graceDays);

      const [membership] = await tx
        .insert(memberships)
        .values({
          organizationId: ctx.organizationId,
          branchId: body.branchId,
          studentId: body.studentId,
          membershipPlanId: body.membershipPlanId ?? null,
          planNameSnapshot,
          selectedShift: body.selectedShift ?? "FULL_TIME",
          startDate: body.startDate,
          endDate,
          baseFeePaise,
          discountPaise: body.discountPaise,
          lateFeePaise: body.lateFeePaise,
          netPayablePaise,
          amountPaidPaise: 0,
          paymentStatus: netPayablePaise === 0 ? "PAID" : "UNPAID",
          status: "ACTIVE",
          graceUntil,
          createdBy: ctx.userId,
        })
        .returning();

      if (body.seatId) {
        await allocateSeatTransactional(tx, {
          organizationId: ctx.organizationId,
          branchId: body.branchId,
          seatId: body.seatId,
          studentId: body.studentId,
          membershipId: membership.id,
          startsAt: new Date(`${body.startDate}T00:00:00+05:30`),
          endsAt: new Date(`${endDate}T23:59:59+05:30`),
          assignedBy: ctx.userId,
        });
      }

      if (body.enquiryId) {
        await tx
          .update(enquiries)
          .set({
            status: "JOINED",
            joinedStudentId: body.studentId,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(enquiries.id, body.enquiryId),
              eq(enquiries.organizationId, ctx.organizationId),
              eq(enquiries.branchId, body.branchId)
            )
          );
      }

      return membership;
    });

    await triggerLibraryEventNotification({
      organizationId: ctx.organizationId,
      branchId: body.branchId,
      studentId: body.studentId,
      templateKey: "MEMBERSHIP_ACTIVE",
      idempotencyKey: `mem_active:${created.id}`,
      variables: [created.planNameSnapshot, created.endDate],
    });

    return ok({ membership: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
