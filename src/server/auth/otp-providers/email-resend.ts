import net from "node:net";
import { AppError } from "@/lib/api-response";
import { getEnv } from "@/lib/env";
import type { OtpDeliveryProvider, OtpDispatchPayload, OtpPurpose } from "./types";

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function purposeHeading(purpose: OtpPurpose): string {
  switch (purpose) {
    case "MEMBER_REGISTRATION":
      return "Complete Your Library Member Registration";
    case "ORG_REGISTRATION":
      return "Verify Your Library Owner Email";
    case "EMAIL_LOGIN":
      return "Your Sign-In Verification Code";
    case "PASSWORD_RESET":
      return "Reset Your Password";
    default:
      return "Email Verification Code";
  }
}

export const resendEmailOtpProvider: OtpDeliveryProvider = {
  name: "resend",
  channel: "email",
  async sendOtp(payload: OtpDispatchPayload): Promise<void> {
    const env = getEnv();
    if (!env.RESEND_API_KEY) {
      throw new AppError(
        "GATEWAY_UNCONFIGURED",
        "Email OTP service (RESEND_API_KEY) is not configured",
        503
      );
    }

    const from =
      env.RESEND_FROM_EMAIL?.trim() ||
      env.SMTP_FROM?.trim() ||
      "ChapterAtoZ <noreply@chapteratoz.in>";
    const brandName = payload.organizationName?.trim() || "ChapterAtoZ Libraries";
    const heading = purposeHeading(payload.purpose);
    const safeBrand = escapeHtml(brandName);
    const safeHeading = escapeHtml(heading);
    const safeCode = escapeHtml(payload.code);

    const html = `
      <div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e5e2;border-radius:20px;background:#ffffff;color:#171a23;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="font-size:14px;font-weight:800;color:#202B50;letter-spacing:0.01em;">${safeBrand}</div>
          <div style="font-size:10px;font-weight:700;color:#365CFF;letter-spacing:0.12em;">CHAPTERATOZ • LEARN • PRACTICE • GROW</div>
        </div>
        <h2 style="margin:14px 0 8px;font-size:20px;line-height:1.3;color:#202B50;">${safeHeading}</h2>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#646a75;">
          Use the 6-digit verification code below to verify your email address. This code is valid for <strong>${payload.expiresInMinutes} minutes</strong> and allows up to 5 verification attempts.
        </p>
        <div style="margin:20px 0;padding:16px 20px;border-radius:14px;background:#f7f7f5;border:1px solid #e5e5e2;text-align:center;">
          <span style="font-size:32px;font-weight:800;letter-spacing:0.35em;color:#365CFF;">${safeCode}</span>
        </div>
        <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#646a75;">
          Do not share this OTP with anyone. Powered by ChapterAtoZ Libraries. If you did not initiate this request, you can safely ignore this email.
        </p>
      </div>
    `.trim();

    const text = `${brandName} — ${heading}\n\nYour 6-digit Email OTP is: ${payload.code}\nValid for ${payload.expiresInMinutes} minutes.\n\nDo not share this code with anyone.`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: `${payload.code} is your ${brandName} verification code`,
        html,
        text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[OTP:RESEND_ERROR]", res.status, errText.slice(0, 200));
      throw new AppError("GATEWAY_ERROR", "Failed to send Email OTP via Resend", 502);
    }
  },
};

export const smtpEmailOtpProvider: OtpDeliveryProvider = {
  name: "smtp",
  channel: "email",
  async sendOtp(payload: OtpDispatchPayload): Promise<void> {
    const env = getEnv();
    if (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_FROM) {
      throw new AppError("GATEWAY_UNCONFIGURED", "SMTP OTP settings are not configured", 503);
    }
    const brandName = payload.organizationName?.trim() || "ChapterAtoZ Libraries";
    await new Promise<void>((resolve, reject) => {
      const socket = net.createConnection({ host: env.SMTP_HOST!, port: env.SMTP_PORT!, timeout: 8000 });
      const lines = [
        `EHLO chapteratoz.local`,
        `MAIL FROM:<${env.SMTP_FROM}>`,
        `RCPT TO:<${payload.to}>`,
        `DATA`,
        `From: ${brandName} <${env.SMTP_FROM}>\r\nTo: <${payload.to}>\r\nSubject: ${payload.code} is your ${brandName} verification code\r\n\r\nYour 6-digit Email OTP for ${payload.purpose} is ${payload.code}. Valid for ${payload.expiresInMinutes} minutes.\r\n.`,
        `QUIT`,
      ];
      let step = 0;
      socket.on("data", () => {
        if (step < lines.length) {
          socket.write(`${lines[step++]}\r\n`);
        } else {
          socket.end();
          resolve();
        }
      });
      socket.on("timeout", () => {
        socket.destroy();
        reject(new AppError("GATEWAY_ERROR", "SMTP OTP delivery timed out", 502));
      });
      socket.on("error", (err) => reject(err));
    });
  },
};
