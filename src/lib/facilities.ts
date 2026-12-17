import type { OpeningHoursMap } from "@/lib/timing";

export type FacilityCode =
  | "AC"
  | "CAMERA"
  | "WIFI"
  | "BOOKS"
  | "RO_WATER"
  | "POWER_BACKUP"
  | "LOCKER"
  | "PARKING"
  | "DESK_LAMP"
  | "SILENT_HALL";

export interface FacilityOption {
  code: FacilityCode;
  label: string;
  shortLabel: string;
}

export const LIBRARY_FACILITIES: FacilityOption[] = [
  { code: "AC", label: "Air Conditioned (AC)", shortLabel: "AC" },
  { code: "CAMERA", label: "CCTV Camera", shortLabel: "Camera" },
  { code: "WIFI", label: "High-Speed WiFi", shortLabel: "WiFi" },
  { code: "BOOKS", label: "Study Books & Shelf", shortLabel: "Books" },
  { code: "RO_WATER", label: "RO Drinking Water", shortLabel: "RO Water" },
  { code: "POWER_BACKUP", label: "Power Backup", shortLabel: "Backup" },
  { code: "LOCKER", label: "Personal Locker", shortLabel: "Locker" },
  { code: "PARKING", label: "Bike / Parking", shortLabel: "Parking" },
  { code: "DESK_LAMP", label: "Desk Lamp & Plug", shortLabel: "Desk Plug" },
  { code: "SILENT_HALL", label: "Silent Study Hall", shortLabel: "Silent Hall" },
];

const KNOWN_CODES = new Set<string>(LIBRARY_FACILITIES.map((f) => f.code));

export function normalizeFacilities(raw?: unknown): FacilityCode[] {
  if (!Array.isArray(raw)) return [];
  const out: FacilityCode[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const upper = item.trim().toUpperCase();
    if (KNOWN_CODES.has(upper) && !out.includes(upper as FacilityCode)) {
      out.push(upper as FacilityCode);
    }
  }
  return out;
}

export function extractBranchFacilities(openingHours?: OpeningHoursMap | null): FacilityCode[] {
  if (!openingHours) return [];
  const slot = openingHours.mon_sun ?? Object.values(openingHours)[0];
  return normalizeFacilities(slot?.facilities);
}

export function getFacilityMeta(code: string): FacilityOption {
  const upper = code.toUpperCase();
  return (
    LIBRARY_FACILITIES.find((f) => f.code === upper) ?? {
      code: "BOOKS",
      label: code,
      shortLabel: code,
    }
  );
}
