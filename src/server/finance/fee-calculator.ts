import { and, desc, eq, inArray, lte } from "drizzle-orm";
import { type DbClient } from "@/db/client";
import { paymentGatewayFeeConfigs } from "@/db/schema";

export interface FeeBreakdown {
  gatewayPctBps: number;
  fixedFeePaise: number;
  gstPctBps: number;
  gatewayFeePaise: number;
  gatewayGstPaise: number;
  totalFeePaise: number;
  netSettlementPaise: number;
}

/**
 * Pure integer-paise calculation for merchant payment gateway charges & GST.
 * Example: 150000 paise (₹1,500) at 200 bps (2%) + 1800 bps GST (18%):
 *   gatewayFeePaise = 3000 (₹30), gatewayGstPaise = 540 (₹5.40),
 *   totalFeePaise = 3540 (₹35.40), netSettlementPaise = 146460 (₹1,464.60).
 */
export function calculateMerchantFeeBreakdown(params: {
  amountPaise: number;
  gatewayPctBps: number;
  fixedFeePaise?: number;
  gstPctBps: number;
}): FeeBreakdown {
  const amount = Math.max(0, Math.round(params.amountPaise));
  const pctBps = Math.max(0, Math.round(params.gatewayPctBps));
  const fixedPaise = Math.max(0, Math.round(params.fixedFeePaise ?? 0));
  const gstBps = Math.max(0, Math.round(params.gstPctBps));

  const pctFee = Math.round((amount * pctBps) / 10000);
  const gatewayFeePaise = pctFee + fixedPaise;
  const gatewayGstPaise = Math.round((gatewayFeePaise * gstBps) / 10000);
  const totalFeePaise = gatewayFeePaise + gatewayGstPaise;
  const netSettlementPaise = Math.max(0, amount - totalFeePaise);

  return {
    gatewayPctBps: pctBps,
    fixedFeePaise: fixedPaise,
    gstPctBps: gstBps,
    gatewayFeePaise,
    gatewayGstPaise,
    totalFeePaise,
    netSettlementPaise,
  };
}

export async function resolveFeeBreakdownForPayment(
  tx: DbClient,
  params: {
    organizationId: string;
    provider: "RAZORPAY" | "CASHFREE" | "CASH";
    paymentMethod?: string;
    amountPaise: number;
  }
): Promise<FeeBreakdown> {
  if (params.provider === "CASH") {
    return calculateMerchantFeeBreakdown({
      amountPaise: params.amountPaise,
      gatewayPctBps: 0,
      fixedFeePaise: 0,
      gstPctBps: 0,
    });
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const methodCandidates = params.paymentMethod ? [params.paymentMethod, "ALL"] : ["ALL"];

  const configs = await tx
    .select()
    .from(paymentGatewayFeeConfigs)
    .where(
      and(
        eq(paymentGatewayFeeConfigs.organizationId, params.organizationId),
        eq(paymentGatewayFeeConfigs.provider, params.provider),
        inArray(paymentGatewayFeeConfigs.paymentMethod, methodCandidates),
        eq(paymentGatewayFeeConfigs.isActive, true),
        lte(paymentGatewayFeeConfigs.effectiveFrom, todayStr)
      )
    )
    .orderBy(desc(paymentGatewayFeeConfigs.effectiveFrom), desc(paymentGatewayFeeConfigs.createdAt));

  // Prefer method-specific match before "ALL" fallback
  const specific =
    configs.find((c) => params.paymentMethod && c.paymentMethod === params.paymentMethod) ??
    configs.find((c) => c.paymentMethod === "ALL");

  if (!specific) {
    return calculateMerchantFeeBreakdown({
      amountPaise: params.amountPaise,
      gatewayPctBps: 0,
      fixedFeePaise: 0,
      gstPctBps: 0,
    });
  }

  return calculateMerchantFeeBreakdown({
    amountPaise: params.amountPaise,
    gatewayPctBps: specific.gatewayPctBps,
    fixedFeePaise: Number(specific.fixedFeePaise ?? 0),
    gstPctBps: specific.gstPctBps,
  });
}
