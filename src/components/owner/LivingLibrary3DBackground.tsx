"use client";

import dynamic from "next/dynamic";

const SculpturalAccentCanvas = dynamic(
  () =>
    import("@/components/sculptural/SculpturalAccent3D").then(
      (m) => m.SculpturalAccentCanvas
    ),
  { ssr: false }
);

/**
 * Shared ChapterAtoZ Sculptural White workspace backdrop for Owner & Staff portals.
 * Uses translucent porcelain light gradients, architectural hairline grid, and subtle shared 3D geometry.
 */
export function LivingLibrary3DBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F7F7F5]"
      aria-hidden="true"
    >
      {/* Porcelain Daylight Ambient Wash */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 60% at 15% 10%, rgba(255, 255, 255, 0.96), transparent 62%), radial-gradient(ellipse 68% 52% at 88% 16%, rgba(54, 92, 255, 0.05), transparent 58%), radial-gradient(ellipse 85% 60% at 52% 100%, rgba(232, 232, 230, 0.72), #F7F7F5 74%)",
        }}
      />

      {/* Delicate Porcelain Architectural Grid */}
      <div
        className="absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(23, 26, 35, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(23, 26, 35, 0.045) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage: "radial-gradient(ellipse at 50% 35%, black 32%, transparent 82%)",
          WebkitMaskImage: "radial-gradient(ellipse at 50% 35%, black 32%, transparent 82%)",
        }}
      />

      {/* Shared Lightweight ChapterAtoZ Sculptural 3D Scene */}
      <SculpturalAccentCanvas mode="subtle" />

      {/* Soft Porcelain Daylight Haze for High Contrast Readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(247, 247, 245, 0.16) 0%, rgba(247, 247, 245, 0.34) 65%, rgba(240, 240, 238, 0.52) 100%)",
        }}
      />
    </div>
  );
}
