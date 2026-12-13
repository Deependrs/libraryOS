# LibraryOS India — API Security Audit & Endpoint Inventory

**Total Route Files Audited:** **94** files under `src/app/api/**/route.ts` (static read-only inspection)

---

## 1. Cross-Cutting API Security Posture

| Control | Status | Findings |
|---|---|---|
| **Global / Route Rate Limiting** | **Missing (`F-018`)** | Zero IP/account rate limiting on all 94 endpoints (`REDIS_URL` unused). Only `issueOtp()` has a 30s per-`(target, purpose)` DB cooldown. |
| **Middleware / Security Headers / CORS / CSRF** | **Missing (`F-019`)** | No `src/middleware.ts`; no `headers()` in `next.config.ts`; no CSRF tokens or `Origin`/`Referer` checks on state-changing routes (relies solely on `SameSite=lax`). |
| **Input Validation** | **Mostly Zod, Gaps Found (`F-034`, `F-028`, `F-022`)** | Most JSON routes use `zod`. Query/path UUIDs (`branchId`, `id`, `photoId`, `enquiryId`) and `register-student` `formData()` fields lack strict UUID/schema validation (causing unhandled 500s on invalid UUIDs). `gstin` lacks regex. |
| **Error Leakage** | **Medium (`F-023`)** | `fail()` in `src/lib/api-response.ts:91` exposes raw `error.message` on unhandled 500s; `/api/health` leaks `dbUser` and DB error message. |
| **File Uploads & Downloads** | **High/Medium (`F-015`, `F-022`)** | Client `file.type` checked without magic bytes; `students/import` has no byte limit; `branch-video.ts` buffers 50 MB in RAM; inline PDFs lack `X-Content-Type-Options: nosniff`. |
| **Spreadsheet Formula Injection** | **Medium (`F-020`)** | `students/export` & `reports/export` write raw user fields starting with `=`, `+`, `-`, `@`, `\t`, `\r` into CSV & XLSX. |
| **SSRF / XSS / CDN** | **Medium (`F-022`, `F-019`)** | `admin/whatsapp/providers` allows internal/HTTP `apiBaseUrl` (SSRF); `LibraryQrCard` uses unescaped `document.write` (DOM XSS); `/api/docs` loads unpinned `unpkg.com` without SRI. |

---

## 2. Complete 94-Endpoint Inventory & Guard Verification

### A. Platform Admin (`src/app/api/admin/*` — 11 routes)
- `GET /api/admin/analytics` (`requirePlatformAdminContext(false)`) — Bounded `.limit()`.
- `GET /api/admin/organizations` (`requirePlatformAdminContext(false)`) — Bounded `.limit()`.
- `PATCH /api/admin/organizations/[id]/status` (`requirePlatformAdminContext(true)`) — Zod validated.
- `GET/POST /api/admin/plans` (`false` / `true`) — Zod validated.
- `GET/POST /api/admin/tickets` (Dual: `requirePlatformAdminContext(false)` for `?scope=admin` OR `requireTenantContext({ allowSuspended: true })`) — Clean separation.
- `GET/PATCH /api/admin/whatsapp/entitlements` (`false` / `true`) — Zod validated.
- `GET /api/admin/whatsapp/overview` (`requirePlatformAdminContext(false)`) — Bounded `.limit()`.
- `GET/POST/PATCH /api/admin/whatsapp/providers` (`false` / `true`) — **Gap (`F-022`):** `apiBaseUrl` allows non-HTTPS / private IPs (SSRF).
- `GET/POST /api/admin/whatsapp/rate-cards` (`false` / `true`) — Zod validated.
- `GET/POST /api/admin/whatsapp/reconciliation` (`false` / `true`) — Zod validated.
- `POST /api/admin/whatsapp/tenants/[orgId]/adjust` (`requirePlatformAdminContext(true)`) — See `F-016` wallet pause/clawback issue.

