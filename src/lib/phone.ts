/**
 * Normalizes Indian (+91) and international phone numbers into E.164 format.
 * Examples:
 *  "9876543210"      -> "+919876543210"
 *  "098765 43210"    -> "+919876543210"
 *  "+91-98765-43210" -> "+919876543210"
 *  "+44 7911 123456" -> "+447911123456"
 */
export function normalizePhoneE164(raw: string): string {
  const trimmed = raw.trim().replace(/[\s\-().]/g, "");
  if (!trimmed) throw new Error("Phone number is required");

  // Explicit international format
  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1);
    if (!/^[1-9]\d{6,14}$/.test(digits)) {
      throw new Error("Invalid international phone number");
    }
    return `+${digits}`;
  }

  // Indian 10-digit mobile starting with 6-9
  if (/^[6-9]\d{9}$/.test(trimmed)) {
    return `+91${trimmed}`;
  }

  // Indian with leading 0 (11 digits)
  if (/^0[6-9]\d{9}$/.test(trimmed)) {
    return `+91${trimmed.slice(1)}`;
  }

  // Indian with 91 prefix without +
  if (/^91[6-9]\d{9}$/.test(trimmed)) {
    return `+${trimmed}`;
  }

  throw new Error("Invalid mobile number; enter 10-digit Indian mobile or +<country><number>");
}

export function formatINR(paise: number, locale: "en" | "hi" = "en"): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatISTDate(date: Date | string, locale: "en" | "hi" = "en"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}
