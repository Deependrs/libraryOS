"use client";

import { useEffect, useState } from "react";

export const NATIVE_APP_COOKIE = "chapteratoz_app";
export const NATIVE_UA_TOKEN = "ChapterAtoZApp";

export function detectNativeAppClient(): boolean {
  if (typeof window === "undefined") return false;
  const sp = new URLSearchParams(window.location.search);
  if (sp.get("web") === "1") return false;
  if (sp.get("app") === "1") return true;
  if (window.location.pathname === "/m" || window.location.pathname.startsWith("/m/")) {
    return true;
  }
  if (document.documentElement.dataset.nativeApp === "true") return true;
  if (navigator.userAgent.includes(NATIVE_UA_TOKEN)) return true;
  if (document.cookie.split(";").some((c) => c.trim() === `${NATIVE_APP_COOKIE}=1`)) {
    return true;
  }
  const w = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (typeof w.Capacitor?.isNativePlatform === "function" && w.Capacitor.isNativePlatform()) {
    return true;
  }
  return false;
}

export function setNativeAppCookie(enabled: boolean) {
  if (typeof document === "undefined") return;
  if (enabled) {
    document.cookie = `${NATIVE_APP_COOKIE}=1; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.dataset.nativeApp = "true";
  } else {
    document.cookie = `${NATIVE_APP_COOKIE}=0; path=/; max-age=0; SameSite=Lax`;
    delete document.documentElement.dataset.nativeApp;
  }
}

/**
 * React hook returning whether the current UI is running inside the native
 * ChapterAtoZ Android/iOS app (or explicitly previewed via /m or ?app=1).
 */
export function useIsNativeApp(initialValue = false): boolean {
  const [isNative, setIsNative] = useState(initialValue);

  useEffect(() => {
    const sync = () => {
      const detected = detectNativeAppClient();
      setIsNative(detected);
    };
    sync();

    const onChange = () => sync();
    window.addEventListener("chapteratoz:native-app-ready", onChange);
    return () => {
      window.removeEventListener("chapteratoz:native-app-ready", onChange);
    };
  }, []);

  return isNative;
}
