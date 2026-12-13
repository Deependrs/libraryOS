import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import {
  classifyWhatsappMessage,
  inferRecipientCountryFromE164,
  resolveCreditWeight,
} from "@/server/whatsapp/classification";
import {
  ApprovedBspAdapter,
  MetaCloudPlatformAdapter,
} from "@/server/whatsapp/providers";

describe("WhatsApp Classification, Credit Weights & Provider Adapters (Mocked)", () => {
  it("classifies Utility, Authentication, Service & blocks misclassifying Marketing as Utility", () => {
    expect(classifyWhatsappMessage({ templateKey: "PAYMENT_RECEIPT" })).toBe("UTILITY");
    expect(classifyWhatsappMessage({ templateKey: "CASH_VERIFIED" })).toBe("UTILITY");
    expect(classifyWhatsappMessage({ templateKey: "OTP_LOGIN" })).toBe("AUTHENTICATION");
    expect(classifyWhatsappMessage({ templateKey: "SERVICE_REPLY" })).toBe("SERVICE");
    expect(classifyWhatsappMessage({ templateKey: "OFFER_PROMO" })).toBe("MARKETING");
    // Anti-misclassification: promotional preview text overrides UTILITY hint
    expect(
      classifyWhatsappMessage({
        templateKey: "CUSTOM_MSG",
        explicitCategory: "UTILITY",
        previewText: "Special flat 25% discount coupon offer this week!",
      })
    ).toBe("MARKETING");
  });

  it("resolves configured credit weights cleanly (1 Utility/Auth/Service, 8 Marketing)", () => {
    expect(resolveCreditWeight("UTILITY")).toBe(1);
    expect(resolveCreditWeight("AUTHENTICATION")).toBe(1);
    expect(resolveCreditWeight("SERVICE")).toBe(1);
    expect(resolveCreditWeight("MARKETING")).toBe(8);
    expect(resolveCreditWeight("MARKETING", { MARKETING: 10 })).toBe(10);
    expect(inferRecipientCountryFromE164("+919876543210")).toBe("IN");
    expect(inferRecipientCountryFromE164("+14155551212")).toBe("US");
  });

  it("uses mocked Meta Cloud & Approved BSP HTTP adapters without sending real WhatsApp messages", async () => {
    const meta = new MetaCloudPlatformAdapter();
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ messages: [{ id: "wamid.mock_123" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const metaRes = await meta.sendTemplateMessage(
      {
        phoneNumberId: "123456",
        accessToken: "mock_token",
        recipientE164: "+919876543210",
        metaTemplateName: "payment_receipt_en",
        language: "en",
        category: "UTILITY",
        idempotencyKey: "k1",
      },
      undefined,
      mockFetch
    );
    expect(metaRes.accepted).toBe(true);
    expect(metaRes.providerMessageId).toBe("wamid.mock_123");

    // Unconfigured check returns explicit PROVIDER_UNCONFIGURED without pretending success
    const unconf = await meta.sendTemplateMessage({
      phoneNumberId: "",
      accessToken: "",
      recipientE164: "+919876543210",
      metaTemplateName: "payment_receipt_en",
      language: "en",
      category: "UTILITY",
      idempotencyKey: "k2",
    });
    expect(unconf.accepted).toBe(false);
    expect(unconf.configured).toBe(false);
    expect(unconf.errorCode).toBe("PROVIDER_UNCONFIGURED");

    // BSP adapter with mocked fetch + webhook HMAC signature verification
    const bsp = new ApprovedBspAdapter();
    const bspFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ messageId: "bsp_msg_999" }), { status: 200 });
    const bspRes = await bsp.sendTemplateMessage(
      {
        phoneNumberId: "sender_bsp_1",
        recipientE164: "+919876543210",
        metaTemplateName: "renewal_3d_en",
        language: "en",
        category: "UTILITY",
        idempotencyKey: "k3",
      },
      { baseUrl: "https://bsp.mock.local", apiKey: "bsp_secret_key" },
      bspFetch
    );
    expect(bspRes.accepted).toBe(true);
    expect(bspRes.providerMessageId).toBe("bsp_msg_999");

    const raw = JSON.stringify({ eventId: "evt_1", messageId: "bsp_msg_999", status: "DELIVERED" });
    const sig = crypto.createHmac("sha256", "whsec_test").update(raw).digest("hex");
    expect(bsp.verifyWebhookSignature(raw, `sha256=${sig}`, "whsec_test")).toBe(true);
    expect(bsp.verifyWebhookSignature(raw, "sha256=deadbeef", "whsec_test")).toBe(false);
  });
});
