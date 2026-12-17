"use client";

import {
  AirVent,
  BatteryCharging,
  BookOpen,
  Car,
  Cctv,
  Droplets,
  LampDesk,
  Lock,
  VolumeX,
  Wifi,
} from "lucide-react";
import {
  getFacilityMeta,
  LIBRARY_FACILITIES,
  type FacilityCode,
} from "@/lib/facilities";

function FacilityIcon({ code, className }: { code: string; className?: string }) {
  switch (code.toUpperCase()) {
    case "AC":
      return <AirVent className={className} />;
    case "CAMERA":
      return <Cctv className={className} />;
    case "WIFI":
      return <Wifi className={className} />;
    case "BOOKS":
      return <BookOpen className={className} />;
    case "RO_WATER":
      return <Droplets className={className} />;
    case "POWER_BACKUP":
      return <BatteryCharging className={className} />;
    case "LOCKER":
      return <Lock className={className} />;
    case "PARKING":
      return <Car className={className} />;
    case "DESK_LAMP":
      return <LampDesk className={className} />;
    case "SILENT_HALL":
      return <VolumeX className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

export function FacilitySelector({
  value,
  onChange,
  variant = "sculptural",
}: {
  value: FacilityCode[];
  onChange: (next: FacilityCode[]) => void;
  variant?: "sculptural" | "classic";
}) {
  function toggle(code: FacilityCode) {
    if (value.includes(code)) {
      onChange(value.filter((c) => c !== code));
    } else {
      onChange([...value, code]);
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-[#171A23]">
            Library Features &amp; Facilities (Shown on Student Cards)
          </span>
          <p className="text-[11px] text-[#646A75]">
            Tap icons to highlight available amenities like AC, CCTV Camera, WiFi, Books &amp; more.
          </p>
        </div>
        <span className="rounded-full border border-[#E5E5E2] bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#365CFF]">
          {value.length} selected
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {LIBRARY_FACILITIES.map((item) => {
          const active = value.includes(item.code);
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => toggle(item.code)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "border-[#365CFF] bg-[#365CFF] text-white shadow-2xs"
                  : variant === "classic"
                    ? "border-slate-300 bg-white text-slate-700 hover:border-[#365CFF]"
                    : "border-[#E5E5E2] bg-white text-[#171A23] hover:border-[#365CFF]"
              }`}
            >
              <FacilityIcon
                code={item.code}
                className={`h-3.5 w-3.5 shrink-0 ${active ? "text-white" : "text-[#365CFF]"}`}
              />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FacilityBadges({
  facilities,
  maxVisible = 5,
}: {
  facilities?: string[] | null;
  maxVisible?: number;
}) {
  if (!facilities || facilities.length === 0) return null;
  const shown = facilities.slice(0, maxVisible);
  const extra = facilities.length - shown.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((code) => {
        const meta = getFacilityMeta(code);
        return (
          <span
            key={code}
            title={meta.label}
            className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-2.5 py-0.5 text-[10px] font-bold text-[#171A23]"
          >
            <FacilityIcon code={meta.code} className="h-3 w-3 shrink-0 text-[#365CFF]" />
            <span>{meta.shortLabel}</span>
          </span>
        );
      })}
      {extra > 0 && (
        <span className="inline-flex items-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-bold text-[#646A75]">
          +{extra} more
        </span>
      )}
    </div>
  );
}
