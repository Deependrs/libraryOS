import { cookies, headers } from "next/headers";

export async function isNativeAppRequest(
  searchParams?: Record<string, string | string[] | undefined>
): Promise<boolean> {
  const webOverride = searchParams?.web;
  if (webOverride === "1") return false;

  const appOverride = searchParams?.app;
  if (appOverride === "1") return true;

  const h = await headers();
  const ua = h.get("user-agent") || "";
  if (ua.includes("ChapterAtoZApp")) {
    return true;
  }

  const c = await cookies();
  if (c.get("chapteratoz_app")?.value === "1") {
    return true;
  }

  return false;
}
