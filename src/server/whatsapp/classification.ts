export type WhatsappMessageCategory = "UTILITY" | "AUTHENTICATION" | "SERVICE" | "MARKETING";

const TEMPLATE_CATEGORY_MAP: Record<string, WhatsappMessageCategory> = {
  WELCOME_REGISTRATION: "UTILITY",
  MEMBERSHIP_ACTIVE: "UTILITY",
  MEMBERSHIP_RENEWED: "UTILITY",
  PAYMENT_RECEIPT: "UTILITY",
  CASH_VERIFIED: "UTILITY",
  ENQUIRY_FOLLOWUP: "UTILITY",
  EXPIRY_0D: "UTILITY",
  RENEWAL_1D: "UTILITY",
  RENEWAL_3D: "UTILITY",
  RENEWAL_7D: "UTILITY",
  OVERDUE_1D: "UTILITY",
  OVERDUE_3D: "UTILITY",
  OVERDUE_7D: "UTILITY",
  EXTENSION_APPROVED: "UTILITY",
  EXTENSION_DENIED: "UTILITY",
  OTP_LOGIN: "AUTHENTICATION",
  OTP_VERIFICATION: "AUTHENTICATION",
  SERVICE_REPLY: "SERVICE",
  OFFER_PROMO: "MARKETING",
  PROMO_CAMPAIGN: "MARKETING",
  MARKETING_BROADCAST: "MARKETING",
};

const PROMOTIONAL_KEYWORDS = /\b(offer|discount|promo|coupon|sale|flat\s*\d+%|limited\s*time|refer\s*and\s*earn)\b/i;

export const DEFAULT_CREDIT_WEIGHTS: Record<WhatsappMessageCategory, number> = {
  UTILITY: 1,
  AUTHENTICATION: 1,
  SERVICE: 1,
  MARKETING: 8,
};

/**
 * Resolves strict WhatsApp message category using approved template metadata + anti-misclassification guard.
 */
export function classifyWhatsappMessage(params: {
  templateKey: string;
  templateCategory?: string | null;
  explicitCategory?: WhatsappMessageCategory | null;
  previewText?: string | null;
}): WhatsappMessageCategory {
  const normalizedKey = params.templateKey.trim().toUpperCase();
  const mapped = TEMPLATE_CATEGORY_MAP[normalizedKey];
  const tplCat = params.templateCategory?.trim().toUpperCase() as WhatsappMessageCategory | undefined;
  const candidate =
    params.explicitCategory ??
    (tplCat && ["UTILITY", "AUTHENTICATION", "SERVICE", "MARKETING"].includes(tplCat)
      ? tplCat
      : undefined) ??
    mapped ??
    "UTILITY";

  // Prevent misclassifying promotional / marketing content as utility or service
  if (
    candidate !== "MARKETING" &&
    (normalizedKey.includes("PROMO") ||
      normalizedKey.includes("OFFER") ||
      normalizedKey.includes("CAMPAIGN") ||
      (params.previewText && PROMOTIONAL_KEYWORDS.test(params.previewText)))
  ) {
    return "MARKETING";
  }

  return candidate;
}

export function resolveCreditWeight(
  category: WhatsappMessageCategory,
  weightsJson?: Record<string, number> | null
): number {
  const configured = weightsJson?.[category];
  if (typeof configured === "number" && Number.isInteger(configured) && configured >= 0) {
    return configured;
  }
  return DEFAULT_CREDIT_WEIGHTS[category];
}

export function inferRecipientCountryFromE164(mobileE164: string): string {
  const cleaned = mobileE164.trim();
  if (cleaned.startsWith("+91")) return "IN";
  if (cleaned.startsWith("+971")) return "AE";
  if (cleaned.startsWith("+44")) return "GB";
  if (cleaned.startsWith("+65")) return "SG";
  if (cleaned.startsWith("+1")) return "US";
  return "IN";
}
