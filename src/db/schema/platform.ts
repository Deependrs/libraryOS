import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  smallint,
  char,
  varchar,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const platformAdmins = pgTable("platform_admins", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull(), // 'SUPER_ADMIN' | 'PLATFORM_SUPPORT'
  totpSecretEnc: text("totp_secret_enc"),
  isActive: boolean("is_active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  ownerName: text("owner_name").notNull(),
  ownerMobileE164: text("owner_mobile_e164").notNull(),
  ownerEmail: text("owner_email").notNull(),
  addressLine: text("address_line").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  pinCode: char("pin_code", { length: 6 }).notNull(),
  gstin: varchar("gstin", { length: 15 }),
  status: text("status").notNull().default("TRIALING"), // TRIALING | ACTIVE | SUSPENDED | ARCHIVED
  defaultLanguage: text("default_language").notNull().default("en"),
  trialEligible: boolean("trial_eligible").notNull().default(true),
  onboardingStep: smallint("onboarding_step").notNull().default(1),
  onboardingCompletedAt: timestamp("onboarding_completed_at", { withTimezone: true }),
  suspendedReason: text("suspended_reason"),
  isPublicListed: boolean("is_public_listed").notNull().default(true),
  termsAndConditions: text("terms_and_conditions")
    .notNull()
    .default(
      "1. Fees once paid are non-refundable.\n2. Membership validity dates are not extended automatically.\n3. Students may submit an extension request with a valid reason for owner approval.\n4. Maintain silence and discipline in the reading room."
    ),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const organizationSettings = pgTable("organization_settings", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  currency: text("currency").notNull().default("INR"),
  receiptPrefix: text("receipt_prefix").notNull().default("LIB"),
  receiptNextSeq: bigint("receipt_next_seq", { mode: "number" }).notNull().default(1),
  studentCodePrefix: text("student_code_prefix").notNull().default("STU"),
  studentNextSeq: bigint("student_next_seq", { mode: "number" }).notNull().default(1),
  defaultGracePeriodDays: integer("default_grace_period_days").notNull().default(3),
  privacyPolicyVersion: text("privacy_policy_version").notNull().default("v1.0"),
  dataRetentionMonths: integer("data_retention_months").notNull().default(60),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(), // FREE | STARTER | PROFESSIONAL | BUSINESS | ENTERPRISE
    version: integer("version").notNull().default(1),
    displayName: text("display_name").notNull(),
    description: text("description"),
    monthlyPricePaise: bigint("monthly_price_paise", { mode: "number" }).notNull(),
    annualPricePaise: bigint("annual_price_paise", { mode: "number" }).notNull(),
    gstRateBps: integer("gst_rate_bps").notNull().default(1800),
    trialDays: integer("trial_days").notNull().default(0),
    isPublic: boolean("is_public").notNull().default(true),
    isActiveForNew: boolean("is_active_for_new").notNull().default(true),
    razorpayMonthlyPlanId: text("razorpay_monthly_plan_id"),
    razorpayAnnualPlanId: text("razorpay_annual_plan_id"),
    createdBy: uuid("created_by").references(() => platformAdmins.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_plan_code_version").on(table.code, table.version)]
);

export const planFeatures = pgTable(
  "plan_features",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "cascade" }),
    featureKey: text("feature_key").notNull(),
    valueType: text("value_type").notNull(), // INTEGER | BOOLEAN | STRING
    intValue: integer("int_value"),
    boolValue: boolean("bool_value"),
    textValue: text("text_value"),
  },
  (table) => [uniqueIndex("uq_plan_feature_key").on(table.planId, table.featureKey)]
);

export const organizationSubscriptions = pgTable(
  "organization_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id),
    billingCycle: text("billing_cycle").notNull(), // FREE | TRIAL | MONTHLY | ANNUAL | CUSTOM
    status: text("status").notNull(), // TRIALING | ACTIVE | PAST_DUE | CANCELLED | EXPIRED
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }).notNull(),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    razorpaySubscriptionId: text("razorpay_subscription_id").unique(),
    razorpayCustomerId: text("razorpay_customer_id"),
    customLimitsJson: jsonb("custom_limits_json").$type<Record<string, number | boolean | null>>(),
    isCurrent: boolean("is_current").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_org_current_sub")
      .on(table.organizationId)
      .where(sql`${table.isCurrent} = true`),
  ]
);

