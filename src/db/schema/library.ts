import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  doublePrecision,
  char,
  date,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { organizations } from "./platform";

export const branches = pgTable(
  "branches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    addressLine: text("address_line").notNull(),
    city: text("city").notNull(),
    state: text("state").notNull(),
    pinCode: char("pin_code", { length: 6 }).notNull(),
    contactMobileE164: text("contact_mobile_e164").notNull(),
    openingHours: jsonb("opening_hours")
      .$type<Record<string, { open: string; close: string; is24x7?: boolean; facilities?: string[] }>>()
      .notNull()
      .default({ mon_sun: { open: "06:00", close: "23:00", is24x7: false, facilities: [] } }),
    declaredCapacity: integer("declared_capacity").notNull().default(0),
    managerUserId: uuid("manager_user_id"),
    areaLandmark: text("area_landmark"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    isDefault: boolean("is_default").notNull().default(false),
    status: text("status").notNull().default("ACTIVE"), // ACTIVE | ARCHIVED
    demoEnabled: boolean("demo_enabled").notNull().default(false),
    demoIsFree: boolean("demo_is_free").notNull().default(true),
    demoFeePaise: bigint("demo_fee_paise", { mode: "number" }).notNull().default(0),
    demoDurationDays: integer("demo_duration_days").notNull().default(1),
    shiftPricing: jsonb("shift_pricing")
      .$type<Record<string, { enabled: boolean; label: string; feePaise: number }>>()
      .notNull()
      .default({
        FULL_TIME: { enabled: true, label: "Full Time", feePaise: 100000 },
        HALF_TIME: { enabled: true, label: "Half Time", feePaise: 60000 },
        MORNING: { enabled: true, label: "Morning", feePaise: 55000 },
        EVENING: { enabled: true, label: "Evening", feePaise: 55000 },
        NIGHT: { enabled: true, label: "Night", feePaise: 65000 },
      }),
    walkthroughVideoKey: text("walkthrough_video_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_branches_org_code").on(table.organizationId, table.code)]
);

export const seatCategories = pgTable(
  "seat_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isReservedType: boolean("is_reserved_type").notNull().default(true),
    attributes: jsonb("attributes").$type<Record<string, unknown>>().notNull().default({}),
    defaultMonthlyFeePaise: bigint("default_monthly_fee_paise", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_seat_cat_org_branch_name").on(table.organizationId, table.branchId, table.name)]
);

export const seats = pgTable(
  "seats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => seatCategories.id),
    seatNumber: text("seat_number").notNull(),
    floorZone: text("floor_zone").default("Main Hall"),
    gridRow: integer("grid_row"),
    gridCol: integer("grid_col"),
    status: text("status").notNull().default("AVAILABLE"), // AVAILABLE | OCCUPIED | BLOCKED | MAINTENANCE
    occupantGender: text("occupant_gender"), // BOY | GIRL | null
    videoTimestampSec: integer("video_timestamp_sec"),
    notes: text("notes"),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_seats_org_branch_number").on(table.organizationId, table.branchId, table.seatNumber),
    index("idx_seats_org_branch_status")
      .on(table.organizationId, table.branchId, table.status)
      .where(sql`${table.isArchived} = false`),
  ]
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    studentCode: text("student_code").notNull(),
    fullName: text("full_name").notNull(),
    gender: text("gender"), // BOY | GIRL | null
    mobileE164: text("mobile_e164").notNull(),
    whatsappE164: text("whatsapp_e164"),
    email: text("email"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    photoObjectKey: text("photo_object_key"),
    passwordHash: text("password_hash"),
    aadhaarLast4: char("aadhaar_last4", { length: 4 }),
    aadhaarDocKey: text("aadhaar_doc_key"),
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
    termsSnapshot: text("terms_snapshot"),
    registrationSource: text("registration_source").notNull().default("STAFF"),
    joiningDate: date("joining_date").notNull().defaultNow(),
    status: text("status").notNull().default("ACTIVE"), // ACTIVE | EXPIRED | INACTIVE | ARCHIVED
    notes: text("notes"),
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_students_org_code").on(table.organizationId, table.studentCode),
    uniqueIndex("uq_students_org_mobile_active")
      .on(table.organizationId, table.mobileE164)
      .where(sql`${table.deletedAt} IS NULL`),
    uniqueIndex("uq_students_org_email_active")
      .on(table.organizationId, sql`lower(${table.email})`)
      .where(sql`${table.deletedAt} IS NULL AND ${table.email} IS NOT NULL`),
    index("idx_students_org_branch_status")
      .on(table.organizationId, table.branchId, table.status)
      .where(sql`${table.deletedAt} IS NULL`),
  ]
);

