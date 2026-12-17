import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { todayIST, addDaysISO } from "@/lib/timing";
import { saveStudentDocument } from "@/server/storage/student-docs";
import { processWhatsappWebhookEvents } from "@/server/whatsapp/service";
import { validateOtpProof, normalizeAndValidateOtpTarget } from "@/server/auth/otp";

vi.mock("@/db/client", () => ({
  getAdminDb: () => ({
    insert: () => ({
      values: () => ({
        onConflictDoNothing: async () => [],
      }),
    }),
  }),
  withTenant: vi.fn(),
}));

describe("Audit Hardening Unit Checks", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("computes IST date accurately across midnight UTC boundary", () => {
    // 2026-12-13 19:00:00Z == 2026-12-14 00:30:00 IST
    const utcEvening = new Date("2026-12-13T19:00:00.000Z");
    expect(todayIST(utcEvening)).toBe("2026-12-14");
    expect(addDaysISO("2026-12-14", 29)).toBe("2027-01-12");
  });

  it("refuses default cryptographic secrets in production env", async () => {
    vi.resetModules();
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      SESSION_SECRET: "dev-only-change-me-session-secret-min-32-chars",
      OTP_HMAC_SECRET: "dev-only-change-me-otp-hmac-secret-min-32-chars",
      TRIAL_FINGERPRINT_SECRET: "dev-only-change-me-trial-secret-min-32-chars",
      ENCRYPTION_MASTER_KEY_HEX: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    const { getEnv } = await import("@/lib/env");
    expect(() => getEnv()).toThrow(/default cryptographic secrets/i);
  });

  it("rejects disguised HTML file claiming image/jpeg and rejects PDF for student photo", async () => {
    const fakeJpg = new File([Buffer.from("<html><script>alert(1)</script></html>")], "evil.jpg", {
      type: "image/jpeg",
    });
    await expect(
      saveStudentDocument({
        organizationId: "11111111-1111-1111-1111-111111111111",
        studentId: "22222222-2222-2222-2222-222222222222",
        kind: "photo",
        file: fakeJpg,
      })
    ).rejects.toThrow(/does not match declared jpg format/i);

    const pdfPhoto = new File([Buffer.from("%PDF-1.4\n...")], "photo.pdf", {
      type: "application/pdf",
    });
    await expect(
      saveStudentDocument({
        organizationId: "11111111-1111-1111-1111-111111111111",
        studentId: "22222222-2222-2222-2222-222222222222",
        kind: "photo",
        file: pdfPhoto,
      })
    ).rejects.toThrow(/photo must be JPG, PNG, or WebP/i);
  });

  it("rejects unsigned WhatsApp webhook when overrideSecret is provided as mismatch", async () => {
    await expect(
      processWhatsappWebhookEvents({
        providerType: "META_CLOUD",
        rawBody: JSON.stringify({ entry: [] }),
        headerSignature: "sha256=deadbeef",
        overrideSecret: "real-secret-value",
      })
    ).rejects.toThrow(/Invalid WhatsApp webhook signature/i);
  });

  it("rejects malformed or legacy 4-part OTP proof lacking JTI", () => {
    expect(validateOtpProof("EMAIL_LOGIN", "student@example.com", "invalid")).toBe(false);
    const legacy = Buffer.from(`EMAIL_LOGIN|student@example.com|${Date.now() + 60000}|sig`, "utf8").toString(
      "base64url"
    );
    expect(validateOtpProof("EMAIL_LOGIN", "student@example.com", legacy)).toBe(false);
  });

  it("blocks Mobile OTP when ENABLE_MOBILE_OTP is false and validates Email OTP targets", () => {
    expect(() => normalizeAndValidateOtpTarget("MOBILE_LOGIN", "+919876543210")).toThrow(
      /disabled/i
    );
    expect(() => normalizeAndValidateOtpTarget("MEMBER_REGISTRATION", "9876543210")).toThrow(
      /disabled/i
    );
    expect(normalizeAndValidateOtpTarget("MEMBER_REGISTRATION", " Student@Example.COM ")).toEqual({
      channel: "email",
      target: "student@example.com",
    });
  });

  it("dispatches 6-digit Email OTP through Resend API with HTML escaping", async () => {
    vi.resetModules();
    process.env = {
      ...originalEnv,
      RESEND_API_KEY: "re_test_key_123",
      RESEND_FROM_EMAIL: "LibraryOS <noreply@libraryos.in>",
    };
    const { resendEmailOtpProvider } = await import("@/server/auth/otp-providers/email-resend");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ id: "email_123" }), { status: 200 }));

    try {
      await resendEmailOtpProvider.sendOtp({
        channel: "email",
        to: "member@example.com",
        code: "482913",
        purpose: "MEMBER_REGISTRATION",
        expiresInMinutes: 5,
        organizationName: "Apex <Study> Hall",
      });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe("https://api.resend.com/emails");
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe("Bearer re_test_key_123");
      const parsedBody = JSON.parse(String(init?.body));
      expect(parsedBody.to).toEqual(["member@example.com"]);
      expect(parsedBody.text).toContain("482913");
      expect(parsedBody.text).toContain("5 minutes");
      expect(parsedBody.html).toContain("Apex &lt;Study&gt; Hall");
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
