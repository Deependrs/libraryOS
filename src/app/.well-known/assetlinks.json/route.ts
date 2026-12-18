import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";

/**
 * Android App Links digital asset links manifest.
 * Configure ANDROID_APP_SHA256_CERT_FINGERPRINTS (comma-separated SHA-256 hex fingerprints) in Vercel env vars.
 */
export async function GET() {
  const raw = getEnv().ANDROID_APP_SHA256_CERT_FINGERPRINTS || "";
  const fingerprints = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const payload =
    fingerprints.length > 0
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
              namespace: "android_app",
              package_name: "in.chapteratoz.app",
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ]
      : [];

  return NextResponse.json(payload, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
