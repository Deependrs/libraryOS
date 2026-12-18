"use client";

import { useEffect } from "react";

/**
 * Enhances ChapterAtoZ when running inside Capacitor Android / iOS native containers:
 * - Intercepts Android hardware back button to navigate history cleanly before exiting.
 * - Styles native StatusBar & dismisses SplashScreen cleanly.
 * No-ops completely in regular web browsers.
 */
export function CapacitorNativeBridge() {
  useEffect(() => {
    let cleanup: (() => void) | undefined;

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

        const listener = await App.addListener("backButton", ({ canGoBack }) => {
          if (canGoBack && window.history.length > 1) {
            window.history.back();
          } else {
            App.exitApp();
          }
        });
        cleanup = () => {
          listener.remove().catch(() => undefined);
        };
      } catch {
        // Safe no-op in regular browsers
      }
    })();

    return () => {
      cleanup?.();
    };
  }, []);

  return null;
}