### B. Auth, Locale, Docs, Health, Org & Privacy (`11 routes`)
- `POST /api/auth/login` (Public) — **Gaps (`F-018`, `F-033`):** No rate limit, timing oracle, multi-org metadata oracle, `otpProof` replayable 15m.
- `POST /api/auth/logout` (Session cookie) — Revokes all 3 session cookies cleanly.
- `POST /api/auth/register` (Public) — **Gaps (`F-014`, `F-018`):** Trial eligibility TOCTOU, ignores IP fingerprint, `expectedSeats` bypasses `max_seats`.
- `POST /api/auth/send-otp` (Public) — **Gaps (`F-006`, `F-018`):** Only `console` implemented, no IP limit, resets 5-attempt budget every 30s.
- `POST /api/auth/verify-otp` (Public) — **Gap (`F-018`):** No IP rate limit, returns 15m reusable proof.
- `POST /api/locale` (Public) — Sets `libraryos_locale` cookie.
- `GET /api/docs` (Public) — **Gap (`F-019`):** Unpinned `unpkg.com` Swagger UI without SRI.
- `GET /api/openapi.json` (Public) — Exposes full API spec publicly.
- `GET /api/health` (Public) — **Gap (`F-023`):** Leaks `dbUser` and raw error string; spawns unpooled DB client.
- `GET/PATCH /api/organizations/current` (`requireTenantContext({ allowSuspended: true })`, conditional `org:settings`) — **Gaps (`F-008`, `F-028`):** Uses `getAdminDb()`, weak `gstin`, exposes owner PII on `GET`.
- `GET/POST /api/privacy/requests` (`privacy:manage`) — **Gap (`F-015`):** `DELETION_ANONYMIZE` retains Aadhaar key/last4/passwordHash and fails to delete storage blobs; `ACCESS_EXPORT` exposes `passwordHash`.

### C. Branches, Staff, Seats, Attendance, Memberships & Offers (`20 routes`)
- `GET/POST /api/branches` (`branches:read` / `branches:write + isOrgOwner`) — **Gaps (`F-003`, `F-029`):** Razorpay payment order/amount/replay unverified; `managerUserId` unvalidated.
- `POST /api/branches/checkout` (`branches:write + isOrgOwner`) — **Gap (`F-014`):** Checks `branches` quota but omits `seats` quota before charging.
- `PATCH/DELETE /api/branches/[id]` (`branches:write` / `branches:archive`, `branchId`) — **Gap (`F-014`, `F-029`):** Capacity edit & branch delete drift `seats` counter.
- `GET/POST/DELETE /api/branches/[id]/photos` (`branches:read` / `branches:write`, `branchId`) — Client MIME check only (`F-015`).
- `GET/PATCH /api/branches/[id]/settings` (`branches:read` / `branches:write`, `branchId`) — Clean auth/scoping.
- `POST/DELETE /api/branches/[id]/video` (`seats:write`, `branchId`) — Buffers 50 MB in RAM; client MIME check only (`F-015`).
- `GET/POST /api/staff` — **P1 Gap (`F-009`):** `GET` has NO permission/owner check (leaks staff emails/phones to any staff). `POST` clean (`staff:manage + isOrgOwner`).
- `PATCH/DELETE /api/staff/[id]` (`staff:manage + isOrgOwner`) — **P1 Gap (`F-015`):** `DELETE` misses 9 FK tables and fails on active staff; deletes `sessions` without `organizationId`.
- `GET/POST /api/seats` (`seats:read` / `seats:write`, `branchId`) — **Gap (`F-013`):** `GET` returns duplicate rows if expired `ACTIVE` assignment + new assignment exist.
- `PATCH /api/seats/[id]` (`seats:write + isOrgOwner`) — **Gap (`F-013`):** Allows setting `OCCUPIED` seat back to `AVAILABLE` leaving orphan assignment.
- `POST /api/seats/allocate` (`seats:allocate`, `branchId`) — Rejects `NON_RESERVED` (`F-013`).
- `POST /api/seats/release` (`seats:allocate`, `branchId`) — **P1 Gap (`F-010`):** Missing `eq(seats.branchId, body.branchId)`.
- `POST /api/seats/transfer` (`seats:allocate`, `branchId`) — **P1 Gap (`F-010`, `F-013`):** No `fromSeatId` ownership/branch check, deadlock risk, omits `startsAt`.
- `GET/POST/PATCH /api/attendance` (`seats:read` / `attendance:write`, `branchId`) — **P1 Gaps (`F-010`, `F-013`):** `PATCH` missing `branchId` filter and defaults `releaseSeat: true` (destroys reserved seats!); `POST` skips `student.branchId` check without `seatId`.
- `GET/POST /api/membership-plans` (`requireTenantContext`) — **Gap (`F-009`):** `GET` leaks cross-branch plans if `?branchId=` omitted; `POST` doesn't check `seatCategoryId` ownership.
- `GET/POST /api/memberships` (`memberships:read` / `requireTenantContext`) — **P1 Gap (`F-009`, `F-013`):** `GET` bypasses branch filter when `allowedBranchIds.length === 0`; `POST` drops `selectedShift` and omits branch match on plan/student/enquiry.
- `PATCH /api/memberships/[id]` (`memberships:write + isOrgOwner`) — **Gap (`F-013`):** `CANCEL` leaves seat occupied; `EXTEND` skips `seat_assignments.endsAt`.
- `POST /api/memberships/[id]/renew` (`memberships:write + isOrgOwner`) — **Gap (`F-013`):** Drops `selectedShift`, omits `23P01` catch, UTC date drift.
- `GET/POST/PATCH /api/offers` (`memberships:read` / `memberships:write + isOrgOwner`) — **Gap (`F-009`):** `GET` returns all branches' offers without `allowedBranchIds` filtering.
- `POST /api/offers/[id]/broadcast` (`requireTenantContext + isOrgOwner`) — **Gap (`F-025`):** N+1 inbox inserts + synchronous WhatsApp HTTP loop.

