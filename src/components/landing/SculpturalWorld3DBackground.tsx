"use client";

import dynamic from "next/dynamic";

const SculpturalWorld3DScene = dynamic(
  () => import("@/components/landing/SculpturalWorld3DScene").then((m) => m.SculpturalWorld3DScene),
  { ssr: false }
);

/**
 * Bright studio white sculptural 3D world with matte gallery fallback
 * for mobile (<640px), low-power CPUs, reduced motion, or non-WebGL browsers.
 */
export function SculpturalWorld3DBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F7F7F5]"
      aria-hidden="true"
    >
      {/* Bright White & Soft Grey Studio Lighting Base */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 60% at 50% 18%, #FFFFFF 0%, rgba(247, 247, 245, 0.92) 55%, #E8E8E6 100%)",
        }}
      />

      {/* Restrained Sculptural Ambient Accents (fallback / subtle studio wash) */}
      <div
        className="absolute inset-0 opacity-65 sm:opacity-35"
        style={{
          background:
            "radial-gradient(circle 280px at 14% 24%, rgba(54, 92, 255, 0.06), transparent 70%), radial-gradient(circle 260px at 88% 22%, rgba(117, 81, 232, 0.05), transparent 70%), radial-gradient(circle 240px at 80% 78%, rgba(201, 234, 69, 0.07), transparent 70%)",
        }}
      />

      {/* Live Lazy-Loaded Three.js Sculptural Gallery */}
      <SculpturalWorld3DScene />
    </div>
  );
}
