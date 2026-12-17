"use client";

import dynamic from "next/dynamic";
import type { SculpturalMode } from "@/components/sculptural/SculpturalAccent3D";

const SculpturalAccentCanvas = dynamic(
  () =>
    import("@/components/sculptural/SculpturalAccent3D").then(
      (m) => m.SculpturalAccentCanvas
    ),
  { ssr: false }
);

/**
 * Shared LIBRARYOS — SCULPTURAL WHITE backdrop with bright matte porcelain radial lighting
 * and lazy-loaded Three.js sculptural geometry (rich for discovery/profile, subtle for forms/auth).
 */
export function SculpturalWhiteBackdrop({ mode = "rich" }: { mode?: SculpturalMode }) {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F7F7F5]"
      aria-hidden="true"
    >
      {/* Porcelain Studio Radial Glow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 65% at 50% 15%, #FFFFFF 0%, rgba(247, 247, 245, 0.94) 56%, #E8E8E6 100%)",
        }}
      />

      {/* Restrained Sculptural Ambient Accents + CSS Mobile Fallback */}
      <div
        className={`absolute inset-0 ${mode === "rich" ? "opacity-80 sm:opacity-45" : "opacity-60 sm:opacity-30"}`}
        style={{
          background:
            "radial-gradient(circle 280px at 14% 24%, rgba(54, 92, 255, 0.065), transparent 72%), radial-gradient(circle 260px at 88% 22%, rgba(117, 81, 232, 0.055), transparent 72%), radial-gradient(circle 240px at 82% 82%, rgba(201, 234, 69, 0.075), transparent 72%)",
        }}
      />

      {/* Live Three.js Sculptural Composition */}
      <SculpturalAccentCanvas mode={mode} />
    </div>
  );
}
