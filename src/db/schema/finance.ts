import {
  pgTable,
  uuid,
  text,
  bigint,
  integer,
  boolean,
  date,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { organizations } from "./platform";
import { branches, students, memberships, membershipPlans, seats } from "./library";
import { users } from "./auth";

export const payments = pgTable(
  "payments",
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
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    paymentMethod: text("payment_method").notNull(), // CASH | UPI_MANUAL | BANK_TRANSFER | CARD_MANUAL | RAZORPAY | OTHER_GATEWAY
    verificationSource: text("verification_source").notNull(), // MANUAL_STAFF | GATEWAY_VERIFIED
    status: text("status").notNull(), // PENDING | COMPLETED | FAILED | PARTIALLY_REFUNDED | REFUNDED
    externalReference: text("external_reference"),
    idempotencyKey: text("idempotency_key"),
    paymentOrderId: uuid("payment_order_id"),
    cashPaymentRequestId: uuid("cash_payment_request_id"),
    gatewayName: text("gateway_name"),
    gatewayFeePaise: bigint("gateway_fee_paise", { mode: "number" }).notNull().default(0),
    gatewayGstPaise: bigint("gateway_gst_paise", { mode: "number" }).notNull().default(0),
    netSettlementPaise: bigint("net_settlement_paise", { mode: "number" }).notNull().default(0),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    recordedBy: uuid("recorded_by"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_payments_org_idempotency").on(table.organizationId, table.idempotencyKey),
    index("idx_payments_org_branch_date").on(table.organizationId, table.branchId, table.paidAt),
  ]
);

export const paymentAllocations = pgTable("payment_allocations", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  paymentId: uuid("payment_id")
    .notNull()
    .references(() => payments.id),
  membershipId: uuid("membership_id")
    .notNull()
    .references(() => memberships.id),
  allocatedPaise: bigint("allocated_paise", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const paymentTransactions = pgTable("payment_transactions", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id),
  paymentId: uuid("payment_id")
    .notNull()
    .references(() => payments.id),
  entryType: text("entry_type").notNull(), // CREDIT_COLLECTION | DEBIT_REFUND | GATEWAY_FEE
  signedAmountPaise: bigint("signed_amount_paise", { mode: "number" }).notNull(),
  gatewayName: text("gateway_name"),
  gatewayEventId: text("gateway_event_id"),
  rawMetadata: jsonb("raw_metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const refunds = pgTable("refunds", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id),
  paymentId: uuid("payment_id")
    .notNull()
    .references(() => payments.id),
  amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
  reason: text("reason").notNull(),
  gatewayRefundId: text("gateway_refund_id"),
  status: text("status").notNull().default("COMPLETED"), // PENDING | COMPLETED | FAILED
  approvedBy: uuid("approved_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const receipts = pgTable(
  "receipts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    paymentId: uuid("payment_id")
      .notNull()
      .unique()
      .references(() => payments.id),
    receiptNumber: text("receipt_number").notNull(),
    language: text("language").notNull().default("en"),
    snapshotJson: jsonb("snapshot_json").$type<Record<string, unknown>>().notNull(),
    pdfObjectKey: text("pdf_object_key"),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_receipts_org_number").on(table.organizationId, table.receiptNumber)]
);

export const paymentGatewayFeeConfigs = pgTable(
  "payment_gateway_fee_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // RAZORPAY | CASHFREE | CASH
    paymentMethod: text("payment_method").notNull().default("ALL"),
    gatewayPctBps: integer("gateway_pct_bps").notNull().default(0),
    fixedFeePaise: bigint("fixed_fee_paise", { mode: "number" }).notNull().default(0),
    gstPctBps: integer("gst_pct_bps").notNull().default(1800),
    effectiveFrom: date("effective_from").notNull().defaultNow(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_fee_configs_org_provider").on(
      table.organizationId,
      table.provider,
      table.isActive,
      table.effectiveFrom
    ),
  ]
);

export const paymentOrders = pgTable(
  "payment_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    membershipId: uuid("membership_id").references(() => memberships.id, { onDelete: "set null" }),
    membershipPlanId: uuid("membership_plan_id").references(() => membershipPlans.id, {
      onDelete: "set null",
    }),
    seatId: uuid("seat_id").references(() => seats.id, { onDelete: "set null" }),
    selectedShift: text("selected_shift"),
    promoCode: text("promo_code"),
    provider: text("provider").notNull(), // RAZORPAY | CASHFREE
    paymentMethodHint: text("payment_method_hint"),
    gatewayOrderId: text("gateway_order_id").notNull().unique(),
    gatewayPaymentId: text("gateway_payment_id"),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    discountPaise: bigint("discount_paise", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("CREATED"), // CREATED | PENDING | PAID | FAILED | EXPIRED
    failureReason: text("failure_reason"),
    paymentId: uuid("payment_id").references(() => payments.id),
    idempotencyKey: text("idempotency_key").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_payment_orders_org_idemp").on(table.organizationId, table.idempotencyKey),
    index("idx_payment_orders_org_student").on(table.organizationId, table.studentId, table.createdAt),
  ]
);

export const paymentWebhookEvents = pgTable(
  "payment_webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull(), // RAZORPAY | CASHFREE
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    signatureValid: boolean("signature_valid").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").notNull().default("RECEIVED"), // RECEIVED | PROCESSED | FAILED | IGNORED
    errorMessage: text("error_message"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_payment_webhook_provider_event").on(table.provider, table.providerEventId)]
);

export const cashPaymentRequests = pgTable(
  "cash_payment_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    membershipId: uuid("membership_id").references(() => memberships.id, { onDelete: "set null" }),
    seatId: uuid("seat_id").references(() => seats.id, { onDelete: "set null" }),
    paymentCode: text("payment_code").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    collectionMethod: text("collection_method").notNull(), // BRANCH_MANAGER | DROP_BOX | CASH_ACCEPTOR
    status: text("status").notNull().default("CASH_PENDING"), // CASH_PENDING | CASH_SUBMITTED | CASH_UNDER_VERIFICATION | CASH_SUCCESS | CASH_REJECTED | CASH_EXPIRED
    envelopeNote: text("envelope_note"),
    studentSubmittedAt: timestamp("student_submitted_at", { withTimezone: true }),
    countedAmountPaise: bigint("counted_amount_paise", { mode: "number" }),
    collectedBy: uuid("collected_by").references(() => users.id),
    collectedAt: timestamp("collected_at", { withTimezone: true }),
    verifiedBy: uuid("verified_by").references(() => users.id),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    paymentId: uuid("payment_id").references(() => payments.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_cash_requests_org_code").on(table.organizationId, table.paymentCode),
    index("idx_cash_requests_org_branch_status").on(
      table.organizationId,
      table.branchId,
      table.status,
      table.createdAt
    ),
  ]
);

export const cashCollections = pgTable("cash_collections", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "cascade" }),
  cashPaymentRequestId: uuid("cash_payment_request_id")
    .notNull()
    .unique()
    .references(() => cashPaymentRequests.id, { onDelete: "restrict" }),
  paymentId: uuid("payment_id")
    .notNull()
    .unique()
    .references(() => payments.id, { onDelete: "restrict" }),
  actualCountedPaise: bigint("actual_counted_paise", { mode: "number" }).notNull(),
  collectionMethod: text("collection_method").notNull(),
  collectedBy: uuid("collected_by")
    .notNull()
    .references(() => users.id),
  verifiedBy: uuid("verified_by").references(() => users.id),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cashReconciliations = pgTable("cash_reconciliations", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "cascade" }),
  reconciliationDate: date("reconciliation_date").notNull().defaultNow(),
  expectedPaise: bigint("expected_paise", { mode: "number" }).notNull(),
  countedPaise: bigint("counted_paise", { mode: "number" }).notNull(),
  variancePaise: bigint("variance_paise", { mode: "number" }).notNull(),
  reconciledBy: uuid("reconciled_by")
    .notNull()
    .references(() => users.id),
  verifiedBy: uuid("verified_by").references(() => users.id),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
