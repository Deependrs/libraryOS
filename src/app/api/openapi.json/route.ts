import { NextResponse } from "next/server";

const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "ChapterAtoZ Libraries REST API",
    version: "1.0.0",
    description:
      "Multi-tenant SaaS API for Indian private libraries, reading rooms, study halls, and coaching libraries.",
  },
  servers: [{ url: "/" }],
  paths: {
    "/api/health": { get: { summary: "System & PostgreSQL healthcheck" } },
    "/api/auth/send-otp": { post: { summary: "Send 6-digit OTP to mobile or email" } },
    "/api/auth/verify-otp": { post: { summary: "Verify 6-digit OTP and issue proof token" } },
    "/api/auth/register": { post: { summary: "Self-service organization + owner registration (7-day trial)" } },
    "/api/auth/login": { post: { summary: "Tenant or Platform Admin login" } },
    "/api/auth/logout": { post: { summary: "Revoke current session" } },
    "/api/organizations/current": {
      get: { summary: "Get authenticated organization, subscription, and user context" },
      patch: { summary: "Update organization profile, language, or onboarding progress" },
    },
    "/api/branches": {
      get: { summary: "List authorized branches" },
      post: { summary: "Create branch (enforces max_branches quota)" },
    },
    "/api/branches/{id}": {
      patch: { summary: "Update branch details" },
      delete: { summary: "Archive branch" },
    },
    "/api/staff": {
      get: { summary: "List staff accounts and branch roles" },
      post: { summary: "Create staff account (enforces max_staff_accounts quota)" },
    },
    "/api/students": {
      get: { summary: "Search and filter students by name, code, mobile, or seat" },
      post: { summary: "Register student (enforces max_active_students quota)" },
    },
    "/api/students/{id}": {
      get: { summary: "Get student dossier, memberships, payments, and dues" },
      patch: { summary: "Update student, archive, or transfer branch" },
    },
    "/api/students/import": { post: { summary: "CSV/Excel student import preview & commit" } },
    "/api/students/export": { get: { summary: "Export students as CSV or Excel" } },
    "/api/seats": {
      get: { summary: "Get branch visual seat map & occupancy summary" },
      post: { summary: "Create seat categories or batch seats (enforces max_seats quota)" },
    },
    "/api/seats/allocate": { post: { summary: "Concurrency-safe seat allocation" } },
    "/api/seats/release": { post: { summary: "Release occupied seat" } },
    "/api/seats/transfer": { post: { summary: "Atomic seat transfer" } },
    "/api/attendance": {
      get: { summary: "List branch attendance logs" },
      post: { summary: "Check-in student" },
      patch: { summary: "Check-out student" },
    },
    "/api/membership-plans": {
      get: { summary: "List branch membership plans" },
      post: { summary: "Create configurable membership plan" },
    },
    "/api/memberships": {
      get: { summary: "List memberships & expiring renewals" },
      post: { summary: "Create membership & optional seat allocation" },
    },
    "/api/memberships/{id}/renew": { post: { summary: "Renew membership & extend seat" } },
    "/api/payments": {
      get: { summary: "List immutable payments & net collections" },
      post: { summary: "Record payment, allocate dues, and issue receipt" },
    },
    "/api/payments/{id}/refund": { post: { summary: "Issue partial or full refund reversal" } },
    "/api/payments/{id}/receipt": { get: { summary: "Fetch receipt JSON or bilingual EN/HI PDF" } },
    "/api/subscriptions/current": { get: { summary: "Get current subscription & plan catalog" } },
    "/api/subscriptions/checkout": { post: { summary: "Create Razorpay checkout order" } },
    "/api/subscriptions/cancel": { post: { summary: "Schedule subscription cancellation at period end" } },
    "/api/subscriptions/usage": { get: { summary: "Live quota usage counters" } },
    "/api/whatsapp/send": { post: { summary: "Queue & send Meta WhatsApp template message" } },
    "/api/whatsapp/messages": { get: { summary: "List WhatsApp delivery logs" } },
    "/api/whatsapp/accounts": {
      get: { summary: "List WhatsApp Business connections" },
      post: { summary: "Connect Platform-managed or BYO WABA account" },
    },
    "/api/webhooks/razorpay": { post: { summary: "Idempotent Razorpay webhook receiver" } },
    "/api/webhooks/whatsapp": {
      get: { summary: "Meta webhook verification challenge" },
      post: { summary: "Meta delivery status & STOP opt-out webhook" },
    },
    "/api/reports/branch": { get: { summary: "Branch occupancy, collections, and dues analytics" } },
    "/api/reports/organization": { get: { summary: "Consolidated multi-branch analytics" } },
    "/api/reports/export": { get: { summary: "Export financial report in CSV, XLSX, or PDF" } },
    "/api/privacy/requests": {
      get: { summary: "List DPDP privacy requests" },
      post: { summary: "Execute DPDP access export, correction, or anonymization" },
    },
    "/api/admin/organizations": { get: { summary: "Platform admin: list organizations" } },
    "/api/admin/organizations/{id}/status": { patch: { summary: "Super Admin: suspend/reactivate org" } },
    "/api/admin/plans": {
      get: { summary: "List versioned SaaS plans" },
      post: { summary: "Super Admin: publish new SaaS plan version" },
    },
    "/api/admin/analytics": { get: { summary: "Platform MRR, ARR, trial conversion & health" } },
    "/api/admin/tickets": {
      get: { summary: "List support tickets & announcements" },
      post: { summary: "Create support ticket" },
    },
  },
};

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC);
}
