import crypto from "node:crypto";
import { getEnv } from "@/lib/env";
import { hmacSha256Hex, timingSafeEqualHex } from "@/lib/crypto";
import type { WhatsappMessageCategory } from "./classification";

export type WhatsappProviderType = "META_CLOUD" | "APPROVED_BSP";

export interface ProviderSendInput {
  phoneNumberId: string;
  wabaId?: string | null;
  accessToken?: string | null;
  recipientE164: string;
  metaTemplateName: string;
  language: "en" | "hi";
  category: WhatsappMessageCategory;
  variables?: string[];
  idempotencyKey: string;
}

export interface ProviderSendResult {
  accepted: boolean;
  configured: boolean;
  providerMessageId: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  rawResponse?: Record<string, unknown>;
}

export interface ParsedWebhookStatusEvent {
  providerEventId: string;
  metaMessageId: string;
  status: "SENT" | "DELIVERED" | "READ" | "FAILED";
  timestamp: Date;
  errorCode?: string | null;
  errorMessage?: string | null;
  billable?: boolean | null;
  pricingCategory?: string | null;
}

export interface ParsedWebhookOptOutEvent {
  providerEventId: string;
  fromMobileRaw: string;
  textBody: string;
  isOptOut: boolean;
}

export interface WhatsappProviderAdapter {
  readonly providerType: WhatsappProviderType;
  isConfigured(overrideCredentials?: { apiKey?: string; baseUrl?: string; accessToken?: string }): boolean;
  createEmbeddedSignupUrl?(params: { organizationId: string; redirectUri: string; stateToken: string }): {
    configured: boolean;
    url: string | null;
    reason?: string;
  };
  exchangeOnboardingCode?(params: {
    code: string;
    redirectUri: string;
  }): Promise<{
    configured: boolean;
    wabaId?: string;
    phoneNumberId?: string;
    displayPhone?: string;
    verifiedName?: string;
    errorMessage?: string;
  }>;
  sendTemplateMessage(
    input: ProviderSendInput,
    overrideConfig?: { accessToken?: string; baseUrl?: string; apiKey?: string },
    fetchImpl?: typeof fetch
  ): Promise<ProviderSendResult>;
  verifyWebhookSignature(rawBody: string, headerSignature: string, secret: string): boolean;
  parseWebhookPayload(rawPayload: Record<string, unknown>): {
    statuses: ParsedWebhookStatusEvent[];
    inboundMessages: ParsedWebhookOptOutEvent[];
  };
}

export class MetaCloudPlatformAdapter implements WhatsappProviderAdapter {
  readonly providerType = "META_CLOUD" as const;

  isConfigured(overrideCredentials?: { accessToken?: string }): boolean {
    const env = getEnv();
    return Boolean(
      overrideCredentials?.accessToken || env.META_WA_SYSTEM_USER_TOKEN || env.META_WA_ACCESS_TOKEN
    );
  }

  createEmbeddedSignupUrl(params: { organizationId: string; redirectUri: string; stateToken: string }) {
    const env = getEnv();
    if (!env.META_APP_ID || !env.META_EMBEDDED_SIGNUP_CONFIG_ID) {
      return {
        configured: false,
        url: null,
        reason:
          "Meta Embedded Signup requires META_APP_ID and META_EMBEDDED_SIGNUP_CONFIG_ID with approved Tech Provider onboarding.",
      };
    }
    const qs = new URLSearchParams({
      client_id: env.META_APP_ID,
      config_id: env.META_EMBEDDED_SIGNUP_CONFIG_ID,
      response_type: "code",
      redirect_uri: params.redirectUri,
      state: params.stateToken,
      extras: JSON.stringify({ setup: { business_id: params.organizationId } }),
    });
    return {
      configured: true,
      url: `https://www.facebook.com/${env.META_WA_API_VERSION}/dialog/oauth?${qs.toString()}`,
    };
  }

  async exchangeOnboardingCode(params: { code: string; redirectUri: string }) {
    const env = getEnv();
    if (!env.META_APP_ID || !env.META_WA_APP_SECRET) {
      return {
        configured: false,
        errorMessage: "Meta App credentials (META_APP_ID, META_WA_APP_SECRET) are not configured.",
      };
    }
    const url = new URL(`https://graph.facebook.com/${env.META_WA_API_VERSION}/oauth/access_token`);
    url.searchParams.set("client_id", env.META_APP_ID);
    url.searchParams.set("client_secret", env.META_WA_APP_SECRET);
    url.searchParams.set("redirect_uri", params.redirectUri);
    url.searchParams.set("code", params.code);

    const res = await fetch(url.toString());
    if (!res.ok) {
      return { configured: true, errorMessage: await res.text() };
    }
    const json = (await res.json()) as { access_token?: string };
    if (!json.access_token) {
      return { configured: true, errorMessage: "Meta OAuth did not return an access_token." };
    }
    return { configured: true };
  }