export const membershipPlans = pgTable("membership_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id")
    .notNull()
    .references(() => branches.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  durationType: text("duration_type").notNull(), // DAILY | WEEKLY | MONTHLY | QUARTERLY | HALF_YEARLY | ANNUAL | CUSTOM_DAYS | CUSTOM_DATES
  durationDays: integer("duration_days"),
  feePaise: bigint("fee_paise", { mode: "number" }).notNull(),
  seatCategoryId: uuid("seat_category_id").references(() => seatCategories.id),
  gracePeriodDays: integer("grace_period_days").notNull().default(3),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberships = pgTable(
  "memberships",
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
    membershipPlanId: uuid("membership_plan_id").references(() => membershipPlans.id),
    planNameSnapshot: text("plan_name_snapshot").notNull(),
    selectedShift: text("selected_shift").notNull().default("FULL_TIME"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    baseFeePaise: bigint("base_fee_paise", { mode: "number" }).notNull(),
    discountPaise: bigint("discount_paise", { mode: "number" }).notNull().default(0),
    lateFeePaise: bigint("late_fee_paise", { mode: "number" }).notNull().default(0),
    netPayablePaise: bigint("net_payable_paise", { mode: "number" }).notNull(),
    amountPaidPaise: bigint("amount_paid_paise", { mode: "number" }).notNull().default(0),
    paymentStatus: text("payment_status").notNull().default("UNPAID"), // UNPAID | PARTIAL | PAID | REFUNDED
    status: text("status").notNull().default("ACTIVE"), // ACTIVE | EXPIRED | CANCELLED | TRANSFERRED
    graceUntil: date("grace_until"),
    renewedFromId: uuid("renewed_from_id"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_memberships_expiry").on(table.organizationId, table.branchId, table.endDate, table.status),
    index("idx_memberships_student").on(table.organizationId, table.studentId, table.createdAt),
  ]
);

export const seatAssignments = pgTable(
  "seat_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id),
    seatId: uuid("seat_id")
      .notNull()
      .references(() => seats.id),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id),
    membershipId: uuid("membership_id").references(() => memberships.id),
    assignmentType: text("assignment_type").notNull(), // RESERVED | NON_RESERVED
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    status: text("status").notNull().default("ACTIVE"), // ACTIVE | RELEASED | TRANSFERRED | EXPIRED
    assignedBy: uuid("assigned_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_seat_active_non_reserved")
      .on(table.seatId)
      .where(sql`${table.status} = 'ACTIVE' AND ${table.assignmentType} = 'NON_RESERVED'`),
    index("idx_seat_assignments_student").on(table.organizationId, table.studentId, table.status),
  ]
);

export const seatHolds = pgTable(
  "seat_holds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    seatId: uuid("seat_id")
      .notNull()
      .references(() => seats.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    membershipId: uuid("membership_id").references(() => memberships.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("ACTIVE"), // ACTIVE | CONVERTED | RELEASED | EXPIRED
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_active_seat_hold")
      .on(table.seatId)
      .where(sql`${table.status} = 'ACTIVE'`),
    index("idx_seat_holds_org_branch").on(table.organizationId, table.branchId, table.status, table.expiresAt),
  ]
);

export const attendance = pgTable(
  "attendance",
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
    seatId: uuid("seat_id").references(() => seats.id),
    checkInAt: timestamp("check_in_at", { withTimezone: true }).notNull().defaultNow(),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    recordedBy: uuid("recorded_by"),
    notes: text("notes"),
  },
  (table) => [index("idx_attendance_org_branch_date").on(table.organizationId, table.branchId, table.checkInAt)]
);

export const studentExtensionRequests = pgTable(
  "student_extension_requests",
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
    membershipId: uuid("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    requestType: text("request_type").notNull(), // MEMBERSHIP_EXTEND | RENEWAL_GRACE_EXTEND
    requestedDays: integer("requested_days"),
    requestedUntilDate: date("requested_until_date"),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("PENDING"), // PENDING | APPROVED | DENIED
    adminNote: text("admin_note"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_ext_req_org_status").on(table.organizationId, table.status, table.createdAt),
    index("idx_ext_req_student").on(table.organizationId, table.studentId, table.createdAt),
  ]
);

export const branchPhotos = pgTable(
  "branch_photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    category: text("category").notNull(), // EXTERIOR | READING_HALL | STUDY_ROOM | LUNCH_SPACE | OTHER
    caption: text("caption").notNull(),
    objectKey: text("object_key").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_branch_photos_branch").on(table.organizationId, table.branchId, table.sortOrder)]
);

export const libraryOffers = pgTable(
  "library_offers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    promoCode: text("promo_code"),
    discountType: text("discount_type").notNull(), // PERCENTAGE | FLAT_PAISE
    discountValue: integer("discount_value").notNull(),
    audience: text("audience").notNull().default("ALL"), // NEW_STUDENTS | EXISTING_STUDENTS | ALL
    validFrom: date("valid_from").notNull().defaultNow(),
    validUntil: date("valid_until").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_library_offers_org_active").on(
      table.organizationId,
      table.isActive,
      table.validFrom,
      table.validUntil
    ),
  ]
);

