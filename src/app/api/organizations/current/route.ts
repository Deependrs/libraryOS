import { NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { organizations, organizationSettings, users } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { getSubscriptionSummary } from "@/server/subscriptions/service";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ allowSuspended: true });
    const { org, settings } = await withTenant(ctx.organizationId, async (tx) => {
      const [orgRow] = await tx
        .select()
        .from(organizations)
        .where(eq(organizations.id, ctx.organizationId))
        .limit(1);

      const [settingsRow] = await tx
        .select()
        .from(organizationSettings)
        .where(eq(organizationSettings.organizationId, ctx.organizationId))
        .limit(1);

      return { org: orgRow, settings: settingsRow };
    });

    const subscription = await getSubscriptionSummary(ctx.organizationId);
    const safeOrg =
      org && !ctx.isOrgOwner
        ? { ...org, ownerEmail: undefined, ownerMobileE164: undefined }
        : org;

    return ok({
      organization: safeOrg,
      settings,
      subscription,
      currentUser: {
        id: ctx.userId,
        fullName: ctx.fullName,
        email: ctx.email,
        preferredLanguage: ctx.preferredLanguage,
        roleCodes: ctx.roleCodes,
        permissions: Array.from(ctx.permissions),
        isOrgOwner: ctx.isOrgOwner,
        allowedBranchIds: ctx.allowedBranchIds,
      },
    });
  } catch (error) {
    return fail(error);
  }
}

const patchOrgSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  addressLine: z.string().min(4).max(250).optional(),
  city: z.string().min(2).max(80).optional(),
  state: z.string().min(2).max(80).optional(),
  pinCode: z.string().regex(/^\d{6}$/).optional(),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid 15-character GSTIN format")
    .nullable()
    .optional(),
  defaultLanguage: z.enum(["en", "hi"]).optional(),
  onboardingStep: z.number().int().min(1).max(12).optional(),
  completeOnboarding: z.boolean().optional(),
  userPreferredLanguage: z.enum(["en", "hi"]).optional(),
  isPublicListed: z.boolean().optional(),
  termsAndConditions: z.string().min(10).max(5000).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const body = patchOrgSchema.parse(await req.json());

    // Any authenticated user can update their own preferred language; org fields require org:settings
    const needsOrgSettings =
      body.name !== undefined ||
      body.addressLine !== undefined ||
      body.city !== undefined ||
      body.state !== undefined ||
      body.pinCode !== undefined ||
      body.gstin !== undefined ||
      body.defaultLanguage !== undefined ||
      body.onboardingStep !== undefined ||
      body.completeOnboarding !== undefined ||
      body.isPublicListed !== undefined ||
      body.termsAndConditions !== undefined;

    const ctx = await requireTenantContext(needsOrgSettings ? { permission: "org:settings" } : undefined);

    if (body.userPreferredLanguage) {
      await withTenant(ctx.organizationId, (tx) =>
        tx
          .update(users)
          .set({ preferredLanguage: body.userPreferredLanguage, updatedAt: new Date() })
          .where(eq(users.id, ctx.userId))
      );
    }

    if (needsOrgSettings) {
      await withTenant(ctx.organizationId, (tx) =>
        tx
          .update(organizations)
          .set({
            ...(body.name !== undefined ? { name: body.name } : {}),
            ...(body.addressLine !== undefined ? { addressLine: body.addressLine } : {}),
            ...(body.city !== undefined ? { city: body.city } : {}),
            ...(body.state !== undefined ? { state: body.state } : {}),
            ...(body.pinCode !== undefined ? { pinCode: body.pinCode } : {}),
            ...(body.gstin !== undefined ? { gstin: body.gstin } : {}),
            ...(body.defaultLanguage !== undefined ? { defaultLanguage: body.defaultLanguage } : {}),
            ...(body.onboardingStep !== undefined ? { onboardingStep: body.onboardingStep } : {}),
            ...(body.completeOnboarding ? { onboardingStep: 12, onboardingCompletedAt: new Date() } : {}),
            ...(body.isPublicListed !== undefined ? { isPublicListed: body.isPublicListed } : {}),
            ...(body.termsAndConditions !== undefined ? { termsAndConditions: body.termsAndConditions } : {}),
            updatedAt: new Date(),
          })
          .where(eq(organizations.id, ctx.organizationId))
      );
    }

    return ok({ updated: true });
  } catch (error) {
    return fail(error);
  }
}
