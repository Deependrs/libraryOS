import { and, desc, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import {
  students,
  organizations,
  branches,
  memberships,
  payments,
  paymentOrders,
  cashPaymentRequests,
  librarySettings,
  receipts,
  seatAssignments,
  seats,
  studentExtensionRequests,
  studentOfferInbox,
  libraryOffers,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireStudentContext } from "@/server/auth/session";

export async function GET() {
  try {
    const ctx = await requireStudentContext();

    const data = await withTenant(ctx.organizationId, async (tx) => {
      const [student] = await tx
        .select({
          id: students.id,
          studentCode: students.studentCode,
          fullName: students.fullName,
          mobileE164: students.mobileE164,
          email: students.email,
          status: students.status,
          joiningDate: students.joiningDate,
          notes: students.notes,
          aadhaarLast4: students.aadhaarLast4,
          hasPhoto: students.photoObjectKey,
          hasAadhaarDoc: students.aadhaarDocKey,
          termsAcceptedAt: students.termsAcceptedAt,
          termsSnapshot: students.termsSnapshot,
        })
        .from(students)
        .where(and(eq(students.id, ctx.studentId), eq(students.organizationId, ctx.organizationId)))
        .limit(1);

      if (!student) throw new AppError("NOT_FOUND", "Student account not found", 404);

      const [org] = await tx
        .select({ name: organizations.name, slug: organizations.slug, termsAndConditions: organizations.termsAndConditions })
        .from(organizations)
        .where(eq(organizations.id, ctx.organizationId))
        .limit(1);

      const [branch] = await tx
        .select({ name: branches.name, addressLine: branches.addressLine, city: branches.city })
        .from(branches)
        .where(eq(branches.id, ctx.branchId))
        .limit(1);

      const [activeSeat] = await tx
        .select({
          seatNumber: seats.seatNumber,
          floorZone: seats.floorZone,
          assignmentType: seatAssignments.assignmentType,
          endsAt: seatAssignments.endsAt,
        })
        .from(seatAssignments)
        .innerJoin(seats, eq(seatAssignments.seatId, seats.id))
        .where(
          and(
            eq(seatAssignments.organizationId, ctx.organizationId),
            eq(seatAssignments.studentId, ctx.studentId),
            eq(seatAssignments.status, "ACTIVE")
          )
        )
        .limit(1);

      const myMemberships = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.organizationId, ctx.organizationId), eq(memberships.studentId, ctx.studentId)))
        .orderBy(desc(memberships.createdAt));

      const todayStr = new Date().toISOString().slice(0, 10);
      const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();

      const enrichedMemberships = myMemberships.map((m) => {
        const endMs = new Date(`${m.endDate}T00:00:00Z`).getTime();
        const daysRemaining = Math.round((endMs - todayMs) / (24 * 60 * 60 * 1000));
        return {
          ...m,
          daysRemaining,
          isExpiringToday: m.status === "ACTIVE" && daysRemaining === 0,
          isExpiringSoon: m.status === "ACTIVE" && daysRemaining >= 0 && daysRemaining <= 7,
          isExpired: m.status === "ACTIVE" && daysRemaining < 0,
        };
      });

      const myPayments = await tx
        .select({
          id: payments.id,
          amountPaise: payments.amountPaise,
          paymentMethod: payments.paymentMethod,
          verificationSource: payments.verificationSource,
          status: payments.status,
          paidAt: payments.paidAt,
          receiptNumber: receipts.receiptNumber,
        })
        .from(payments)
        .leftJoin(receipts, eq(receipts.paymentId, payments.id))
        .where(and(eq(payments.organizationId, ctx.organizationId), eq(payments.studentId, ctx.studentId)))
        .orderBy(desc(payments.paidAt));

      const myCashRequests = await tx
        .select()
        .from(cashPaymentRequests)
        .where(
          and(
            eq(cashPaymentRequests.organizationId, ctx.organizationId),
            eq(cashPaymentRequests.studentId, ctx.studentId)
          )
        )
        .orderBy(desc(cashPaymentRequests.createdAt));

      const myPaymentOrders = await tx
        .select()
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.organizationId, ctx.organizationId),
            eq(paymentOrders.studentId, ctx.studentId)
          )
        )
        .orderBy(desc(paymentOrders.createdAt))
        .limit(20);

      const [branchSettingsRow] = await tx
        .select({
          cashCollectionMethods: librarySettings.cashCollectionMethods,
        })
        .from(librarySettings)
        .where(
          and(
            eq(librarySettings.organizationId, ctx.organizationId),
            eq(librarySettings.branchId, ctx.branchId)
          )
        )
        .limit(1);

      const myExtensionRequests = await tx
        .select()
        .from(studentExtensionRequests)
        .where(
          and(
            eq(studentExtensionRequests.organizationId, ctx.organizationId),
            eq(studentExtensionRequests.studentId, ctx.studentId)
          )
        )
        .orderBy(desc(studentExtensionRequests.createdAt));

      const myOffers = await tx
        .select({
          inboxId: studentOfferInbox.id,
          offerId: libraryOffers.id,
          title: libraryOffers.title,
          description: libraryOffers.description,
          promoCode: libraryOffers.promoCode,
          discountType: libraryOffers.discountType,
          discountValue: libraryOffers.discountValue,
          validUntil: libraryOffers.validUntil,
          receivedAt: studentOfferInbox.createdAt,
        })
        .from(studentOfferInbox)
        .innerJoin(libraryOffers, eq(studentOfferInbox.offerId, libraryOffers.id))
        .where(
          and(
            eq(studentOfferInbox.organizationId, ctx.organizationId),
            eq(studentOfferInbox.studentId, ctx.studentId),
            eq(libraryOffers.isActive, true)
          )
        )
        .orderBy(desc(studentOfferInbox.createdAt));

      const primaryMem = enrichedMemberships[0] ?? null;
      const outstandingPaise = enrichedMemberships.reduce(
        (sum, m) => sum + Math.max(0, Number(m.netPayablePaise) - Number(m.amountPaidPaise)),
        0
      );

      return {
        student: {
          ...student,
          hasPhoto: Boolean(student.hasPhoto),
          hasAadhaarDoc: Boolean(student.hasAadhaarDoc),
        },
        library: org,
        branch,
        activeSeat: activeSeat ?? null,
        memberships: enrichedMemberships,
        payments: myPayments.map((p) => ({ ...p, amountPaise: Number(p.amountPaise) })),
        cashRequests: myCashRequests.map((c) => ({ ...c, amountPaise: Number(c.amountPaise) })),
        paymentOrders: myPaymentOrders.map((o) => ({ ...o, amountPaise: Number(o.amountPaise) })),
        branchCashMethods: branchSettingsRow?.cashCollectionMethods ?? {
          branchManager: true,
          dropBox: false,
          cashAcceptor: false,
        },
        outstandingPaise,
        nextPaymentDueDate: primaryMem?.endDate ?? null,
        lastPayment: myPayments[0] ? { ...myPayments[0], amountPaise: Number(myPayments[0].amountPaise) } : null,
        extensionRequests: myExtensionRequests,
        offers: myOffers,
      };
    });

    return ok(data);
  } catch (error) {
    return fail(error);
  }
}