### D. Students, Finance, Cash, Enquiries, Demos, Extensions & Reports (`22 routes`)
- `GET/POST /api/students` (`students:read` / `students:write`, `branchId`) — `POST` omits `notificationPreferences` vs `whatsappConsents` sync (`F-016`).
- `GET/PATCH /api/students/[id]` (`students:read` / `students:write` + branch check) — **Gaps (`F-014`, `F-016`):** `PATCH` lacks `FOR UPDATE` & `isNull(deletedAt)`; consent desync.
- `GET /api/students/[id]/documents` (`students:read` + branch check OR `requireStudentContext` self) — **Gap (`F-015`):** Lacks `X-Content-Type-Options: nosniff`, UUID check, audit log.
- `POST /api/students/[id]/vacate` (`students:write` + branch check) — **Gap (`F-013`):** Lacks `FOR UPDATE`, leaves future `PAID` memberships active and open payment orders able to re-activate.
- `POST /api/students/import` (`students:import`) — **Gap (`F-022`):** Unbounded upload size; 4,000 sequential queries.
- `GET /api/students/export` (`reports:export + isOrgOwner`) — **Gap (`F-020`):** Formula injection; unvalidated `branchId`.
- `GET/POST /api/payments` (`payments:read` / `payments:write`, `branchId`) — **P1 Gaps (`F-005`, `F-010`, `F-011`):** Accepts fake `GATEWAY_VERIFIED` references; cross-branch student settlement; `'CASHFREE'` crashes DB CHECK.
- `GET /api/payments/[id]/receipt` (`payments:read` + branch check) — Omits refund status (`F-039`).
- `POST /api/payments/[id]/refund` (`payments:refund` + branch check) — **P1 Gap (`F-012`):** Double-refund race, no gateway API call, no membership/seat reversion.
- `GET /api/finance/dashboard` (`payments:read` + branch filter) — **Gap (`F-021`):** `.limit(300/150/100)` truncates sums; omits payment status / branch refund math.
- `GET/POST /api/finance/fee-configs` (`payments:read` / `payments:write`) — **P1 Gap (`F-010`):** Branch staff can overwrite org-wide gateway fees.
- `GET/POST /api/cash-requests` (`payments:read` / `payments:write`, `branchId`) — **Gap (`F-009`, `F-021`):** `cashReconciliations` omits non-owner `allowedBranchIds`; `.limit(200)`.
- `PATCH /api/cash-requests/[id]` (`payments:write` + branch check) — **P1 Gap (`F-011`):** Bypasses dual verification via direct `CONFIRM_CASH_RECEIVED` on `CASH_PENDING`; skips expiry & `FOR UPDATE`.
- `GET /api/extension-requests` (`memberships:read` + branch filter) — Clean scoping.
- `PATCH /api/extension-requests/[id]` (`memberships:write` + branch check) — **Gap (`F-013`):** Lacks `FOR UPDATE`, `targetEnd >= endDate` validation, and `23P01` handling.
- `GET /api/demo-bookings` & `PATCH /api/demo-bookings/[id]` (`branches:read` / `branches:write` + branch check) — Clean scoping.
- `GET /api/enquiries` & `PATCH /api/enquiries/[id]` (`students:read` / `students:write` + branch check) — Clean scoping.
- `GET /api/reports/branch` (`reports:branch`, `branchId`) — Missing UUID check & UTC date (`F-023`, `F-034`).
- `GET /api/reports/organization` (`reports:org`) — Clean owner gate + feature flag.
- `GET /api/reports/export` (`reports:export + isOrgOwner`) — **Gap (`F-020`):** Formula injection, `.limit(1000)` / `.slice(0,100)` truncation, unvalidated `branchId`.

