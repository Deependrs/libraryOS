"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Enhances ChapterAtoZ when running inside Capacitor Android / iOS native containers:
 * - Intercepts Android hardware back button to navigate history cleanly before exiting.
 * - Routes Universal Links, Android App Links, and custom scheme deep links inside Next.js.
 * - Styles native StatusBar & dismisses SplashScreen cleanly.
 * No-ops completely in regular web browsers.
 */
export function CapacitorNativeBridge() {
  const router = useRouter();

  useEffect(() => {
    let cleanupBack: (() => void) | undefined;
    let cleanupDeepLink: (() => void) | undefined;

    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (!Capacitor.isNativePlatform()) return;

        const [{ App }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([
          import("@capacitor/app"),
          import("@capacitor/status-bar"),
          import("@capacitor/splash-screen"),
        ]);

        await StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
        if (Capacitor.getPlatform() === "android") {
          await StatusBar.setBackgroundColor({ color: "#F7F7F5" }).catch(() => undefined);
        }
        await SplashScreen.hide().catch(() => undefined);

        const backListener = await App.addListener("backButton", ({ canGoBack }) => {
          if (canGoBack && window.history.length > 1) {
            window.history.back();
          } else {
            App.exitApp();
          }
        });
        cleanupBack = () => {
          backListener.remove().catch(() => undefined);
        };

        const urlListener = await App.addListener("appUrlOpen", ({ url }) => {
          try {
            const parsed = new URL(url);
            let targetPath = "";
            if (parsed.protocol === "http:" || parsed.protocol === "https:") {
              targetPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
            } else {
              // Custom scheme e.g. in.chapteratoz.app://libraries/my-slug
              const hostPart = parsed.host ? `/${parsed.host}` : "";
              targetPath = `${hostPart}${parsed.pathname}${parsed.search}${parsed.hash}`;
            }
            if (targetPath && targetPath.startsWith("/") && !targetPath.startsWith("//")) {
              router.push(targetPath);
            }
          } catch {
            // Ignore malformed deep link URLs
          }
        });
        cleanupDeepLink = () => {
          urlListener.remove().catch(() => undefined);
        };
      } catch {
        // Safe no-op in regular browsers
      }
    })();

    return () => {
      cleanupBack?.();
      cleanupDeepLink?.();
    };
  }, [router]);

  return null;
}
