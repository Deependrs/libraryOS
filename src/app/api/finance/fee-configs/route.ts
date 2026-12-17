import { NextRequest } from "next/server";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { paymentGatewayFeeConfigs } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { recordAuditLog } from "@/server/audit/logger";

export async function GET() {
  try {
    const ctx = await requireTenantContext({ permission: "payments:read" });
    const configs = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select()
        .from(paymentGatewayFeeConfigs)
        .where(eq(paymentGatewayFeeConfigs.organizationId, ctx.organizationId))
        .orderBy(desc(paymentGatewayFeeConfigs.effectiveFrom), desc(paymentGatewayFeeConfigs.createdAt))
    );
    return ok({
      configs: configs.map((c) => ({
        ...c,
        fixedFeePaise: Number(c.fixedFeePaise),
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

const upsertFeeConfigSchema = z.object({
  provider: z.enum(["RAZORPAY", "CASHFREE", "CASH"]),
  paymentMethod: z.enum(["ALL", "UPI", "DEBIT_CARD", "CREDIT_CARD", "NET_BANKING", "CASH"]).default("ALL"),
  gatewayPctBps: z.number().int().min(0).max(2000),
  fixedFeePaise: z.number().int().min(0).max(50000).default(0),
  gstPctBps: z.number().int().min(0).max(3000).default(1800),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ permission: "org:settings" });
    if (!ctx.isOrgOwner) {
      throw new AppError("FORBIDDEN_ROLE", "Only the library owner can update gateway fee rules", 403);
    }
    const body = upsertFeeConfigSchema.parse(await req.json());

    const created = await withTenant(ctx.organizationId, async (tx) => {
      // Deactivate older identical provider+method rules effective on/before new rule
      await tx
        .update(paymentGatewayFeeConfigs)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          and(
            eq(paymentGatewayFeeConfigs.organizationId, ctx.organizationId),
            eq(paymentGatewayFeeConfigs.provider, body.provider),
            eq(paymentGatewayFeeConfigs.paymentMethod, body.paymentMethod),
            eq(paymentGatewayFeeConfigs.isActive, true)
          )
        );

      const [row] = await tx
        .insert(paymentGatewayFeeConfigs)
        .values({
          organizationId: ctx.organizationId,
          provider: body.provider,
          paymentMethod: body.paymentMethod,
          gatewayPctBps: body.gatewayPctBps,
          fixedFeePaise: body.fixedFeePaise,
          gstPctBps: body.gstPctBps,
          effectiveFrom: body.effectiveFrom,
          isActive: true,
        })
        .returning();

      return { ...row, fixedFeePaise: Number(row.fixedFeePaise) };
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorType: "TENANT_USER",
      actorId: ctx.userId,
      action: "payment_fee_config.updated",
      entityType: "payment_gateway_fee_config",
      entityId: created.id,
      metadata: {
        provider: body.provider,
        method: body.paymentMethod,
        pctBps: body.gatewayPctBps,
        gstBps: body.gstPctBps,
      },
    });

    return ok({ config: created }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
