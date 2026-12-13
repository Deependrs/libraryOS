export type ShiftCode = "FULL_TIME" | "HALF_TIME" | "MORNING" | "EVENING" | "NIGHT";

export interface ShiftOptionConfig {
  enabled: boolean;
  label: string;
  feePaise: number;
}

export type ShiftPricingMap = Record<ShiftCode, ShiftOptionConfig>;

export const SHIFT_ORDER: ShiftCode[] = [
  "FULL_TIME",
  "HALF_TIME",
  "MORNING",
  "EVENING",
  "NIGHT",
];

export const DEFAULT_SHIFT_PRICING: ShiftPricingMap = {
  FULL_TIME: { enabled: true, label: "Full Time", feePaise: 100000 },
  HALF_TIME: { enabled: true, label: "Half Time", feePaise: 60000 },
  MORNING: { enabled: true, label: "Morning", feePaise: 55000 },
  EVENING: { enabled: true, label: "Evening", feePaise: 55000 },
  NIGHT: { enabled: true, label: "Night", feePaise: 65000 },
};

export function normalizeShiftPricing(raw?: Partial<ShiftPricingMap> | null): ShiftPricingMap {
  return {
    FULL_TIME: {
      enabled: raw?.FULL_TIME?.enabled ?? DEFAULT_SHIFT_PRICING.FULL_TIME.enabled,
      label: raw?.FULL_TIME?.label || DEFAULT_SHIFT_PRICING.FULL_TIME.label,
      feePaise: Number(raw?.FULL_TIME?.feePaise ?? DEFAULT_SHIFT_PRICING.FULL_TIME.feePaise),
    },
    HALF_TIME: {
      enabled: raw?.HALF_TIME?.enabled ?? DEFAULT_SHIFT_PRICING.HALF_TIME.enabled,
      label: raw?.HALF_TIME?.label || DEFAULT_SHIFT_PRICING.HALF_TIME.label,
      feePaise: Number(raw?.HALF_TIME?.feePaise ?? DEFAULT_SHIFT_PRICING.HALF_TIME.feePaise),
    },
    MORNING: {
      enabled: raw?.MORNING?.enabled ?? DEFAULT_SHIFT_PRICING.MORNING.enabled,
      label: raw?.MORNING?.label || DEFAULT_SHIFT_PRICING.MORNING.label,
      feePaise: Number(raw?.MORNING?.feePaise ?? DEFAULT_SHIFT_PRICING.MORNING.feePaise),
    },
    EVENING: {
      enabled: raw?.EVENING?.enabled ?? DEFAULT_SHIFT_PRICING.EVENING.enabled,
      label: raw?.EVENING?.label || DEFAULT_SHIFT_PRICING.EVENING.label,
      feePaise: Number(raw?.EVENING?.feePaise ?? DEFAULT_SHIFT_PRICING.EVENING.feePaise),
    },
    NIGHT: {
      enabled: raw?.NIGHT?.enabled ?? DEFAULT_SHIFT_PRICING.NIGHT.enabled,
      label: raw?.NIGHT?.label || DEFAULT_SHIFT_PRICING.NIGHT.label,
      feePaise: Number(raw?.NIGHT?.feePaise ?? DEFAULT_SHIFT_PRICING.NIGHT.feePaise),
    },
  };
}

export function getEnabledShiftOptions(raw?: Partial<ShiftPricingMap> | null) {
  const map = normalizeShiftPricing(raw);
  return SHIFT_ORDER.filter((code) => map[code].enabled).map((code) => ({
    code,
    ...map[code],
  }));
}

export function formatShiftLabel(code?: string | null): string {
  if (!code) return "Full Time";
  const upper = code.toUpperCase() as ShiftCode;
  if (upper in DEFAULT_SHIFT_PRICING) {
    return DEFAULT_SHIFT_PRICING[upper].label;
  }
  return code;
}