### E. Subscriptions, Webhooks, WhatsApp, Public & Student Portal (`30 routes`)
- `GET /api/subscriptions/{current,usage}` (`billing:read`) & `POST /api/subscriptions/checkout` (`billing:manage + isOrgOwner`) — Uses `getAdminDb()` via `service.ts` (`F-008`).
- `POST /api/subscriptions/verify` (`billing:manage + isOrgOwner`) — **P0 (`F-003`):** Order tampering, replay, unblocked `DEV_CHECKOUT`.
- `POST /api/subscriptions/cancel` (`billing:manage`) — **P1 (`F-008`, `F-014`):** Uses `getAdminDb()`; `cancelAtPeriodEnd` ignored at period end.
- `POST /api/webhooks/razorpay` (HMAC) — **P0 (`F-004`):** Pre-auth event-ID poisoning, `Date.now()` fallback, hardcoded `1.18` GST, ignores `payment.failed`.
- `POST /api/webhooks/student-payments` (HMAC) — **P0 (`F-004`, `F-005`):** Pre-auth event-ID poisoning, weak fallback IDs, no amount check, downgrades `PAID` to `FAILED`, `'CASHFREE'` crashes DB CHECK.
- `GET/POST /api/webhooks/whatsapp` (Token / Meta-BSP HMAC) — **P0 (`F-002`):** Fail-open signature check when secret unset!
- `GET/POST /api/whatsapp/accounts`, `POST /api/whatsapp/consents`, `PATCH /api/whatsapp/kill-switch`, `GET /api/whatsapp/messages`, `POST /api/whatsapp/onboarding`, `POST /api/whatsapp/send`, `GET /api/whatsapp/usage` — **P1 (`F-009`, `F-016`):** Empty-branch bypass, missing `organizationId` on `onboarding` update, `RECEPTIONIST` org-wide kill-switch/onboarding, missing consent branch check, lock-holding HTTP calls.
- `GET /api/public/libraries`, `GET /api/public/libraries/[slug]` (Public) — Online pending registrations don't hold seats (`F-007`).
- `POST /api/public/libraries/[slug]/{book-demo,check-mobile,enquiries}` (Public) — No rate limiting / phone enumeration (`F-018`, `F-039`).
- `POST /api/public/libraries/[slug]/register-student` (Public) — **P0/P1 (`F-007`, `F-015`, `F-017`):** No seat hold, uploads files pre-validation, trusts `staffMode` and `enquiryId`, wrong-branch promos.
- `GET /api/public/libraries/{photos/[photoId],video/[branchId]}` (Public/Optional tenant session) — **Gap (`F-015`):** Ignores `branches.status = 'ACTIVE'`, missing `Range` on Vercel Blob, public caching of unlisted videos, blocks student sessions.
- `POST /api/student/login` (Public) — **Gap (`F-018`):** Argon2 CPU DoS / no rate limit / timing oracle.
- `GET /api/student/me`, `GET/POST /api/student/extension-requests` (`requireStudentContext`) — **Gap (`F-013`):** Allows duplicate/cancelled extension requests; UTC date boundary.
- `POST/PATCH /api/student/payments/cash-request`, `POST /api/student/payments/create-order`, `POST /api/student/payments/verify`, `GET /api/student/payments/[id]/receipt` (`requireStudentContext`) — **Gaps (`F-005`, `F-012`, `F-013`):** Cash request skips `seatId` branch/status check; `create-order` & `cash-request` allow `CANCELLED` memberships; `'CASHFREE'` crashes DB CHECK; `receipt` ignores `pdf_receipts` org check.
