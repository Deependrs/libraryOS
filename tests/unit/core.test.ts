import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { normalizePhoneE164, formatINR, formatISTDate } from "@/lib/phone";
import {
  encryptSecret,
  decryptSecret,
  hashPassword,
  verifyPassword,
  hmacSha256Hex,
} from "@/lib/crypto";
import { verifyRazorpayWebhookSignature } from "@/server/subscriptions/service";
import { verifyMetaWebhookSignature } from "@/server/whatsapp/service";
import { generateReceiptPdfBuffer } from "@/server/finance/receipt-pdf";
import { calculateMerchantFeeBreakdown } from "@/server/finance/fee-calculator";
import { verifyCashfreeWebhookSignature } from "@/server/finance/gateways";

describe("Indian Phone, Currency & Date Formatting", () => {
  it("normalizes Indian 10-digit, 0-prefixed, and +91 numbers to E.164", () => {
    expect(normalizePhoneE164("9876543210")).toBe("+919876543210");
    expect(normalizePhoneE164("098765 43210")).toBe("+919876543210");
    expect(normalizePhoneE164("+91-98765-43210")).toBe("+919876543210");
    expect(normalizePhoneE164("919876543210")).toBe("+919876543210");
  });

  it("supports valid international E.164 numbers", () => {
    expect(normalizePhoneE164("+44 7911 123456")).toBe("+447911123456");
    expect(normalizePhoneE164("+1 (415) 555-2671")).toBe("+14155552671");
  });

  it("rejects invalid phone numbers", () => {
    expect(() => normalizePhoneE164("12345")).toThrow();
  });

  it("formats paise into Indian INR notation and UTC dates into IST DD/MM/YYYY", () => {
    expect(formatINR(149900, "en")).toContain("1,499");
    expect(formatINR(12345600, "en")).toContain("1,23,456");
    const ist = formatISTDate("2026-11-29T19:00:00Z", "en"); // 00:30 IST on 30/11/2026
    expect(ist).toBe("30/11/2026");
  });
});

describe("Cryptography, Password Hashing & Webhook Verification", () => {
  it("hashes and verifies passwords with Argon2id", async () => {
    const hashed = await hashPassword("LibraryOS#2026");
    expect(await verifyPassword(hashed, "LibraryOS#2026")).toBe(true);
    expect(await verifyPassword(hashed, "wrong-password")).toBe(false);
  });

  it("encrypts and decrypts tenant secrets with AES-256-GCM bound to organizationId AAD", () => {
    const orgId = "11111111-1111-1111-1111-111111111111";
    const otherOrgId = "22222222-2222-2222-2222-222222222222";
    const cipher = encryptSecret("EAAG-secret-waba-token", orgId);
    expect(decryptSecret(cipher, orgId)).toBe("EAAG-secret-waba-token");
    expect(() => decryptSecret(cipher, otherOrgId)).toThrow();
  });

  it("verifies Razorpay and Meta webhook HMAC signatures", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    const secret = "test_webhook_secret";
    const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");

    expect(verifyRazorpayWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(body, "00".repeat(32), secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, `sha256=${sig}`, secret)).toBe(true);
    expect(hmacSha256Hex(secret, "x")).toHaveLength(64);
  });
});

describe("Bilingual PDF Receipt Generation", () => {
  it("generates valid PDF buffers for English and Hindi receipts", async () => {
    const snapshot = {
      receiptNumber: "LIB-000001",
      issuedAt: "2026-11-29T07:00:00Z",
      organizationName: "Saraswati Study Hall",
      branchName: "Main Branch",
      branchAddress: "Boring Road, Patna",
      studentName: "Aarav Kumar",
      studentCode: "STU-00001",
      studentMobile: "+919876543210",
      amountPaise: 120000,
      paymentMethod: "CASH",
      verificationSource: "MANUAL_STAFF",
      allocations: [
        { planName: "Monthly Reserved", allocatedPaise: 120000, period: "2026-12-01 to 2026-12-31" },
      ],
    };

    const enPdf = await generateReceiptPdfBuffer(snapshot, "en");
    const hiPdf = await generateReceiptPdfBuffer(snapshot, "hi");
    expect(enPdf.subarray(0, 4).toString("utf8")).toBe("%PDF");
    expect(hiPdf.subarray(0, 4).toString("utf8")).toBe("%PDF");
  });
});

describe("Payment Gateway Fee Calculator & Cashfree Webhook Signature", () => {
  it("computes exact integer-paise Razorpay 2% + 18% GST and zero-fee Cash breakdown", () => {
    const online = calculateMerchantFeeBreakdown({
      amountPaise: 150000, // ₹1,500
      gatewayPctBps: 200, // 2%
      fixedFeePaise: 0,
      gstPctBps: 1800, // 18%
    });
    expect(online.gatewayFeePaise).toBe(3000); // ₹30
    expect(online.gatewayGstPaise).toBe(540); // ₹5.40
    expect(online.totalFeePaise).toBe(3540); // ₹35.40
    expect(online.netSettlementPaise).toBe(146460); // ₹1,464.60

    const cash = calculateMerchantFeeBreakdown({
      amountPaise: 150000,
      gatewayPctBps: 0,
      fixedFeePaise: 0,
      gstPctBps: 0,
    });
    expect(cash.totalFeePaise).toBe(0);
    expect(cash.netSettlementPaise).toBe(150000);
  });

  it("verifies Cashfree base64 HMAC-SHA256 webhook signatures", () => {
    const raw = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK" });
    const ts = "1732880000";
    const secret = "cashfree_secret_test";
    const sig = crypto.createHmac("sha256", secret).update(`${ts}${raw}`).digest("base64");
    expect(verifyCashfreeWebhookSignature(raw, ts, sig, secret)).toBe(true);
    expect(verifyCashfreeWebhookSignature(raw, ts, "bad_sig", secret)).toBe(false);
  });
});
