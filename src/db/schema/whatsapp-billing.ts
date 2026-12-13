import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { organizations, platformAdmins } from "./platform";
import { branches, students } from "./library";
import { whatsappAccounts, whatsappMessages } from "./automation";

export const whatsappProviderAccounts = pgTable("whatsapp_provider_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  providerType: text("provider_type").notNull(), // META_CLOUD | APPROVED_BSP
  providerName: text("provider_name").notNull(),
  accountReference: text("account_reference"),
  businessManagerId: text("business_manager_id"),
  creditLineId: text("credit_line_id"),
  apiBaseUrl: text("api_base_url"),
  credentialsEnc: text("credentials_enc"),
  webhookSecretEnc: text("webhook_secret_enc"),
  billingCurrency: text("billing_currency").notNull().default("INR"),
  monthlyBudgetMicros: bigint("monthly_budget_micros", { mode: "number" }).notNull().default(0),
  isDefault: boolean("is_default").notNull().default(false),
  status: text("status").notNull().default("UNCONFIGURED"), // UNCONFIGURED | ACTIVE | PAUSED
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  lastHealthCheckAt: timestamp("last_health_check_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappPlatformControls = pgTable("whatsapp_platform_controls", {
  id: integer("id").primaryKey().default(1),
  globalPaused: boolean("global_paused").notNull().default(false),
  pauseReason: text("pause_reason"),
  monthlyPlatformBudgetMicros: bigint("monthly_platform_budget_micros", { mode: "number" })
    .notNull()
    .default(5000000000),
  budgetCurrency: text("budget_currency").notNull().default("INR"),
  alertThresholdsPct: integer("alert_thresholds_pct").array().notNull().default([50, 80, 90, 100]),
  updatedBy: uuid("updated_by").references(() => platformAdmins.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappPlanEntitlements = pgTable("whatsapp_plan_entitlements", {
  id: uuid("id").defaultRandom().primaryKey(),
  planCode: text("plan_code").notNull().unique(), // FREE | STARTER | PROFESSIONAL | BUSINESS | ENTERPRISE
  monthlyCredits: integer("monthly_credits").notNull().default(0),
  trialCredits: integer("trial_credits").notNull().default(0),
  dailyMessageLimit: integer("daily_message_limit"),
  monthlyMessageLimit: integer("monthly_message_limit"),
  marketingEnabled: boolean("marketing_enabled").notNull().default(false),
  maxMarketingMessages: integer("max_marketing_messages"),
  maxConnectedNumbers: integer("max_connected_numbers").notNull().default(1),
  maxBranchesUsingWa: integer("max_branches_using_wa").notNull().default(1),
  overagePolicy: text("overage_policy").notNull().default("BLOCK"),
  resetPolicy: text("reset_policy").notNull().default("MONTHLY_RESET"),
  creditWeightsJson: jsonb("credit_weights_json")
    .$type<Record<"UTILITY" | "AUTHENTICATION" | "SERVICE" | "MARKETING", number>>()
    .notNull()
    .default({ UTILITY: 1, AUTHENTICATION: 1, SERVICE: 1, MARKETING: 8 }),
  updatedBy: uuid("updated_by").references(() => platformAdmins.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappRateCards = pgTable(
  "whatsapp_rate_cards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerType: text("provider_type").notNull(),
    recipientCountry: text("recipient_country").notNull().default("IN"),
    currency: text("currency").notNull().default("INR"),
    messageCategory: text("message_category").notNull(),
    rateMicros: bigint("rate_micros", { mode: "number" }).notNull(),
    providerMarkupBps: integer("provider_markup_bps").notNull().default(0),
    taxTreatment: text("tax_treatment").notNull().default("EXCLUSIVE_PER_INVOICE"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull().defaultNow(),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),
    sourceReference: text("source_reference").notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => platformAdmins.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_wa_rate_lookup").on(
      table.providerType,
      table.recipientCountry,
      table.messageCategory,
      table.effectiveFrom
    ),
  ]
);

export const tenantWhatsappWallets = pgTable("tenant_whatsapp_wallets", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .unique()
    .references(() => organizations.id, { onDelete: "cascade" }),
  periodKey: text("period_key").notNull(),
  monthlyAllowanceCredits: integer("monthly_allowance_credits").notNull().default(0),
  bonusCredits: integer("bonus_credits").notNull().default(0),
  usedCredits: integer("used_credits").notNull().default(0),
  remainingCredits: integer("remaining_credits").notNull().default(0),
  marketingUsedCount: integer("marketing_used_count").notNull().default(0),
  dailyLimitOverride: integer("daily_limit_override"),
  monthlyLimitOverride: integer("monthly_limit_override"),
  marketingEnabledOverride: boolean("marketing_enabled_override"),
  temporaryExtensionCredits: integer("temporary_extension_credits").notNull().default(0),
  temporaryExtensionUntil: timestamp("temporary_extension_until", { withTimezone: true }),
  isPaused: boolean("is_paused").notNull().default(false),
  pauseReason: text("pause_reason"),
  thresholdNotifiedJson: jsonb("threshold_notified_json").$type<Record<string, unknown>>().notNull().default({}),
  cycleStartedAt: timestamp("cycle_started_at", { withTimezone: true }).notNull().defaultNow(),
  cycleExpiresAt: timestamp("cycle_expires_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappWalletLedger = pgTable(
  "whatsapp_wallet_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => tenantWhatsappWallets.id, { onDelete: "cascade" }),
    entryType: text("entry_type").notNull(),
    creditsDelta: integer("credits_delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    periodKey: text("period_key").notNull(),
    referenceId: text("reference_id"),
    idempotencyKey: text("idempotency_key").notNull(),
    actorType: text("actor_type").notNull().default("SYSTEM"),
    actorId: uuid("actor_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_wa_wallet_ledger_org_idemp").on(table.organizationId, table.idempotencyKey),
  ]
);

export const whatsappMessageEvents = pgTable(
  "whatsapp_message_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
    whatsappMessageId: uuid("whatsapp_message_id").references(() => whatsappMessages.id, {
      onDelete: "set null",
    }),
    providerType: text("provider_type").notNull().default("META_CLOUD"),
    providerEventId: text("provider_event_id").notNull(),
    metaMessageId: text("meta_message_id"),
    eventStatus: text("event_status").notNull(),
    eventTimestamp: timestamp("event_timestamp", { withTimezone: true }),
    signatureValid: boolean("signature_valid").notNull().default(false),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown>>().notNull().default({}),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    processingError: text("processing_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_wa_msg_events_provider_id").on(table.providerType, table.providerEventId),
  ]
);

export const whatsappUsageRecords = pgTable("whatsapp_usage_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id),
  messageId: uuid("message_id")
    .notNull()
    .unique()
    .references(() => whatsappMessages.id, { onDelete: "restrict" }),
  walletLedgerId: uuid("wallet_ledger_id")
    .notNull()
    .references(() => whatsappWalletLedger.id, { onDelete: "restrict" }),
  rateCardId: uuid("rate_card_id").references(() => whatsappRateCards.id, { onDelete: "restrict" }),
  periodKey: text("period_key").notNull(),
  providerType: text("provider_type").notNull(),
  recipientCountry: text("recipient_country").notNull().default("IN"),
  messageCategory: text("message_category").notNull(),
  creditsDebited: integer("credits_debited").notNull(),
  estimatedCostMicros: bigint("estimated_cost_micros", { mode: "number" }).notNull(),
  currency: text("currency").notNull().default("INR"),
  providerBillable: boolean("provider_billable").notNull().default(true),
  pricingCategory: text("pricing_category"),
  billedAt: timestamp("billed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappMonthlyInvoices = pgTable(
  "whatsapp_monthly_invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerType: text("provider_type").notNull(),
    periodKey: text("period_key").notNull(),
    invoiceReference: text("invoice_reference").notNull(),
    currency: text("currency").notNull().default("INR"),
    providerReportedBillableCount: integer("provider_reported_billable_count").notNull().default(0),
    providerSubtotalMicros: bigint("provider_subtotal_micros", { mode: "number" }).notNull().default(0),
    providerTaxMicros: bigint("provider_tax_micros", { mode: "number" }).notNull().default(0),
    providerAdjustmentMicros: bigint("provider_adjustment_micros", { mode: "number" }).notNull().default(0),
    providerTotalMicros: bigint("provider_total_micros", { mode: "number" }).notNull().default(0),
    internalDeliveredCount: integer("internal_delivered_count").notNull().default(0),
    internalEstimatedMicros: bigint("internal_estimated_micros", { mode: "number" }).notNull().default(0),
    discrepancyCount: integer("discrepancy_count").notNull().default(0),
    discrepancyMicros: bigint("discrepancy_micros", { mode: "number" }).notNull().default(0),
    reconciliationStatus: text("reconciliation_status").notNull().default("DRAFT"),
    taxNotes: text("tax_notes"),
    lineItemsJson: jsonb("line_items_json").$type<Array<Record<string, unknown>>>().notNull().default([]),
    reconciledBy: uuid("reconciled_by").references(() => platformAdmins.id),
    reconciledAt: timestamp("reconciled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_wa_invoice_provider_period_ref").on(
      table.providerType,
      table.periodKey,
      table.invoiceReference
    ),
  ]
);

export const whatsappProviderCosts = pgTable("whatsapp_provider_costs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  usageRecordId: uuid("usage_record_id").references(() => whatsappUsageRecords.id, {
    onDelete: "restrict",
  }),
  invoiceId: uuid("invoice_id").references(() => whatsappMonthlyInvoices.id, { onDelete: "set null" }),
  periodKey: text("period_key").notNull(),
  providerType: text("provider_type").notNull(),
  currency: text("currency").notNull().default("INR"),
  estimatedCostMicros: bigint("estimated_cost_micros", { mode: "number" }).notNull().default(0),
  actualCostMicros: bigint("actual_cost_micros", { mode: "number" }),
  providerFeeMicros: bigint("provider_fee_micros", { mode: "number" }).notNull().default(0),
  taxMicros: bigint("tax_micros", { mode: "number" }).notNull().default(0),
  adjustmentMicros: bigint("adjustment_micros", { mode: "number" }).notNull().default(0),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappConsents = pgTable(
  "whatsapp_consents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    utilityOptIn: boolean("utility_opt_in").notNull().default(false),
    marketingOptIn: boolean("marketing_opt_in").notNull().default(false),
    consentSource: text("consent_source").notNull().default("REGISTRATION_FORM"),
    consentTextVersion: text("consent_text_version").notNull().default("v1.0"),
    ipAddress: text("ip_address"),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    optedOutAt: timestamp("opted_out_at", { withTimezone: true }),
    optOutReason: text("opt_out_reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_wa_consents_org_student").on(table.organizationId, table.studentId)]
);

export const whatsappAuditLogs = pgTable("whatsapp_audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "set null" }),
  actorType: text("actor_type").notNull(),
  actorId: uuid("actor_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Keep typescript type reference cleanly exported
export type WhatsappAccountRow = typeof whatsappAccounts.$inferSelect;
