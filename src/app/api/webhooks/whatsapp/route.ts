import { NextRequest, NextResponse } from "next/server";
import { fail, ok } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import { processWhatsappWebhookEvents } from "@/server/whatsapp/service";
import type { WhatsappProviderType } from "@/server/whatsapp/providers";

// Meta Webhook Verification Challenge
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const mode = sp.get("hub.mode");
  const token = sp.get("hub.verify_token");
  const challenge = sp.get("hub.challenge");

  if (mode === "subscribe" && token === getEnv().META_WA_VERIFY_TOKEN && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

// Meta / Approved BSP Delivery Status, Billing Settlement & Opt-Out (STOP) Webhook
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const spProvider = req.nextUrl.searchParams.get("provider");
    const providerType: WhatsappProviderType =
      spProvider === "APPROVED_BSP" || req.headers.get("x-bsp-signature")
        ? "APPROVED_BSP"
        : "META_CLOUD";

    const sig =
      req.headers.get("x-hub-signature-256") ??
      req.headers.get("x-bsp-signature") ??
      "";

    const result = await processWhatsappWebhookEvents({
      providerType,
      rawBody,
      headerSignature: sig,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
