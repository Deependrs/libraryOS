import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().optional(),
  DATABASE_ADMIN_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
  SESSION_SECRET: z.string().min(32).default("dev-only-change-me-session-secret-min-32-chars"),
  OTP_HMAC_SECRET: z.string().min(32).default("dev-only-change-me-otp-hmac-secret-min-32-chars"),
  TRIAL_FINGERPRINT_SECRET: z.string().min(32).default("dev-only-change-me-trial-secret-min-32-chars"),
  ENCRYPTION_MASTER_KEY_HEX: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "ENCRYPTION_MASTER_KEY_HEX must be 64 hex chars (32 bytes)")
    .default("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("ap-south-1"),
  S3_BUCKET: z.string().default("libraryos-india"),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  NEXT_PUBLIC_RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  CASHFREE_APP_ID: z.string().optional(),
  CASHFREE_SECRET_KEY: z.string().optional(),
  CASHFREE_WEBHOOK_SECRET: z.string().optional(),
  CASHFREE_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  META_WA_API_VERSION: z.string().default("v21.0"),
  META_WA_PHONE_NUMBER_ID: z.string().optional(),
  META_WA_ACCESS_TOKEN: z.string().optional(),
  META_WA_APP_SECRET: z.string().optional(),
  META_WA_VERIFY_TOKEN: z.string().default("libraryos_wa_verify_dev"),
  META_APP_ID: z.string().optional(),
  META_EMBEDDED_SIGNUP_CONFIG_ID: z.string().optional(),
  META_WA_SYSTEM_USER_TOKEN: z.string().optional(),
  META_WA_CREDIT_LINE_ID: z.string().optional(),
  BSP_PROVIDER_NAME: z.string().optional(),
  BSP_PROVIDER_BASE_URL: z.string().optional(),
  BSP_PROVIDER_API_KEY: z.string().optional(),
  BSP_WEBHOOK_SECRET: z.string().optional(),
  OTP_PROVIDER: z.enum(["console", "resend", "smtp", "msg91", "fast2sms"]).default("console"),
  ALLOW_CONSOLE_OTP_IN_PROD: z.string().optional(),
  ENABLE_MOBILE_OTP: z.enum(["true", "false"]).default("false"),
  OTP_COOLDOWN_SECONDS: z.coerce.number().int().min(30).max(60).default(45),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.string().optional(),
  FAST2SMS_API_KEY: z.string().optional(),
  FAST2SMS_SENDER_ID: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  REQUIRE_STRICT_RLS: z.string().optional(),
  IOS_APPLE_TEAM_ID: z.string().optional(),
  ANDROID_APP_SHA256_CERT_FINGERPRINTS: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

const INSECURE_DEFAULTS = new Set([
  "dev-only-change-me-session-secret-min-32-chars",
  "dev-only-change-me-otp-hmac-secret-min-32-chars",
  "dev-only-change-me-trial-secret-min-32-chars",
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
]);

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  const data = parsed.data;
  if (data.NODE_ENV === "production") {
    if (
      INSECURE_DEFAULTS.has(data.SESSION_SECRET) ||
      INSECURE_DEFAULTS.has(data.OTP_HMAC_SECRET) ||
      INSECURE_DEFAULTS.has(data.TRIAL_FINGERPRINT_SECRET) ||
      INSECURE_DEFAULTS.has(data.ENCRYPTION_MASTER_KEY_HEX)
    ) {
      throw new Error(
        "Refusing to run in production with default cryptographic secrets (SESSION_SECRET, OTP_HMAC_SECRET, TRIAL_FINGERPRINT_SECRET, ENCRYPTION_MASTER_KEY_HEX)"
      );
    }
  }
  cachedEnv = data;
  return cachedEnv;
}
