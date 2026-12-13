export interface DayOpeningHours {
  open: string;
  close: string;
  is24x7?: boolean;
}

export type OpeningHoursMap = Record<string, DayOpeningHours>;

function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? "0");
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function isBranch24x7(openingHours?: OpeningHoursMap | null): boolean {
  if (!openingHours) return false;
  const slot = openingHours.mon_sun ?? Object.values(openingHours)[0];
  return Boolean(slot?.is24x7);
}

export function formatOpeningHoursLabel(openingHours?: OpeningHoursMap | null): string {
  if (!openingHours) return "6:00 AM – 11:00 PM";
  const slot = openingHours.mon_sun ?? Object.values(openingHours)[0];
  if (!slot) return "6:00 AM – 11:00 PM";
  if (slot.is24x7) return "Open 24/7";
  return `${formatTime12h(slot.open)} – ${formatTime12h(slot.close)}`;
}