  async sendTemplateMessage(
    input: ProviderSendInput,
    overrideConfig?: { accessToken?: string },
    fetchImpl: typeof fetch = fetch
  ): Promise<ProviderSendResult> {
    const env = getEnv();
    const token =
      input.accessToken ||
      overrideConfig?.accessToken ||
      env.META_WA_SYSTEM_USER_TOKEN ||
      env.META_WA_ACCESS_TOKEN;

    if (!input.phoneNumberId || !token) {
      return {
        accepted: false,
        configured: false,
        providerMessageId: null,
        errorCode: "PROVIDER_UNCONFIGURED",
        errorMessage:
          "Meta Cloud API / System User token or tenant phoneNumberId is not configured.",
      };
    }

    if (!/^[A-Za-z0-9_-]{3,64}$/.test(input.phoneNumberId)) {
      return {
        accepted: false,
        configured: true,
        providerMessageId: null,
        errorCode: "INVALID_PHONE_NUMBER_ID",
        errorMessage: "Invalid Meta phoneNumberId format.",
      };
    }

    const res = await fetchImpl(
      `https://graph.facebook.com/${env.META_WA_API_VERSION}/${encodeURIComponent(input.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: input.recipientE164.replace(/^\+/, ""),
          type: "template",
          template: {
            name: input.metaTemplateName,
            language: { code: input.language === "hi" ? "hi" : "en" },
            ...(input.variables && input.variables.length > 0
              ? {
                  components: [
                    {
                      type: "body",
                      parameters: input.variables.map((v) => ({ type: "text", text: v })),
                    },
                  ],
                }
              : {}),
          },
        }),
      }
    );

    if (!res.ok) {
      const txt = await res.text();
      return {
        accepted: false,
        configured: true,
        providerMessageId: null,
        errorCode: `HTTP_${res.status}`,
        errorMessage: txt,
      };
    }

    const data = (await res.json()) as { messages?: Array<{ id: string }> };
    return {
      accepted: true,
      configured: true,
      providerMessageId: data.messages?.[0]?.id ?? null,
      rawResponse: data as unknown as Record<string, unknown>,
    };
  }

  verifyWebhookSignature(rawBody: string, headerSignature: string, secret: string): boolean {
    const sigHex = headerSignature.replace(/^sha256=/i, "").trim();
    if (!sigHex) return false;
    const expected = hmacSha256Hex(secret, rawBody);
    return timingSafeEqualHex(expected, sigHex);
  }

  parseWebhookPayload(rawPayload: Record<string, unknown>) {
    const payload = rawPayload as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            statuses?: Array<{
              id: string;
              status: string;
              timestamp?: string;
              pricing?: { billable?: boolean; category?: string };
              errors?: Array<{ code?: number; title?: string }>;
            }>;
            messages?: Array<{
              id?: string;
              from: string;
              text?: { body?: string };
            }>;
          };
        }>;
      }>;
    };

    const statuses: ParsedWebhookStatusEvent[] = [];
    const inboundMessages: ParsedWebhookOptOutEvent[] = [];

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const val = change.value;
        for (const st of val?.statuses ?? []) {
          const upper = String(st.status || "").toUpperCase();
          if (upper === "SENT" || upper === "DELIVERED" || upper === "READ" || upper === "FAILED") {
            const tsSec = Number(st.timestamp || 0);
            const eventDate =
              Number.isFinite(tsSec) && tsSec > 0 ? new Date(tsSec * 1000) : new Date();
            statuses.push({
              providerEventId: `${st.id}:${upper}:${st.timestamp ?? ""}`,
              metaMessageId: st.id,
              status: upper,
              timestamp: eventDate,
              errorCode: st.errors?.[0]?.code ? String(st.errors[0].code) : null,
              errorMessage: st.errors?.[0]?.title ?? null,
              billable: st.pricing?.billable ?? (upper === "DELIVERED" ? true : null),
              pricingCategory: st.pricing?.category?.toUpperCase() ?? null,
            });
          }
        }

        for (const msg of val?.messages ?? []) {
          const body = msg.text?.body?.trim() || "";
          const upperText = body.toUpperCase();
          inboundMessages.push({
            providerEventId: msg.id || crypto.createHash("sha256").update(JSON.stringify(msg)).digest("hex"),
            fromMobileRaw: msg.from,
            textBody: body,
            isOptOut: ["STOP", "UNSUBSCRIBE", "OPT OUT", "STOP PROMO"].includes(upperText),
          });
        }
      }
    }

    return { statuses, inboundMessages };
  }
}

export class ApprovedBspAdapter implements WhatsappProviderAdapter {
  readonly providerType = "APPROVED_BSP" as const;

  isConfigured(overrideCredentials?: { apiKey?: string; baseUrl?: string }): boolean {
    const env = getEnv();
    return Boolean(
      (overrideCredentials?.baseUrl || env.BSP_PROVIDER_BASE_URL) &&
        (overrideCredentials?.apiKey || env.BSP_PROVIDER_API_KEY)
    );
  }

  async sendTemplateMessage(
    input: ProviderSendInput,
    overrideConfig?: { baseUrl?: string; apiKey?: string },
    fetchImpl: typeof fetch = fetch
  ): Promise<ProviderSendResult> {
    const env = getEnv();
    const baseUrl = (overrideConfig?.baseUrl || env.BSP_PROVIDER_BASE_URL || "").replace(/\/$/, "");
    const apiKey = overrideConfig?.apiKey || env.BSP_PROVIDER_API_KEY;

    if (!baseUrl || !apiKey || !input.phoneNumberId) {
      return {
        accepted: false,
        configured: false,
        providerMessageId: null,
        errorCode: "PROVIDER_UNCONFIGURED",
        errorMessage: "Approved BSP base URL, API key, or sender phoneNumberId is not configured.",
      };
    }

    const res = await fetchImpl(`${baseUrl}/v1/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Idempotency-Key": input.idempotencyKey,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        senderId: input.phoneNumberId,
        wabaId: input.wabaId ?? null,
        to: input.recipientE164,
        template: input.metaTemplateName,
        language: input.language,
        category: input.category,
        variables: input.variables ?? [],
      }),
    });

    if (!res.ok) {
      return {
        accepted: false,
        configured: true,
        providerMessageId: null,
        errorCode: `HTTP_${res.status}`,
        errorMessage: await res.text(),
      };
    }

    const data = (await res.json()) as { messageId?: string; id?: string };
    return {
      accepted: true,
      configured: true,
      providerMessageId: data.messageId ?? data.id ?? null,
      rawResponse: data as unknown as Record<string, unknown>,
    };
  }

  verifyWebhookSignature(rawBody: string, headerSignature: string, secret: string): boolean {
    const sigHex = headerSignature.replace(/^sha256=/i, "").trim();
    if (!sigHex) return false;
    return timingSafeEqualHex(hmacSha256Hex(secret, rawBody), sigHex);
  }

  parseWebhookPayload(rawPayload: Record<string, unknown>) {
    // Supports normalized BSP event envelope or Meta-compatible envelope
    const envelope = rawPayload as {
      eventId?: string;
      messageId?: string;
      status?: string;
      timestamp?: string;
      billable?: boolean;
      category?: string;
      error?: string;
      entry?: unknown[];
    };

    if (Array.isArray(envelope.entry)) {
      return new MetaCloudPlatformAdapter().parseWebhookPayload(rawPayload);
    }

    const statuses: ParsedWebhookStatusEvent[] = [];
    const upper = String(envelope.status || "").toUpperCase();
    if (
      envelope.messageId &&
      (upper === "SENT" || upper === "DELIVERED" || upper === "READ" || upper === "FAILED")
    ) {
      statuses.push({
        providerEventId: envelope.eventId || `${envelope.messageId}:${upper}`,
        metaMessageId: envelope.messageId,
        status: upper,
        timestamp: envelope.timestamp ? new Date(envelope.timestamp) : new Date(),
        errorMessage: envelope.error ?? null,
        billable: envelope.billable ?? (upper === "DELIVERED" ? true : null),
        pricingCategory: envelope.category?.toUpperCase() ?? null,
      });
    }

    return { statuses, inboundMessages: [] };
  }
}

export function getWhatsappProviderAdapter(providerType: WhatsappProviderType): WhatsappProviderAdapter {
  return providerType === "APPROVED_BSP"
    ? new ApprovedBspAdapter()
    : new MetaCloudPlatformAdapter();
}
