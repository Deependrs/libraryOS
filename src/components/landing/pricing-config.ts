// Configurable pricing structure synchronized with active SaaS entitlements in src/db/seed.ts.
export interface PricingPlanConfig {
  id: "STARTER" | "PROFESSIONAL" | "ENTERPRISE";
  name: string;
  tagline: string;
  monthlyInr: number | null;
  annualInr: number | null;
  customLabel?: string;
  trialLabel?: string;
  highlighted?: boolean;
  ctaLabel: string;
  ctaHref: string;
  features: string[];
}

export const CONFIGURABLE_PRICING_PLANS: PricingPlanConfig[] = [
  {
    id: "STARTER",
    name: "Starter",
    tagline: "Essential tools for independent libraries getting organised.",
    monthlyInr: 999,
    annualInr: 9990,
    trialLabel: "7-Day Trial",
    highlighted: false,
    ctaLabel: "Get Started",
    ctaHref: "/register?plan=STARTER",
    features: [
      "1 Branch & up to 100 Seats",
      "Up to 80 Active Members",
      "2 Staff Accounts (Role-Isolated)",
      "Bilingual PDF Receipts & Attendance",
      "300 Configured Reminders / mo",
    ],
  },
  {
    id: "PROFESSIONAL",
    name: "Professional",
    tagline: "More capacity for libraries managing a larger student community.",
    monthlyInr: 1899,
    annualInr: 18990,
    highlighted: true,
    ctaLabel: "Start Professional",
    ctaHref: "/register?plan=PROFESSIONAL",
    features: [
      "2 Branches & up to 200 Seats",
      "Up to 180 Active Members",
      "5 Staff Accounts (Branch-Isolated)",
      "CSV / Excel Exports & Branch Analytics",
      "1,000 Configured Reminders / mo",
    ],
  },
  {
    id: "ENTERPRISE",
    name: "Enterprise",
    tagline: "Flexible capabilities for multi-branch library operations.",
    monthlyInr: null,
    annualInr: null,
    customLabel: "Custom Plan",
    highlighted: false,
    ctaLabel: "Configure Setup",
    ctaHref: "/register?plan=BUSINESS",
    features: [
      "5+ Branches & Custom Seat Quotas",
      "500+ Active Members",
      "15+ Staff Accounts & API Access",
      "Consolidated Cross-Branch Reports",
      "Dedicated Onboarding Support",
    ],
  },
];

export const PRICING_COMPARISON_ROWS = [
  { label: "Branches Included", starter: "1 Branch", pro: "2 Branches", enterprise: "5+ Custom" },
  { label: "Active Members", starter: "Up to 80", pro: "Up to 180", enterprise: "500+" },
  { label: "Staff Role Accounts", starter: "2 Accounts", pro: "5 Accounts", enterprise: "15+ Accounts" },
  { label: "Bilingual PDF Fee Receipts", starter: "Included", pro: "Included", enterprise: "Included" },
  { label: "CSV / Excel Exports & Analytics", starter: "—", pro: "Included", enterprise: "Included" },
  { label: "API Access & Custom Quotas", starter: "—", pro: "—", enterprise: "Included" },
];
