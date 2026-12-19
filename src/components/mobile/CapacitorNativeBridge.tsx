"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppLaunch3DSplash } from "@/components/mobile/AppLaunch3DSplash";
import { setNativeAppCookie } from "@/lib/mobile-app-mode";

/**
 * Enhances ChapterAtoZ when running inside Capacitor Android / iOS native containers:
 * - Marks native app mode cookie & root attribute so app-only UI renders instead of marketing web.
 * - Redirects marketing root `/` to `/m` on first cold launch if needed.
 * - Intercepts Android hardware back button to navigate history cleanly before exiting.
 * - Routes Universal Links, Android App Links, and custom scheme deep links inside Next.js.
 * - Styles native StatusBar & dismisses SplashScreen cleanly.
 */
export function CapacitorNativeBridge() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let cleanupBack: (() => void) | undefined;
    let cleanupDeepLink: (() => void) | undefined;

    const sp = new URLSearchParams(window.location.search);
    if (sp.get("app") === "1" || navigator.userAgent.includes("ChapterAtoZApp")) {
      setNativeAppCookie(true);
      window.dispatchEvent(new Event("chapteratoz:native-app-ready"));
    } else if (sp.get("web") === "1") {
      setNativeAppCookie(false);
      window.dispatchEvent(new Event("chapteratoz:native-app-ready"));
    }

    (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (!Capacitor.isNativePlatform()) return;

        setNativeAppCookie(true);
        window.dispatchEvent(new Event("chapteratoz:native-app-ready"));

        if (pathname === "/" && sp.get("web") !== "1") {
          router.replace("/m");
        }

        const [{ App }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([
          import("@capacitor/app"),
          import("@capacitor/status-bar"),
          import("@capacitor/splash-screen"),
        ]);

        await StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
        if (Capacitor.getPlatform() === "android") {
          await StatusBar.setBackgroundColor({ color: "#F7F8FA" }).catch(() => undefined);
        }
        await SplashScreen.hide().catch(() => undefined);

        const backListener = await App.addListener("backButton", ({ canGoBack }) => {
          const isRootTab =
            window.location.pathname === "/m" ||
            window.location.pathname === "/" ||
            window.location.pathname === "/libraries";
          if (!isRootTab && canGoBack && window.history.length > 1) {
            window.history.back();
          } else if (!isRootTab) {
            router.replace("/m");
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
  }, [pathname, router]);

  return <AppLaunch3DSplash />;
}