export const subscriptionInvoices = pgTable("subscription_invoices", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id),
  subscriptionId: uuid("subscription_id")
    .notNull()
    .references(() => organizationSubscriptions.id),
  invoiceNumber: text("invoice_number").notNull().unique(),
  subtotalPaise: bigint("subtotal_paise", { mode: "number" }).notNull(),
  gstPaise: bigint("gst_paise", { mode: "number" }).notNull(),
  totalPaise: bigint("total_paise", { mode: "number" }).notNull(),
  status: text("status").notNull(), // DRAFT | ISSUED | PAID | FAILED | VOID | REFUNDED
  billingPeriodStart: timestamp("billing_period_start", { withTimezone: true }).notNull(),
  billingPeriodEnd: timestamp("billing_period_end", { withTimezone: true }).notNull(),
  razorpayInvoiceId: text("razorpay_invoice_id").unique(),
  dueAt: timestamp("due_at", { withTimezone: true }),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subscriptionPayments = pgTable("subscription_payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id),
  invoiceId: uuid("invoice_id")
    .notNull()
    .references(() => subscriptionInvoices.id),
  amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
  status: text("status").notNull(), // PENDING | CAPTURED | FAILED | REFUNDED
  gateway: text("gateway").notNull().default("RAZORPAY"),
  gatewayPaymentId: text("gateway_payment_id").unique(),
  gatewayOrderId: text("gateway_order_id"),
  failureReason: text("failure_reason"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subscriptionEvents = pgTable("subscription_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id),
  subscriptionId: uuid("subscription_id")
    .notNull()
    .references(() => organizationSubscriptions.id),
  eventType: text("event_type").notNull(),
  fromPlanId: uuid("from_plan_id").references(() => subscriptionPlans.id),
  toPlanId: uuid("to_plan_id").references(() => subscriptionPlans.id),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const usageCounters = pgTable(
  "usage_counters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    metricKey: text("metric_key").notNull(), // branches | seats | active_students | staff_accounts | whatsapp_sent
    periodKey: text("period_key").notNull().default("LIFETIME"),
    currentCount: integer("current_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_usage_org_metric_period").on(table.organizationId, table.metricKey, table.periodKey)]
);

export const trialHistory = pgTable(
  "trial_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "set null" }),
    mobileHmac: text("mobile_hmac").notNull(),
    emailHmac: text("email_hmac").notNull(),
    gstinHmac: text("gstin_hmac"),
    deviceIpHmac: text("device_ip_hmac"),
    trialStartedAt: timestamp("trial_started_at", { withTimezone: true }).notNull().defaultNow(),
    trialEndedAt: timestamp("trial_ended_at", { withTimezone: true }),
    outcome: text("outcome").notNull().default("ACTIVE"), // ACTIVE | CONVERTED | EXPIRED_TO_FREE
  },
  (table) => [
    index("idx_trial_history_mobile").on(table.mobileHmac),
    index("idx_trial_history_email").on(table.emailHmac),
  ]
);

export const billingWebhooks = pgTable(
  "billing_webhooks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(), // RAZORPAY | META_WHATSAPP
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    signatureValid: boolean("signature_valid").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").notNull().default("RECEIVED"), // RECEIVED | PROCESSED | FAILED | IGNORED
    errorMessage: text("error_message"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_billing_webhook_provider_event").on(table.provider, table.providerEventId)]
);

export const checkoutOrders = pgTable(
  "checkout_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(), // SUBSCRIPTION_UPGRADE | BRANCH_REGISTRATION
    planId: uuid("plan_id").references(() => subscriptionPlans.id),
    billingCycle: text("billing_cycle"),
    provider: text("provider").notNull(), // RAZORPAY | DEV_CHECKOUT
    gatewayOrderId: text("gateway_order_id").notNull().unique(),
    gatewayPaymentId: text("gateway_payment_id").unique(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    status: text("status").notNull().default("CREATED"), // CREATED | CONSUMED | EXPIRED | FAILED
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_checkout_orders_org").on(table.organizationId, table.createdAt)]
);
