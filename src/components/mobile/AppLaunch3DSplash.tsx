"use client";

import { useEffect, useState } from "react";
import { detectNativeAppClient } from "@/lib/mobile-app-mode";

const LAUNCH_DONE_KEY = "chapteratoz_launch_3d_done";

export function AppLaunch3DSplash() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!detectNativeAppClient()) return;

    try {
      if (window.sessionStorage.getItem(LAUNCH_DONE_KEY) === "1") {
        window.dispatchEvent(new Event("chapteratoz:launch-done"));
        return;
      }
      window.sessionStorage.setItem(LAUNCH_DONE_KEY, "1");
    } catch {
      // Proceed even if sessionStorage is restricted
    }

    setVisible(true);

    const fadeTimer = window.setTimeout(() => setFading(true), 1650);
    const hideTimer = window.setTimeout(() => {
      setVisible(false);
      window.dispatchEvent(new Event("chapteratoz:launch-done"));
    }, 2050);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-label="ChapterAtoZ starting"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F7F8FA] transition-opacity duration-400 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="relative flex flex-col items-center">
        {/* 3D Perspective Stage */}
        <div className="ca-3d-stage">
          <div className="ca-3d-coin">
            {/* Front Face */}
            <div className="ca-3d-face ca-3d-front flex items-center justify-center rounded-[2rem] border border-[#E6E9F0] bg-white p-4 shadow-[0_24px_48px_-14px_rgba(54,92,255,0.34)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/chapteratoz/icon-only.svg"
                alt="ChapterAtoZ 3D Logo"
                width={84}
                height={84}
                className="h-20 w-20"
              />
            </div>

            {/* Depth Mid Layer */}
            <div
              className="ca-3d-face ca-3d-mid rounded-[2rem] bg-gradient-to-tr from-[#202B50] via-[#365CFF] to-[#7551E8]"
              aria-hidden="true"
            />

            {/* Back Face */}
            <div
              className="ca-3d-face ca-3d-back flex items-center justify-center rounded-[2rem] border border-[#365CFF]/30 bg-gradient-to-br from-[#202B50] to-[#365CFF] p-4 shadow-xl"
              aria-hidden="true"
            >
              <span className="font-extrabold text-xl tracking-tight text-white">A–Z</span>
            </div>
          </div>
        </div>

        {/* Dynamic Shadow Beneath 3D Rotating Coin */}
        <div className="ca-3d-shadow mt-4 h-3 w-20 rounded-full bg-[#202B50]/15 blur-sm" aria-hidden="true" />

        {/* Brand Wordmark */}
        <div className="mt-6 text-center space-y-1.5">
          <div className="text-2xl font-extrabold tracking-tight text-[#202B50]">
            Chapter<span className="text-[#365CFF]">AtoZ</span>
          </div>
          <div className="inline-flex items-center rounded-full border border-[#E6E9F0] bg-white px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#6B7280] shadow-2xs">
            LEARN • PRACTICE • GROW
          </div>
        </div>
      </div>
    </div>
  );
}
