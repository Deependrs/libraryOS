import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";

/**
 * Apple Universal Links association manifest.
 * Configure IOS_APPLE_TEAM_ID in Vercel env vars once Apple Developer Team ID is created.
 */
export async function GET() {
  const teamId = getEnv().IOS_APPLE_TEAM_ID?.trim();
  const appIds = teamId ? [`${teamId}.in.chapteratoz.app`] : [];

  return NextResponse.json(
    {
      applinks: {
        apps: [],
        details:
          appIds.length > 0
            ? [
                {
                  appIDs: appIds,
                  components: [
                    { "/": "/libraries/*" },
                    { "/": "/student/*" },
                    { "/": "/app/*" },
                    { "/": "/login" },
                    { "/": "/register" },
                  ],
                },
              ]
            : [],
      },
    },
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}
