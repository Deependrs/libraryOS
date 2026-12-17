import { NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import {
  organizations,
  organizationSettings,
  branches,
  users,
  roles,
  userRoles,
  organizationSubscriptions,
  subscriptionEvents,
  usageCounters,
  trialHistory,
  librarySettings,
  seatCategories,
} from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { hashPassword } from "@/lib/crypto";
import { normalizePhoneE164 } from "@/lib/phone";
import { consumeOtpProof } from "@/server/auth/otp";
import { createTenantSession, setSessionCookie } from "@/server/auth/session";
import {
  checkTrialEligibility,
  computeTrialFingerprints,
  getActivePlanByCode,
} from "@/server/subscriptions/service";
import { recordAuditLog } from "@/server/audit/logger";
import { syncWalletOnSubscriptionChange } from "@/server/whatsapp/wallet";
import { normalizeShiftPricing } from "@/lib/shifts";
import { normalizeFacilities } from "@/lib/facilities";
import { generateRegisteredBranchSeats } from "@/server/seats/service";

const shiftOptionSchema = z.object({
  enabled: z.boolean().default(true),
  label: z.string().trim().min(1).max(40),
  feePaise: z.number().int().min(0).max(10000000),
});

const registerSchema = z.object({
  libraryName: z.string().trim().min(2, "Library name must be at least 2 characters").max(120),
  ownerName: z.string().trim().min(2, "Owner name must be at least 2 characters").max(100),
  mobile: z.string().trim().min(10, "Enter a valid 10-digit mobile number"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  otpProof: z.string().min(10, "Email OTP verification is required"),
  addressLine: z.string().trim().min(2, "Address must be at least 2 characters").max(250),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().min(2, "State is required").max(80),
  pinCode: z.string().trim().regex(/^\d{6}$/, "PIN code must be exactly 6 digits"),
  gstin: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(
      z
        .string()
        .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid 15-character GSTIN")
        .or(z.literal(""))
    )
    .optional(),
  category: z.enum([
    "PRIVATE_LIBRARY",
    "READING_ROOM",
    "STUDY_HALL",
    "EDUCATIONAL_LIBRARY",
    "COACHING_LIBRARY",
    "CHAIN",
  ]),
  expectedSeats: z.number().int().min(1).max(50000).default(50),
  expectedBranches: z.number().int().min(1).max(500).default(1),
  defaultLanguage: z.enum(["en", "hi"]).default("en"),
  is24x7: z.boolean().default(false),
  openingTime: z.string().regex(/^\d{2}:\d{2}$/).default("06:00"),
  closingTime: z.string().regex(/^\d{2}:\d{2}$/).default("23:00"),
  facilities: z.array(z.string().trim().max(40)).max(20).optional(),
  reservedMonthlyRupees: z.number().min(0).max(100000).default(1000),
  nonReservedMonthlyRupees: z.number().min(0).max(100000).default(700),
  shiftPricing: z
    .object({
      FULL_TIME: shiftOptionSchema.optional(),
      HALF_TIME: shiftOptionSchema.optional(),
      MORNING: shiftOptionSchema.optional(),
      EVENING: shiftOptionSchema.optional(),
      NIGHT: shiftOptionSchema.optional(),
    })
    .optional(),
});

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || "library"}-${suffix}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = registerSchema.parse(await req.json());
    const mobileE164 = normalizePhoneE164(body.mobile);
    const email = body.email.trim().toLowerCase();
    const gstin = body.gstin ? body.gstin.trim().toUpperCase() : null;

    const db = getAdminDb();
    const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const fingerprints = computeTrialFingerprints({ mobileE164, email, gstin, ipAddress });

    const passwordHash = await hashPassword(body.password);
    const [ownerRole] = await db.select().from(roles).where(eq(roles.code, "ORG_OWNER")).limit(1);
    if (!ownerRole) {
      throw new AppError("INTERNAL_ERROR", "System roles not seeded. Run db:seed first.", 500);
    }

    const now = new Date();
    const created = await db.transaction(async (tx) => {
      const otpOk = await consumeOtpProof("ORG_REGISTRATION", email, body.otpProof, tx);
      if (!otpOk) {
        throw new AppError("VALIDATION_ERROR", "Email OTP verification is invalid or expired", 400);
      }

      const trialEligible = await checkTrialEligibility(tx, fingerprints);
      const planCode = trialEligible ? "STARTER" : "FREE";
      const plan = await getActivePlanByCode(tx, planCode);
      const maxAllowedSeats = planCode === "STARTER" ? 100 : 30;
      if (body.expectedSeats > maxAllowedSeats) {
        throw new AppError(
          "QUOTA_EXCEEDED",
          `Requested ${body.expectedSeats} seats exceeds ${plan.displayName} plan limit (${maxAllowedSeats}).`,
          403
        );
      }
      const trialEndsAt = trialEligible ? new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) : null;
      const periodEnd = trialEndsAt ?? new Date("2099-12-31T23:59:59Z");

      const [org] = await tx
        .insert(organizations)
        .values({
          slug: slugify(body.libraryName),
          name: body.libraryName.trim(),
          category: body.category,
          ownerName: body.ownerName.trim(),
          ownerMobileE164: mobileE164,
          ownerEmail: email,
          addressLine: body.addressLine.trim(),
          city: body.city.trim(),
          state: body.state.trim(),
          pinCode: body.pinCode,
          gstin,
          status: trialEligible ? "TRIALING" : "ACTIVE",
          defaultLanguage: body.defaultLanguage,
          trialEligible,
          onboardingStep: 5,
        })
        .returning();

      await tx.insert(organizationSettings).values({
        organizationId: org.id,
      });

      const [branch] = await tx
        .insert(branches)
        .values({
          organizationId: org.id,
          name: `${body.libraryName.trim()} - Main Branch`,
          code: "MAIN",
          addressLine: body.addressLine.trim(),
          city: body.city.trim(),
          state: body.state.trim(),
          pinCode: body.pinCode,
          contactMobileE164: mobileE164,
          openingHours: {
            mon_sun: {
              open: body.is24x7 ? "00:00" : body.openingTime,
              close: body.is24x7 ? "23:59" : body.closingTime,
              is24x7: body.is24x7,
              facilities: normalizeFacilities(body.facilities),
            },
          },
          declaredCapacity: body.expectedSeats,
          shiftPricing: normalizeShiftPricing(body.shiftPricing),
          isDefault: true,
        })
        .returning();

      await tx.insert(librarySettings).values({
        organizationId: org.id,
        branchId: branch.id,
      });

      const insertedCategories = await tx
        .insert(seatCategories)
        .values([
          {
            organizationId: org.id,
            branchId: branch.id,
            name: "Reserved",
            isReservedType: true,
            defaultMonthlyFeePaise: Math.round(body.reservedMonthlyRupees * 100),
          },
          {
            organizationId: org.id,
            branchId: branch.id,
            name: "Non-Reserved",
            isReservedType: false,
            defaultMonthlyFeePaise: Math.round(body.nonReservedMonthlyRupees * 100),
          },
        ])
        .returning({ id: seatCategories.id, isReservedType: seatCategories.isReservedType });

      const reservedCategory = insertedCategories.find((c) => c.isReservedType) ?? insertedCategories[0];
      const generatedSeats = await generateRegisteredBranchSeats(tx, {
        organizationId: org.id,
        branchId: branch.id,
        categoryId: reservedCategory.id,
        seatCount: body.expectedSeats,
      });

      const [ownerUser] = await tx
        .insert(users)
        .values({
          organizationId: org.id,
          fullName: body.ownerName.trim(),
          email,
          mobileE164,
          passwordHash,
          preferredLanguage: body.defaultLanguage,
          emailVerifiedAt: now,
        })
        .returning();

      await tx.insert(userRoles).values({
        organizationId: org.id,
        userId: ownerUser.id,
        roleId: ownerRole.id,
      });

      const [sub] = await tx
        .insert(organizationSubscriptions)
        .values({
          organizationId: org.id,
          planId: plan.id,
          billingCycle: trialEligible ? "TRIAL" : "FREE",
          status: trialEligible ? "TRIALING" : "ACTIVE",
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          trialEndsAt,
          isCurrent: true,
        })
        .returning();

      await tx.insert(usageCounters).values([
        { organizationId: org.id, metricKey: "branches", periodKey: "LIFETIME", currentCount: 1 },
        {
          organizationId: org.id,
          metricKey: "seats",
          periodKey: "LIFETIME",
          currentCount: generatedSeats.length,
        },
        { organizationId: org.id, metricKey: "active_students", periodKey: "LIFETIME", currentCount: 0 },
        { organizationId: org.id, metricKey: "staff_accounts", periodKey: "LIFETIME", currentCount: 1 },
      ]);

      if (trialEligible) {
        await tx.insert(trialHistory).values({
          organizationId: org.id,
          mobileHmac: fingerprints.mobileHmac,
          emailHmac: fingerprints.emailHmac,
          gstinHmac: fingerprints.gstinHmac,
          deviceIpHmac: fingerprints.deviceIpHmac,
          outcome: "ACTIVE",
        });
      }

      await tx.insert(subscriptionEvents).values({
        organizationId: org.id,
        subscriptionId: sub.id,
        eventType: trialEligible ? "TRIAL_STARTED" : "FREE_PLAN_STARTED_TRIAL_INELIGIBLE",
        toPlanId: plan.id,
        metadata: { expectedSeats: body.expectedSeats, expectedBranches: body.expectedBranches },
      });

      await syncWalletOnSubscriptionChange(tx, {
        organizationId: org.id,
        eventType: trialEligible ? "TRIAL_STARTED" : "SUBSCRIPTION_ACTIVATED",
        newPlanCode: plan.code,
      });

      return { org, branch, ownerUser, sub, trialEligible, planCode };
    });

    const sess = await createTenantSession({
      userId: created.ownerUser.id,
      organizationId: created.org.id,
      ipAddress,
      userAgent: req.headers.get("user-agent"),
    });
    await setSessionCookie(sess.rawToken, sess.expiresAt);

    await recordAuditLog({
      organizationId: created.org.id,
      actorType: "TENANT_USER",
      actorId: created.ownerUser.id,
      action: "organization.registered",
      entityType: "organization",
      entityId: created.org.id,
      ipAddress,
      metadata: { trialEligible: created.trialEligible, planCode: created.planCode },
    });

    return ok(
      {
        organization: {
          id: created.org.id,
          slug: created.org.slug,
          name: created.org.name,
          status: created.org.status,
          trialEligible: created.trialEligible,
        },
        defaultBranch: {
          id: created.branch.id,
          name: created.branch.name,
          code: created.branch.code,
        },
        user: {
          id: created.ownerUser.id,
          fullName: created.ownerUser.fullName,
          email: created.ownerUser.email,
        },
        subscription: {
          planCode: created.planCode,
          status: created.sub.status,
          trialEndsAt: created.sub.trialEndsAt,
        },
      },
      undefined,
      201
    );
  } catch (error) {
    return fail(error);
  }
}