export const offerBroadcasts = pgTable("offer_broadcasts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id").references(() => branches.id, { onDelete: "cascade" }),
  offerId: uuid("offer_id")
    .notNull()
    .references(() => libraryOffers.id, { onDelete: "cascade" }),
  targetSegment: text("target_segment").notNull(), // ALL | ACTIVE | EXPIRED
  sendWhatsapp: boolean("send_whatsapp").notNull().default(false),
  totalTargeted: integer("total_targeted").notNull().default(0),
  inAppDelivered: integer("in_app_delivered").notNull().default(0),
  whatsappDispatched: integer("whatsapp_dispatched").notNull().default(0),
  whatsappSkipped: integer("whatsapp_skipped").notNull().default(0),
  sentBy: uuid("sent_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const studentOfferInbox = pgTable(
  "student_offer_inbox",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => libraryOffers.id, { onDelete: "cascade" }),
    broadcastId: uuid("broadcast_id").references(() => offerBroadcasts.id, { onDelete: "cascade" }),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_student_offer_inbox_unique").on(table.offerId, table.studentId),
    index("idx_student_offer_inbox_student").on(table.organizationId, table.studentId, table.createdAt),
  ]
);

export const demoBookings = pgTable(
  "demo_bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    bookingCode: text("booking_code").notNull(),
    fullName: text("full_name").notNull(),
    gender: text("gender"), // BOY | GIRL | null
    mobileE164: text("mobile_e164").notNull(),
    email: text("email"),
    preferredDate: date("preferred_date").notNull(),
    preferredSlot: text("preferred_slot").notNull().default("MORNING"), // MORNING | AFTERNOON | EVENING | FULL_DAY
    isFreeSnapshot: boolean("is_free_snapshot").notNull().default(true),
    feePaiseSnapshot: bigint("fee_paise_snapshot", { mode: "number" }).notNull().default(0),
    durationDaysSnapshot: integer("duration_days_snapshot").notNull().default(1),
    notes: text("notes"),
    status: text("status").notNull().default("PENDING"), // PENDING | CONFIRMED | COMPLETED | CANCELLED
    adminNote: text("admin_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_demo_bookings_org_code").on(table.organizationId, table.bookingCode),
    index("idx_demo_bookings_org_branch").on(table.organizationId, table.branchId, table.createdAt),
  ]
);

export const enquiries = pgTable(
  "enquiries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id")
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    gender: text("gender"), // BOY | GIRL | null
    mobileE164: text("mobile_e164").notNull(),
    email: text("email"),
    preferredTiming: text("preferred_timing").notNull().default("Morning"),
    preferredShift: text("preferred_shift").notNull().default("FULL_TIME"),
    seatPreference: text("seat_preference").notNull().default("NON_RESERVED"),
    visitDate: date("visit_date").notNull().defaultNow(),
    visitTime: text("visit_time").notNull(),
    membershipPlanId: uuid("membership_plan_id").references(() => membershipPlans.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("PENDING"), // PENDING | JOINED | NOT_JOINED | ARCHIVED
    notJoinedReason: text("not_joined_reason"),
    joinedStudentId: uuid("joined_student_id").references(() => students.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_enquiries_org_branch_status").on(
      table.organizationId,
      table.branchId,
      table.status,
      table.createdAt
    ),
  ]
);

export const enquiryFollowups = pgTable("enquiry_followups", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  enquiryId: uuid("enquiry_id")
    .notNull()
    .references(() => enquiries.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by"),
  note: text("note").notNull(),
  nextFollowupDate: date("next_followup_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const platformReviews = pgTable(
  "platform_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reviewerType: text("reviewer_type").notNull(), // STUDENT | OWNER
    reviewerName: text("reviewer_name").notNull(),
    libraryName: text("library_name"),
    city: text("city"),
    rating: integer("rating").notNull(),
    title: text("title"),
    comment: text("comment").notNull(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    studentId: uuid("student_id").references(() => students.id, { onDelete: "set null" }),
    userId: uuid("user_id"),
    isVerified: boolean("is_verified").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_platform_reviews_published").on(
      table.isPublished,
      table.reviewerType,
      table.createdAt
    ),
  ]
);
