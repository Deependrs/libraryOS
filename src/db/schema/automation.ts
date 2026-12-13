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
  primaryKey,
} from "drizzle-orm/pg-core";
import { organizations, platformAdmins } from "./platform";
import { branches, students } from "./library";
import { users } from "./auth";

export const whatsappAccounts = pgTable(
  "whatsapp_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    mode: text("mode").notNull(), // PLATFORM_MANAGED | BYO_WABA
    providerType: text("provider_type").notNull().default("META_CLOUD"),
    providerAccountId: uuid("provider_account_id"),
    wabaId: text("waba_id"),
    phoneNumberId: text("phone_number_id").notNull(),
    displayPhone: text("display_phone").notNull(),
    accessTokenEnc: text("access_token_enc"),
    webhookVerifyTokenHash: text("webhook_verify_token_hash"),
    status: text("status").notNull().default("ACTIVE"), // PENDING | ACTIVE | DISCONNECTED
    onboardingStatus: text("onboarding_status").notNull().default("CONNECTED"),
    onboardingStateToken: text("onboarding_state_token"),
    verifiedName: text("verified_name"),
    qualityRating: text("quality_rating"),
    platformBillingEligible: boolean("platform_billing_eligible").notNull().default(false),
    connectedAt: timestamp("connected_at", { withTimezone: true }),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_wa_org_phone").on(table.organizationId, table.phoneNumberId)]
);

export const whatsappTemplates = pgTable(
  "whatsapp_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    templateKey: text("template_key").notNull(),
    metaTemplateName: text("meta_template_name").notNull(),
    category: text("category").notNull().default("UTILITY"), // UTILITY | AUTHENTICATION | SERVICE | MARKETING
    providerTemplateId: text("provider_template_id"),
    language: text("language").notNull(), // en | hi
    bodyPreview: text("body_preview").notNull(),
    metaStatus: text("meta_status").notNull().default("APPROVED"), // PENDING | APPROVED | REJECTED
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("uq_wa_tpl_org_key_lang").on(table.organizationId, table.templateKey, table.language)]
);

export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    whatsappOptIn: boolean("whatsapp_opt_in").notNull().default(false),
    consentCapturedAt: timestamp("consent_captured_at", { withTimezone: true }),
    optedOutAt: timestamp("opted_out_at", { withTimezone: true }),
    optOutReason: text("opt_out_reason"),
    preferredLanguage: text("preferred_language").notNull().default("en"),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.studentId] })]
);

export const notificationJobs = pgTable(
  "notification_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id),
    jobType: text("job_type").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("QUEUED"), // QUEUED | PROCESSING | DISPATCHED | SKIPPED_OPTOUT | SKIPPED_QUOTA | DEAD_LETTER
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_notif_job_org_idemp").on(table.organizationId, table.idempotencyKey)]
);

export const whatsappMessages = pgTable("whatsapp_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id),
  studentId: uuid("student_id")
    .notNull()
    .references(() => students.id),
  notificationJobId: uuid("notification_job_id").references(() => notificationJobs.id),
  whatsappAccountId: uuid("whatsapp_account_id").references(() => whatsappAccounts.id, {
    onDelete: "set null",
  }),
  templateKey: text("template_key").notNull(),
  messageCategory: text("message_category").notNull().default("UTILITY"),
  providerType: text("provider_type").notNull().default("META_CLOUD"),
  recipientCountry: text("recipient_country").notNull().default("IN"),
  language: text("language").notNull(),
  recipientE164: text("recipient_e164").notNull(),
  metaMessageId: text("meta_message_id").unique(),
  deliveryStatus: text("delivery_status").notNull().default("SUBMITTED"), // QUEUED | SUBMITTED | SENT | DELIVERED | READ | FAILED
  creditsCharged: integer("credits_charged").notNull().default(0),
  walletLedgerId: uuid("wallet_ledger_id"),
  rateCardId: uuid("rate_card_id"),
  estimatedCostMicros: bigint("estimated_cost_micros", { mode: "number" }).notNull().default(0),
  currency: text("currency").notNull().default("INR"),
  billingStatus: text("billing_status").notNull().default("UNBILLED"), // UNBILLED | BILLED | WAIVED_FAILED
  providerBillable: boolean("provider_billable"),
  pricingCategory: text("pricing_category"),
  idempotencyKey: text("idempotency_key"),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const librarySettings = pgTable(
  "library_settings",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    allowNonReservedCheckin: boolean("allow_non_reserved_checkin").notNull().default(true),
    autoReleaseExpiredReservedDays: integer("auto_release_expired_reserved_days").notNull().default(3),
    reminderOffsetsDays: integer("reminder_offsets_days").array().notNull().default([3, 0]),
    postExpiryReminderDays: integer("post_expiry_reminder_days").array().notNull().default([1, 3, 7]),
    cashCollectionMethods: jsonb("cash_collection_methods")
      .$type<{ branchManager: boolean; dropBox: boolean; cashAcceptor: boolean }>()
      .notNull()
      .default({ branchManager: true, dropBox: true, cashAcceptor: false }),
    dropBoxDualVerify: boolean("drop_box_dual_verify").notNull().default(true),
    cashRequestExpiryHours: integer("cash_request_expiry_hours").notNull().default(48),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.branchId] })]
);

export const supportTickets = pgTable("support_tickets", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  createdByUserId: uuid("created_by_user_id")
    .notNull()
    .references(() => users.id),
  assignedAdminId: uuid("assigned_admin_id").references(() => platformAdmins.id),
  subject: text("subject").notNull(),
  category: text("category").notNull(), // BILLING | TECHNICAL | WHATSAPP | DATA_PRIVACY | OTHER
  priority: text("priority").notNull().default("MEDIUM"), // LOW | MEDIUM | HIGH | URGENT
  status: text("status").notNull().default("OPEN"), // OPEN | IN_PROGRESS | WAITING_CUSTOMER | RESOLVED | CLOSED
  description: text("description").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const announcements = pgTable("announcements", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  targetAudience: text("target_audience").notNull().default("ALL"), // ALL | TRIALING | PAID | FREE
  isActive: boolean("is_active").notNull().default(true),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => platformAdmins.id),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "set null" }),
    actorType: text("actor_type").notNull(), // TENANT_USER | PLATFORM_ADMIN | SYSTEM_JOB | WEBHOOK
    actorId: uuid("actor_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    ipAddress: text("ip_address"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_audit_org_time").on(table.organizationId, table.createdAt)]
);

export const dataPrivacyRequests = pgTable("data_privacy_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  studentId: uuid("student_id").references(() => students.id, { onDelete: "set null" }),
  requestType: text("request_type").notNull(), // ACCESS_EXPORT | CORRECTION | DELETION_ANONYMIZE
  status: text("status").notNull().default("REQUESTED"), // REQUESTED | IN_REVIEW | COMPLETED | REJECTED
  requestedBy: uuid("requested_by").references(() => users.id),
  resolvedBy: uuid("resolved_by").references(() => users.id),
  notes: text("notes"),
  exportObjectKey: text("export_object_key"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const backgroundJobs = pgTable(
  "background_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
    queueName: text("queue_name").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("PENDING"), // PENDING | RUNNING | COMPLETED | FAILED | DEAD_LETTER
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_bg_jobs_poll").on(table.queueName, table.status, table.runAfter)]
);
