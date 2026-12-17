import { NextRequest } from "next/server";
import { and, eq, gt, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import crypto from "node:crypto";
import { getAdminDb, withTenant } from "@/db/client";
import {
  organizations,
  branches,
  enquiries,
  students,
  notificationPreferences,
  membershipPlans,
  memberships,
  seats,
  seatCategories,
  seatHolds,
  libraryOffers,
  cashPaymentRequests,
  librarySettings,
  whatsappConsents,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { hashPassword } from "@/lib/crypto";
import { normalizePhoneE164 } from "@/lib/phone";
import { assertAndIncrementQuota } from "@/server/entitlements/engine";
import { consumeOtpProof, validateOtpProof } from "@/server/auth/otp";
import { deleteStorageObject } from "@/server/storage/blob-driver";
import { saveStudentDocument } from "@/server/storage/student-docs";
import {
  createStudentSession,
  setSessionCookie,
  STUDENT_SESSION_COOKIE_NAME,
} from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";
import { triggerLibraryEventNotification } from "@/server/whatsapp/service";
import { formatShiftLabel, normalizeShiftPricing, type ShiftCode } from "@/lib/shifts";
import { addDaysISO, todayIST } from "@/lib/timing";

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const form = await req.formData();

    const branchId = String(form.get("branchId") || "").trim();
    const fullName = String(form.get("fullName") || "").trim();
    const rawGender = String(form.get("gender") || "").trim().toUpperCase();
    const gender = rawGender === "BOY" || rawGender === "GIRL" ? rawGender : null;
    const mobileRaw = String(form.get("mobile") || "").trim();
    const emailRaw = String(form.get("email") || "").trim().toLowerCase();
    const otpProof = String(form.get("otpProof") || "").trim();
    const password = String(form.get("password") || "");
    const rawAadhaarLast4 = String(form.get("aadhaarLast4") || "").trim();
    const aadhaarLast4 = /^\d{4}$/.test(rawAadhaarLast4) ? rawAadhaarLast4 : null;
    const acceptedTerms = String(form.get("acceptedTerms") || "") === "true";
    const whatsappOptIn = String(form.get("whatsappOptIn") || "true") === "true";
    const membershipPlanId = String(form.get("membershipPlanId") || "").trim() || null;
    const rawShift = String(form.get("selectedShift") || "FULL_TIME").trim().toUpperCase();
    const selectedShift: ShiftCode = (
      ["FULL_TIME", "HALF_TIME", "MORNING", "EVENING", "NIGHT"].includes(rawShift)
        ? rawShift
        : "FULL_TIME"
    ) as ShiftCode;
    const seatPreference: "RESERVED" | "NON_RESERVED" =
      selectedShift === "FULL_TIME"
        ? "RESERVED"
        : selectedShift === "HALF_TIME"
          ? "NON_RESERVED"
          : String(form.get("seatPreference") || "NON_RESERVED") === "RESERVED"
            ? "RESERVED"
            : "NON_RESERVED";
    const rawSeatId = String(form.get("seatId") || "").trim() || null;
    const effectiveSeatId = seatPreference === "RESERVED" ? rawSeatId : null;
    const promoCode = String(form.get("promoCode") || "").trim().toUpperCase() || null;
    const enquiryId = String(form.get("enquiryId") || "").trim() || null;
    const paymentChoice = String(form.get("paymentChoice") || "CASH_BRANCH_MANAGER");
    if (paymentChoice === "CASH_DROP_BOX") {
      throw new AppError("VALIDATION_ERROR", "Cash Drop Box option is no longer available.", 400);
    }

    const photoFile = form.get("photoFile");
    const aadhaarFile = form.get("aadhaarFile");

    if (!branchId || !UUID_REGEX.test(branchId)) {
      throw new AppError("VALIDATION_ERROR", "Valid branch selection is required", 422);
    }
    if (membershipPlanId && !UUID_REGEX.test(membershipPlanId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid membership plan identifier", 422);
    }
    if (effectiveSeatId && !UUID_REGEX.test(effectiveSeatId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid seat identifier", 422);
    }
    if (enquiryId && !UUID_REGEX.test(enquiryId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid enquiry identifier", 422);
    }
    if (fullName.length < 2) throw new AppError("VALIDATION_ERROR", "Full name is required", 422);
    if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      throw new AppError("VALIDATION_ERROR", "Valid email address is required", 422);
    }
    if (!otpProof || !validateOtpProof("MEMBER_REGISTRATION", emailRaw, otpProof)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Email OTP verification is required before completing registration",
        400
      );
    }
    if (password.length < 8) {
      throw new AppError("VALIDATION_ERROR", "Password must be at least 8 characters", 422);
    }
    if (!acceptedTerms) {
      throw new AppError(
        "VALIDATION_ERROR",
        "You must accept the library Terms & Conditions to register",
        422
      );
    }
    if (!(photoFile instanceof File) || photoFile.size === 0) {
      throw new AppError("VALIDATION_ERROR", "Student photograph is required", 422);
    }

    const mobileE164 = normalizePhoneE164(mobileRaw);
    const db = getAdminDb();

    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    if (!org || !org.isPublicListed || !["ACTIVE", "TRIALING"].includes(org.status)) {
      throw new AppError("NOT_FOUND", "Library not found or registration unavailable", 404);
    }

    const [branch] = await db
      .select()
      .from(branches)
      .where(and(eq(branches.id, branchId), eq(branches.organizationId, org.id), eq(branches.status, "ACTIVE")))
      .limit(1);

    if (!branch) throw new AppError("NOT_FOUND", "Selected branch not found", 404);

    if (effectiveSeatId) {
      const [chosenSeat] = await db
        .select({ id: seats.id, status: seats.status })
        .from(seats)
        .where(
          and(
            eq(seats.id, effectiveSeatId),
            eq(seats.branchId, branch.id),
            eq(seats.organizationId, org.id),
            eq(seats.isArchived, false)
          )
        )
        .limit(1);

      if (!chosenSeat) {
        throw new AppError("NOT_FOUND", "Selected seat not found in this branch", 404);
      }
      if (chosenSeat.status !== "AVAILABLE") {
        throw new AppError("SEAT_CONFLICT", "Selected seat is no longer available", 409);
      }
    }

    const passwordHash = await hashPassword(password);
    const studentId = crypto.randomUUID();

    // Save private documents under tenant-prefixed path; clean up automatically if DB transaction fails
    const photoObjectKey = await saveStudentDocument({
      organizationId: org.id,
      studentId,
      kind: "photo",
      file: photoFile,
    });
    const aadhaarDocKey =
      aadhaarFile instanceof File && aadhaarFile.size > 0
        ? await saveStudentDocument({
            organizationId: org.id,
            studentId,
            kind: "aadhaar",
            file: aadhaarFile,
          })
        : null;

    let created;
    try {
      created = await withTenant(org.id, async (tx) => {
        const otpOk = await consumeOtpProof("MEMBER_REGISTRATION", emailRaw, otpProof, tx);
        if (!otpOk) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Email OTP verification is invalid, expired, or already used",
            400
          );
        }

        const dupEmail = await tx
          .select({ id: students.id })
          .from(students)
          .where(
            and(
              eq(students.organizationId, org.id),
              sql`lower(${students.email}) = ${emailRaw}`,
              isNull(students.deletedAt)
            )
          )
          .limit(1);

        if (dupEmail.length > 0) {
          throw new AppError(
            "DUPLICATE_RECORD",
            "This email address is already registered in this library. Please sign in instead.",
            409
          );
        }

        const dup = await tx
          .select({ id: students.id })
          .from(students)
          .where(
            and(
              eq(students.organizationId, org.id),
              eq(students.mobileE164, mobileE164),
              isNull(students.deletedAt)
            )
          )
          .limit(1);

        if (dup.length > 0) {
          throw new AppError(
            "DUPLICATE_RECORD",
            "This mobile number is already registered in this library. Please sign in instead.",
            409
          );
        }

        if (effectiveSeatId) {
          const lockedSeats = await tx.execute<{ id: string; status: string }>(
            sql`SELECT id, status FROM seats
                WHERE id = ${effectiveSeatId}
                  AND branch_id = ${branch.id}
                  AND organization_id = ${org.id}
                  AND is_archived = FALSE
                FOR UPDATE`
          );
          const lockedSeat = lockedSeats[0];
          if (!lockedSeat) {
            throw new AppError("NOT_FOUND", "Selected seat not found in this branch", 404);
          }
          if (lockedSeat.status !== "AVAILABLE") {
            throw new AppError("SEAT_CONFLICT", "Selected seat is no longer available", 409);
          }

          await tx
            .update(seatHolds)
            .set({ status: "EXPIRED" })
            .where(
              and(
                eq(seatHolds.seatId, effectiveSeatId),
                eq(seatHolds.status, "ACTIVE"),
                lte(seatHolds.expiresAt, new Date())
              )
            );

          const [existingCashHold] = await tx
            .select({ id: cashPaymentRequests.id })
            .from(cashPaymentRequests)
            .where(
              and(
                eq(cashPaymentRequests.seatId, effectiveSeatId),
                inArray(cashPaymentRequests.status, ["CASH_PENDING", "CASH_UNDER_VERIFICATION"]),
                gt(cashPaymentRequests.expiresAt, new Date())
              )
            )
            .limit(1);
          if (existingCashHold) {
            throw new AppError(
              "SEAT_CONFLICT",
              "Selected seat is already held for an active cash payment request",
              409
            );
          }
        }

        await assertAndIncrementQuota(tx, org.id, "active_students", 1);

        const seqRows = await tx.execute<{ student_code_prefix: string; next_seq: number }>(
          sql`UPDATE organization_settings
              SET student_next_seq = student_next_seq + 1
              WHERE organization_id = ${org.id}
              RETURNING student_code_prefix, (student_next_seq - 1) AS next_seq`
        );
        const prefix = seqRows[0]?.student_code_prefix || "STU";
        const seq = Number(seqRows[0]?.next_seq || 1);
        const studentCode = `${prefix}-${String(seq).padStart(5, "0")}`;

        const [student] = await tx
          .insert(students)
          .values({
            id: studentId,
            organizationId: org.id,
            branchId: branch.id,
            studentCode,
            fullName,
            gender,
            mobileE164,
            whatsappE164: mobileE164,
            email: emailRaw,
            emailVerifiedAt: new Date(),
            passwordHash,
            photoObjectKey,
            aadhaarLast4,
            aadhaarDocKey,
            termsAcceptedAt: new Date(),
            termsSnapshot: org.termsAndConditions,
            registrationSource: "SELF_STUDENT",
            notes: `Seat Type: ${
              seatPreference === "RESERVED" ? "Reserved" : "Non-Reserved (Open Seating)"
            } • Shift: ${formatShiftLabel(selectedShift)}`,
            status: "ACTIVE",
          })
          .returning({
            id: students.id,
            studentCode: students.studentCode,
            fullName: students.fullName,
            mobileE164: students.mobileE164,
            branchId: students.branchId,
          });

        await tx.insert(notificationPreferences).values({
          organizationId: org.id,
          studentId: student.id,
          whatsappOptIn,
          consentCapturedAt: whatsappOptIn ? new Date() : null,
          preferredLanguage: org.defaultLanguage === "hi" ? "hi" : "en",
        });

        await tx
          .insert(whatsappConsents)
          .values({
            organizationId: org.id,
            studentId: student.id,
            utilityOptIn: whatsappOptIn,
            marketingOptIn: false,
            consentSource: "SELF_REGISTRATION",
            capturedAt: whatsappOptIn ? new Date() : null,
          })
          .onConflictDoNothing();

        let createdMembershipId: string | null = null;
        let membershipStartDate = todayIST();
        let membershipEndDate: string | null = null;

        let matchedOffer: { discountType: string; discountValue: number } | null = null;
        if (promoCode) {
          const todayStr = todayIST();
          const [off] = await tx
            .select({ discountType: libraryOffers.discountType, discountValue: libraryOffers.discountValue })
            .from(libraryOffers)
            .where(
              and(
                eq(libraryOffers.organizationId, org.id),
                or(isNull(libraryOffers.branchId), eq(libraryOffers.branchId, branch.id)),
                eq(libraryOffers.promoCode, promoCode),
                eq(libraryOffers.isActive, true),
                inArray(libraryOffers.audience, ["NEW_STUDENTS", "ALL"]),
                lte(libraryOffers.validFrom, todayStr),
                gte(libraryOffers.validUntil, todayStr)
              )
            )
            .limit(1);
          if (off) matchedOffer = off;
        }

        const computeDiscount = (basePaise: number) => {
          if (!matchedOffer) return 0;
          if (matchedOffer.discountType === "PERCENTAGE") {
            return Math.min(basePaise, Math.round((basePaise * matchedOffer.discountValue) / 100));
          }
          return Math.min(basePaise, matchedOffer.discountValue);
        };

        if (membershipPlanId) {
          const [plan] = await tx
            .select()
            .from(membershipPlans)
            .where(
              and(
                eq(membershipPlans.id, membershipPlanId),
                eq(membershipPlans.organizationId, org.id),
                eq(membershipPlans.branchId, branch.id)
              )
            )
            .limit(1);

          if (plan) {
            membershipStartDate = todayIST();
            membershipEndDate = addDaysISO(membershipStartDate, Math.max(0, (plan.durationDays ?? 30) - 1));
            const graceUntil = addDaysISO(membershipEndDate, plan.gracePeriodDays);
            const discountPaise = computeDiscount(plan.feePaise);
            const netPayablePaise = Math.max(0, plan.feePaise - discountPaise);

            const [mem] = await tx
              .insert(memberships)
              .values({
                organizationId: org.id,
                branchId: branch.id,
                studentId: student.id,
                membershipPlanId: plan.id,
                planNameSnapshot: plan.name,
                selectedShift,
                startDate: membershipStartDate,
                endDate: membershipEndDate,
                baseFeePaise: plan.feePaise,
                discountPaise,
                netPayablePaise,
                amountPaidPaise: 0,
                paymentStatus: "UNPAID",
                status: "PENDING_PAYMENT",
                graceUntil,
              })
              .returning({ id: memberships.id, netPayablePaise: memberships.netPayablePaise });
            createdMembershipId = mem.id;
          }
        } else {
          // Create 30-day membership awaiting payment/cash confirmation
          const branchShifts = normalizeShiftPricing(branch.shiftPricing);
          const chosenShiftCfg = branchShifts[selectedShift];
          const [cat] = await tx
            .select()
            .from(seatCategories)
            .where(
              and(
                eq(seatCategories.organizationId, org.id),
                eq(seatCategories.branchId, branch.id),
                eq(seatCategories.isReservedType, seatPreference === "RESERVED")
              )
            )
            .limit(1);

          const feePaise =
            chosenShiftCfg?.enabled && Number.isFinite(chosenShiftCfg.feePaise)
              ? Number(chosenShiftCfg.feePaise)
              : (cat?.defaultMonthlyFeePaise ?? (seatPreference === "RESERVED" ? 100000 : 70000));
          membershipStartDate = todayIST();
          membershipEndDate = addDaysISO(membershipStartDate, 29);
          const graceUntil = addDaysISO(membershipEndDate, 3);
          const discountPaise = computeDiscount(feePaise);
          const netPayablePaise = Math.max(0, feePaise - discountPaise);
          const seatLabel = seatPreference === "RESERVED" ? "Reserved" : "Non-Reserved";

          const [mem] = await tx
            .insert(memberships)
            .values({
              organizationId: org.id,
              branchId: branch.id,
              studentId: student.id,
              planNameSnapshot: `${formatShiftLabel(selectedShift)} (${seatLabel})`,
              selectedShift,
              startDate: membershipStartDate,
              endDate: membershipEndDate,
              baseFeePaise: feePaise,
              discountPaise,
              netPayablePaise,
              amountPaidPaise: 0,
              paymentStatus: "UNPAID",
              status: "PENDING_PAYMENT",
              graceUntil,
            })
            .returning({ id: memberships.id });
          createdMembershipId = mem.id;
        }

        // Membership & Seat activate ONLY after verified gateway payment or physical cash confirmation
        let cashRequest = null;
        if (createdMembershipId && paymentChoice === "CASH_BRANCH_MANAGER") {
          const [memRow] = await tx
            .select({ netPayablePaise: memberships.netPayablePaise })
            .from(memberships)
            .where(eq(memberships.id, createdMembershipId))
            .limit(1);
          const [settings] = await tx
            .select({ cashRequestExpiryHours: librarySettings.cashRequestExpiryHours })
            .from(librarySettings)
            .where(and(eq(librarySettings.organizationId, org.id), eq(librarySettings.branchId, branch.id)))
            .limit(1);

          const amt = Number(memRow?.netPayablePaise ?? 0);
          if (amt > 0) {
            const year = new Date().getFullYear();
            const paymentCode = `CASH-${year}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
            const expiryHours = settings?.cashRequestExpiryHours ?? 48;
            const [cr] = await tx
              .insert(cashPaymentRequests)
              .values({
                organizationId: org.id,
                branchId: branch.id,
                studentId: student.id,
                membershipId: createdMembershipId,
                seatId: effectiveSeatId,
                paymentCode,
                amountPaise: amt,
                collectionMethod: "BRANCH_MANAGER",
                status: "CASH_PENDING",
                expiresAt: new Date(Date.now() + expiryHours * 60 * 60 * 1000),
              })
              .returning();
            cashRequest = { ...cr, amountPaise: Number(cr.amountPaise) };
          }
        }

        if (effectiveSeatId) {
          const holdExpiresAt = cashRequest
            ? cashRequest.expiresAt
            : new Date(Date.now() + 30 * 60 * 1000);
          try {
            await tx.insert(seatHolds).values({
              organizationId: org.id,
              branchId: branch.id,
              seatId: effectiveSeatId,
              studentId: student.id,
              membershipId: createdMembershipId,
              status: "ACTIVE",
              expiresAt: holdExpiresAt,
            });
          } catch (holdErr) {
            const pgCode =
              (holdErr as { code?: string; cause?: { code?: string } })?.code ||
              (holdErr as { cause?: { code?: string } })?.cause?.code;
            if (pgCode === "23505") {
              throw new AppError(
                "SEAT_CONFLICT",
                "Selected seat is currently held by another student completing registration.",
                409
              );
            }
            throw holdErr;
          }
        }

        if (enquiryId) {
          await tx
            .update(enquiries)
            .set({ joinedStudentId: student.id, updatedAt: new Date() })
            .where(
              and(
                eq(enquiries.id, enquiryId),
                eq(enquiries.organizationId, org.id),
                eq(enquiries.branchId, branch.id),
                eq(enquiries.mobileE164, mobileE164),
                isNull(enquiries.joinedStudentId)
              )
            );
        }

        return {
          student,
          bookedSeat: null,
          pendingSeatId: effectiveSeatId,
          membershipId: createdMembershipId,
          cashRequest,
        };
      });
    } catch (txErr) {
      await Promise.all([
        deleteStorageObject(photoObjectKey).catch(() => undefined),
        aadhaarDocKey ? deleteStorageObject(aadhaarDocKey).catch(() => undefined) : Promise.resolve(),
      ]);
      throw txErr;
    }

    const sess = await createStudentSession({
      studentId: created.student.id,
      organizationId: org.id,
      ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: req.headers.get("user-agent"),
    });
    await setSessionCookie(sess.rawToken, sess.expiresAt, STUDENT_SESSION_COOKIE_NAME);

    await recordAuditLog({
      organizationId: org.id,
      actorType: "STUDENT",
      actorId: created.student.id,
      action: "student.self_registered",
      entityType: "student",
      entityId: created.student.id,
      metadata: { branchId: branch.id, seatPreference, seatId: created.pendingSeatId ?? null },
    });

    await triggerLibraryEventNotification({
      organizationId: org.id,
      branchId: branch.id,
      studentId: created.student.id,
      templateKey: "WELCOME_REGISTRATION",
      idempotencyKey: `welcome:${org.id}:${created.student.id}`,
      variables: [created.student.fullName, org.name],
    });

    return ok(
      {
        student: created.student,
        bookedSeat: created.bookedSeat,
        pendingSeatId: created.pendingSeatId,
        membershipId: created.membershipId,
        cashRequest: created.cashRequest,
        libraryName: org.name,
      },
      undefined,
      201
    );
  } catch (error) {
    return fail(error);
  }
}
