# LibraryOS India — Master Bugs & Vulnerabilities Register

**Classification Legend:**
- **P0 (Critical):** Multi-tenant breach, unauthenticated forgery, financial/billing bypass, data corruption, or broken core payment path.
- **P1 (High):** Authorization/RBAC bypass, cross-branch IDOR, race condition, PII/DPDP leak, or broken entitlement/expiry enforcement.
- **P2 (Medium):** Rate-limiting gaps, formula injection, XSS/SSRF, N+1 performance bottlenecks, or broken UX workflows.
- **P3 (Low):** Minor validation, schema drift, dead code, or observability/DX improvements.

---

## P0 — Critical Findings

### F-001 — Silent PostgreSQL RLS Bypass on Managed Cloud Postgres (Neon `neondb_owner`)
- **Severity:** P0 (Potential / High-Likelihood Environment Risk — live `pg_roles.rolbypassrls` `NOT VERIFIED`)
- **Affected File/Module:** `src/db/migrate.ts` (`stripRoleGrantsIfMissing` L6-13, L37-52, L70); `src/db/client.ts` (`getAppSql`, `getAdminSql` L11-42)
- **Exact Evidence:** `migrate.ts` catches `CREATE ROLE libraryos_app ... NOBYPASSRLS` failures (`insufficient_privilege`) and strips `CREATE ROLE libraryos_app` and `GRANT ... TO libraryos_app`. Live `GET https://libraryos-india.vercel.app/api/health` returned `"dbUser":"neondb_owner"`. In Neon, `neondb_owner` belongs to `neon_superuser` with `BYPASSRLS`, overriding `FORCE ROW LEVEL SECURITY` (`0001_initial.sql:766`) silently without error.
- **Reproduction Steps:** 1. Run `migrate.ts` on Neon where `CREATEROLE` is unavailable. 2. Connect `DATABASE_URL` as `neondb_owner`. 3. Query any RLS table without `withTenant()` or with mismatched `app.current_org_id` — all rows are returned.
- **Business Impact:** Total collapse of database-layer multi-tenant isolation; any route missing an explicit `organizationId` predicate (e.g., `whatsapp/onboarding/route.ts:115`) leaks or mutates cross-tenant data.
- **Recommended Fix:** Create a dedicated `libraryos_app` role (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) via privileged Neon SQL/Terraform, use it exclusively for `DATABASE_URL`, fail closed in `migrate.ts` in production if `libraryos_app` does not exist or `rolbypassrls = true`, and add startup/CI assertion checking `rolbypassrls = false AND rolsuper = false`.
- **Verification Test:** Integration test querying `pg_roles` (`rolbypassrls = false`, `rolsuper = false`) under `DATABASE_URL` and proving cross-tenant `SELECT/INSERT/UPDATE/DELETE` fails under `getAppDb()`.

### F-002 — Fail-Open WhatsApp Webhook HMAC Verification
- **Severity:** P0 (Confirmed Vulnerability)
- **Affected File/Module:** `src/server/whatsapp/service.ts` (`processWhatsappWebhookEvents` L533-540); `src/app/api/webhooks/whatsapp/route.ts`
- **Exact Evidence:** `let signatureValid = true; if (secret) { signatureValid = adapter.verifyWebhookSignature(...); }` when `META_WA_APP_SECRET` / `BSP_WEBHOOK_SECRET` is unset, and stored `whatsappProviderAccounts.webhookSecretEnc` is ignored.
- **Reproduction Steps:** Send an unsigned `POST /api/webhooks/whatsapp` payload with `statuses: [{ id: "<wamid>", status: "delivered" }]` or `messages: [{ text: { body: "STOP" } }]` when the env secret is unset.
- **Business Impact:** Unauthenticated attackers can forge delivery receipts (draining tenant WhatsApp wallet credits) or forge `STOP` opt-outs across tenants.
- **Recommended Fix:** Fail closed (`signatureValid = false`, return `401`) whenever no webhook secret is configured (except explicit `NODE_ENV === "test"` opt-in), and decrypt per-provider `webhookSecretEnc` when verifying provider webhooks.
- **Verification Test:** Unit & route test verifying `POST /api/webhooks/whatsapp` returns `401` when `META_WA_APP_SECRET` is unset or signature mismatches.

### F-003 — Subscription Razorpay Amount/Order Tampering & Production `DEV_CHECKOUT` Bypass
- **Severity:** P0 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/subscriptions/verify/route.ts` (L51-105); `src/server/subscriptions/service.ts` (`initiatePlanCheckout` L179-251); `src/app/api/branches/route.ts` (L135-145)
- **Exact Evidence:** `subscriptions/verify` checks only `hmacSha256Hex(RAZORPAY_KEY_SECRET, orderId|paymentId)` without calling Razorpay API to verify order `amount === totalPaise`, `notes.organization_id`, or `notes.plan_id`; line 65 allows `DEV_CHECKOUT` without checking `NODE_ENV === "production"`, and `paymentRef` at L104 permits replaying one `checkoutProof` to repeatedly extend subscription period. `branches/route.ts` similarly accepts any Razorpay signature without verifying purpose (`BRANCH_REGISTRATION`), amount (`58882`), org, or single-use replay.
- **Reproduction Steps:** 1. Pay for `STARTER` monthly (₹999) or a cheap student fee order on the same Razorpay account. 2. Submit that `{ gatewayOrderId, gatewayPaymentId, gatewaySignature }` to `POST /api/subscriptions/verify` with `planCode: "BUSINESS", billingCycle: "ANNUAL"`, or submit it repeatedly to `POST /api/branches`.
- **Business Impact:** Direct SaaS revenue loss; owners activate ₹34,990/yr plans or unlimited branches for ₹1–₹999 (or free if Razorpay env vars are missing).
- **Recommended Fix:** Persist pending checkout orders (`subscription_checkout_orders` / `branch_checkout_orders`) with expected `organizationId`, `planId`, `amountPaise`, and `status`; fetch Razorpay payment/order details from Razorpay API and verify `payment.status === "captured"`, `payment.order_id`, and `payment.amount === expectedTotalPaise`; enforce unique single-use consumption (`FOR UPDATE` + `consumed_at`); block `DEV_CHECKOUT` when `NODE_ENV === "production"`.
- **Verification Test:** Integration test mocking Razorpay order fetch rejecting wrong amount/wrong org/replayed order ID with `402`/`409`, and blocking `DEV_CHECKOUT` under `NODE_ENV=production`.

### F-004 — Pre-Auth Webhook Event-ID Poisoning & Student Webhook Integrity Gaps
- **Severity:** P0 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/webhooks/student-payments/route.ts` (L26, L38, L54-74, L115-153); `src/app/api/webhooks/razorpay/route.ts` (L13, L26-35)
- **Exact Evidence:** `webhooks/student-payments` executes `db.insert(paymentWebhookEvents)...onConflictDoNothing()` at L54-66 *before* checking `if (!signatureValid) throw` at L72. Same pattern in `processRazorpayWebhookIdempotent` (`subscriptions/service.ts`). Fallback IDs use `Date.now()` (`L26, L38`), Cashfree falls back to `order_id` (`L38` — failed webhook drops later retry success), payment amounts are never verified against `order.amountPaise`, and `isFailedEvent` overwrites `PAID` orders.
- **Reproduction Steps:** Send an unauthenticated forged `POST /api/webhooks/student-payments` with header `x-razorpay-event-id: evt_real_123` and bad signature -> gets `401`, but inserts `evt_real_123` as `IGNORED`. When Razorpay later delivers the real signed `evt_real_123`, handler returns `{ deduplicated: true, processed: false }`.
- **Business Impact:** Denial-of-service on payment reconciliation (paid students never activated), or corrupted order states via status downgrade / amount mismatch.
- **Recommended Fix:** Reject invalid signatures (`401`) *before* inserting into deduplication tables (log invalid attempts in a separate rate-limited security log without blocking valid `providerEventId`s); require deterministic event IDs (never `Date.now()`); verify gateway `amount` matches `paymentOrders.amountPaise`; block `PAID -> FAILED` transitions.
- **Verification Test:** Route integration test proving bad-signature webhook does NOT block subsequent valid-signature delivery of the same `providerEventId`, and `PAID` orders ignore `FAILED` events.

### F-005 — `payments_payment_method_check` SQL Constraint Rejects `'CASHFREE'`
- **Severity:** P0 (Confirmed Bug)
- **Affected File/Module:** `src/db/migrations/0001_initial.sql` (L472); `src/app/api/payments/route.ts` (L90); `src/app/api/student/payments/verify/route.ts` (L78); `src/app/api/webhooks/student-payments/route.ts` (L120)
- **Exact Evidence:** `0001_initial.sql:472`: `CHECK (payment_method IN ('CASH', 'UPI_MANUAL', 'BANK_TRANSFER', 'CARD_MANUAL', 'RAZORPAY', 'OTHER_GATEWAY'))`. All three Cashfree handlers pass `paymentMethod: "CASHFREE"` to `finalizeVerifiedPayment()`.
- **Reproduction Steps:** Complete any Cashfree student fee payment via `/api/student/payments/verify`, `/api/webhooks/student-payments`, or `POST /api/payments` with `paymentMethod: "CASHFREE"`.
- **Business Impact:** Every Cashfree student payment fails with PostgreSQL constraint violation `23514` (`payments_payment_method_check`), causing captured customer funds to fail settlement.
- **Recommended Fix:** Add migration `0013` dropping and recreating `payments_payment_method_check` to include `'CASHFREE'` (and add an integration test inserting a `CASHFREE` payment).
- **Verification Test:** DB integration test settling a `CASHFREE` payment end-to-end without constraint error.

### F-006 — `OTP_PROVIDER=console` in Production, Unimplemented Providers & Hardcoded Env Secret Defaults
- **Severity:** P0 (Confirmed Vulnerability)
- **Affected File/Module:** `src/server/auth/otp.ts` (L48-55); `src/lib/env.ts` (L9-15, L32, L41); `src/app/api/auth/verify-otp/route.ts`
- **Exact Evidence:** `env.ts:41` defaults `OTP_PROVIDER` to `"console"`; `otp.ts:48-50` implements only `env.OTP_PROVIDER === "console"` (`console.info(...code=${code})`) with zero implementation for `"msg91"` or `"smtp"`. `env.ts:9-15` defines `.default("dev-only-change-me-...")` for `SESSION_SECRET`, `OTP_HMAC_SECRET`, `TRIAL_FINGERPRINT_SECRET`, and `ENCRYPTION_MASTER_KEY_HEX`.
- **Reproduction Steps:** Deploy with default `OTP_PROVIDER=console` (live Vercel currently uses `console`) or unset `SESSION_SECRET` -> users cannot receive OTPs via SMS/email, OTPs appear in platform server logs, and missing secrets silently fall back to public defaults.
- **Business Impact:** Account verification/login broken for real users in production; log viewers obtain plaintext OTPs; missing production secrets allow session/OTP forgery.
- **Recommended Fix:** Implement real MSG91 SMS + SMTP adapters in `otp.ts` (failing fast if selected provider credentials are missing); forbid `OTP_PROVIDER=console` and default `SESSION_SECRET`/`OTP_HMAC_SECRET`/`ENCRYPTION_MASTER_KEY_HEX`/`TRIAL_FINGERPRINT_SECRET` in `NODE_ENV === "production"`.
- **Verification Test:** Unit tests for env validation throwing in `NODE_ENV=production` on default secrets/`console` OTP, and mocked MSG91/SMTP adapter tests.

### F-007 — Seat Double-Booking Window & Captured Payment Rollback in `register-student`
- **Severity:** P0 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/public/libraries/[slug]/register-student/route.ts` (L115-135, L157-428); `src/server/finance/payment-settlement.ts` (L223-247)
- **Exact Evidence:** `register-student` queries `chosenSeat.status !== "AVAILABLE"` outside `withTenant` and returns `bookedSeat: null, pendingSeatId: effectiveSeatId` without creating a timed seat hold or `seat_assignments` row. Only `cashPaymentRequests` appear as `heldSeatIds` in public availability (`public/libraries/[slug]/route.ts:67-81`).
- **Reproduction Steps:** 1. Student A and Student B both select Seat S1 on `/libraries/[slug]/join` with online payment and submit concurrently. 2. Both receive `201` with `pendingSeatId = S1` and open Razorpay/Cashfree orders. 3. Both pay online. 4. Student A's `verify` allocates S1; Student B's `finalizeVerifiedPayment` fails inside `allocateSeatTransactional` with `409 SEAT_CONFLICT`, rolling back Student B's `payments` and `receipts` DB records.
- **Business Impact:** Customer paid money to Razorpay/Cashfree with no `payments` record and no seat; double-booking attempt breaks financial reconciliation.
- **Recommended Fix:** Create a short-lived `SEAT_HOLD` (`seat_assignments` hold or `seat_holds` / locked `payment_orders` with `expiresAt`) inside `register-student`'s `withTenant` transaction (using `FOR UPDATE` on the seat), exclude held seats from public availability until expired, and reconcile conflicts via recorded `UNALLOCATED` payment + automatic refund queue rather than rolling back a verified gateway `payment` insertion.
- **Verification Test:** Concurrency test firing 5 parallel `register-student` requests for the same `seatId` proving exactly 1 hold succeeds and 4 fail cleanly with `409 SEAT_CONFLICT`.

---

## P1 — High-Severity Findings

### F-008 — 7 Tenant Tables Lack RLS & Multiple Tenant Paths Use `getAdminDb()` Directly
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `0001_initial.sql`, `0009_whatsapp_platform_billing.sql`, `src/app/api/subscriptions/{cancel,verify,current,usage,checkout}/route.ts`, `src/app/api/organizations/current/route.ts`, `src/app/api/webhooks/student-payments/route.ts`, `src/server/whatsapp/service.ts`, `src/server/entitlements/engine.ts`, 8 `assertFeatureEnabled` callers.
- **Exact Evidence:** `organizations`, `trial_history`, `sessions`, `audit_logs`, `background_jobs`, `whatsapp_message_events`, and `whatsapp_audit_logs` lack RLS; `subscriptions/cancel`, `activatePaidSubscription`, `getOrgEntitlements` (default), `webhooks/student-payments`, and `processWhatsappWebhookEvents` run tenant operations on `getAdminDb()` rather than `withTenant()`. Also `0001:722` grants `libraryos_app` access to `platform_admins` & `sessions`.
- **Reproduction Steps:** Call `POST /api/subscriptions/cancel` or `processWhatsappWebhookEvents` under `libraryos_app` with RLS enforced — `getAdminDb()` without `set_config` hits RLS failure or operates outside tenant policy.
- **Business Impact:** Inconsistent tenant isolation; broken execution when `DATABASE_ADMIN_URL` falls back to `libraryos_app`.
- **Recommended Fix:** Enable/force RLS on all `organization_id` tables (using `(organization_id IS NOT NULL AND organization_id = app_current_org_id())` or explicit platform/null policies), restrict `libraryos_app` grants away from `platform_admins`/`whatsapp_provider_accounts`, wrap all tenant writes in `withTenant()`, and require passing `tx` to `getOrgEntitlements`/`assertFeatureEnabled`.
- **Verification Test:** Cross-tenant RLS integration tests covering all newly protected tables and route flows.

### F-009 — `GET /api/staff` Missing Permission Check & Staff/Branch Scoping Bypasses
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/staff/route.ts` (L15), `src/app/api/memberships/route.ts` (L43-45), `src/app/api/whatsapp/messages/route.ts` (L25-28), `src/app/api/cash-requests/route.ts` (L147-152), `src/app/api/offers/route.ts` (L10-28), `src/app/api/membership-plans/route.ts` (L21-39), `src/app/api/whatsapp/{usage,accounts,consents,kill-switch,onboarding}/route.ts`
- **Exact Evidence:** `GET /api/staff` enforces only `requireTenantContext()` (no `staff:manage` or owner check). `memberships/route.ts:43` and `whatsapp/messages/route.ts:26` skip branch filtering when `allowedBranchIds.length === 0`. `whatsapp/onboarding/route.ts:115` updates `whatsappAccounts` by `id` without `organizationId`. `whatsapp/kill-switch` & `whatsapp/accounts` `POST` allow `RECEPTIONIST` (`whatsapp:send`) to pause org-wide WhatsApp or attach WABAs.
- **Reproduction Steps:** Log in as `STAFF` (`allowedBranchIds = [B1]`) or user with `allowedBranchIds = []` -> `GET /api/staff` dumps all staff emails/phones; `GET /api/memberships` returns all branches; `PATCH /api/whatsapp/kill-switch` pauses WhatsApp for the entire organization.
- **Business Impact:** Horizontal cross-branch PII leakage and privilege escalation by branch staff over org-wide communications/configs.
- **Recommended Fix:** Enforce explicit permission + `ctx.isOrgOwner` / `allowedBranchIds` guards (`allowedBranchIds.length === 0 -> return []`) across all list/detail/mutation handlers; move org-wide WhatsApp config & kill-switch to `org:settings` / `isOrgOwner`.
- **Verification Test:** Negative RBAC HTTP route tests asserting `403`/`[]` across `STAFF`, `RECEPTIONIST`, `ACCOUNTANT`, `BRANCH_MANAGER`, and 0-branch users.

### F-010 — Cross-Branch Seat/Attendance/Payment Mutations & `POST /api/finance/fee-configs` Escalation
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/server/seats/service.ts` (`releaseSeatTransactional` L133-147), `src/app/api/seats/{release,transfer}/route.ts`, `src/app/api/attendance/route.ts` (L50-121), `src/app/api/payments/route.ts` (L108-151), `src/server/finance/payment-settlement.ts` (L72, L168), `src/app/api/finance/fee-configs/route.ts` (L42-71)
- **Exact Evidence:** `releaseSeatTransactional` updates `seats` by `(id, organizationId)` without `branchId`; `attendance` `PATCH` updates by `(id, organizationId)` without `branchId`; `finalizeVerifiedPayment` queries `students` and `memberships` without `branchId === params.branchId` or `mem.studentId === params.studentId`; `POST /api/finance/fee-configs` accepts `payments:write` (held by `RECEPTIONIST`) to deactivate and replace org-wide gateway fee rates.
- **Reproduction Steps:** Authenticate as `RECEPTIONIST` assigned only to Branch A; send `POST /api/seats/release` with `{ branchId: branchA, seatId: seatInBranchB }` or `POST /api/finance/fee-configs` to alter org-wide gateway fees.
- **Business Impact:** Branch staff can release occupied seats, falsify attendance, pay unrelated students, or tamper with org-wide fee math across branches.
- **Recommended Fix:** Enforce `branchId` equality on `seats`, `students`, `memberships`, `attendance`, and `enquiries` in DB queries/services; restrict `POST /api/finance/fee-configs` to `isOrgOwner` / `org:settings`.
- **Verification Test:** Cross-branch negative authorization integration tests for Branch A staff attempting actions against Branch B IDs.

### F-011 — Staff Can Forge `GATEWAY_VERIFIED` Payments & Bypass Cash Drop Box Dual Verification
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/payments/route.ts` (L113-145); `src/app/api/cash-requests/[id]/route.ts` (L113-126)
- **Exact Evidence:** `POST /api/payments` lets staff pass `paymentMethod: "RAZORPAY" | "CASHFREE" | "OTHER_GATEWAY"` with any string `externalReference` and records `verificationSource: "GATEWAY_VERIFIED"`. In `cash-requests/[id]`, dual-verify (`collectedBy === ctx.userId`) only triggers when `status === "CASH_UNDER_VERIFICATION"`, so calling `CONFIRM_CASH_RECEIVED` directly from `CASH_PENDING` succeeds for one staff user.
- **Reproduction Steps:** Call `POST /api/payments` with `paymentMethod: "RAZORPAY", externalReference: "fake"`; or call `PATCH /api/cash-requests/[id]` with `{ action: "CONFIRM_CASH_RECEIVED" }` directly on a `CASH_PENDING` request.
- **Business Impact:** Staff can fabricate gateway-verified payments or approve cash drop box collections solo without dual verification, enabling embezzlement/fraud.
- **Recommended Fix:** Restrict `POST /api/payments` to manual payment methods (`MANUAL_STAFF` only) or require real gateway verification; enforce `CONFIRM_CASH_RECEIVED` only from `CASH_UNDER_VERIFICATION` when `collectedBy !== ctx.userId` (or explicit owner-only single-step override with audit event).
- **Verification Test:** Negative tests rejecting `RAZORPAY` manual submissions on `/api/payments` and blocking same-user `CASH_PENDING -> CONFIRM_CASH_RECEIVED`.

### F-012 — Payment Settlement Races, Arbitrary 30-Day Renewals & Double-Refund Without Membership Reversal
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/server/finance/payment-settlement.ts` (L49-67, L162-247); `src/app/api/payments/[id]/refund/route.ts` (L25-82)
- **Exact Evidence:** `finalizeVerifiedPayment` lacks `FOR UPDATE` on `memberships`, handles idempotency non-atomically (throwing 500 on concurrent `23505`), hardcodes `addDaysISO(anchor, 29)` for any ₹1 payment on `PAID` memberships regardless of plan duration, and omits `startsAt`/`endsAt` when calling `allocateSeatTransactional`. `refund/route.ts` lacks `FOR UPDATE` on `payments`, allows refunding `PENDING`/`FAILED` payments, ignores Razorpay/Cashfree refund APIs, and leaves refunded memberships `PAID`/`ACTIVE` and seats `OCCUPIED`.
- **Reproduction Steps:** Trigger two concurrent `POST /api/payments/[id]/refund` calls for full amount -> both pass `alreadyRefunded + amount <= payment.amountPaise` -> 200% refunded while student stays `ACTIVE`/`PAID`.
- **Business Impact:** Incorrect membership periods, swallowed overpayments, double-refunds, and retained free access after refunds.
- **Recommended Fix:** Lock `memberships` and `payments` `FOR UPDATE`; derive renewal days from `membershipPlans.durationDays`; pass exact membership `[startDate, endDate]` to `allocateSeatTransactional`; implement atomic idempotency handling (`23505` -> return existing payment); revert membership paid amounts/status and optionally release seat on full refund.
- **Verification Test:** Concurrency tests for parallel `finalizeVerifiedPayment` (same idempotency key) and parallel `refund` requests.

### F-013 — Seat Allocation, Transfer, Attendance Checkout & Expiry State Corruption
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/server/seats/service.ts` (L14-113); `src/app/api/seats/[id]/route.ts` (L35-48); `src/app/api/seats/transfer/route.ts` (L23-39); `src/app/api/attendance/route.ts` (L57-65, L114-119); `src/app/api/memberships/[id]/route.ts` (L37-65); `src/app/api/students/[id]/vacate/route.ts` (L24-77); `src/app/api/extension-requests/[id]/route.ts` (L33-100); `src/db/migrations/0001_initial.sql` (L436-442)
- **Exact Evidence:**
  - `excl_reserved_seat_overlap` has no `shift` column, blocking Morning + Evening shift sharing on a seat.
  - `attendance` `PATCH` defaults `releaseSeat: true`, calling `releaseSeatTransactional` and destroying a monthly student's `RESERVED` seat on daily check-out!
  - `PATCH /api/seats/[id]` permits setting an `OCCUPIED` seat to `AVAILABLE` without releasing `seat_assignments`.
  - `POST /api/seats/transfer` has no `fromSeatId` ownership check or lock ordering (deadlock risk).
  - `vacate` lacks `FOR UPDATE`, leaves future `PAID` memberships `ACTIVE`, and leaves open `cashPaymentRequests`/`paymentOrders` able to resurrect the membership.
  - No worker transitions expired `memberships` / `seat_assignments` to `EXPIRED`.
- **Reproduction Steps:** Check out a `RESERVED` seat student via `PATCH /api/attendance` -> their monthly `seat_assignments` row is marked `RELEASED` and seat becomes `AVAILABLE`.
- **Business Impact:** Data corruption of active student seats on daily attendance checkout; ghost seat occupancy after expiry/cancel; deadlock/race bugs on transfer/vacate.
- **Recommended Fix:** Separate daily `attendance` occupancy from monthly `seat_assignments` (`releaseSeat` only for daily non-reserved check-in); add shift-aware exclusion or shift-slot model; lock `students`/`seats` in consistent order (`ORDER BY id`) during transfers/vacates; cancel pending cash/payment orders on vacate; add scheduled expiry sweep.
- **Verification Test:** Concurrency + lifecycle integration tests for check-in/out, transfer deadlock prevention, vacate + late webhook, and shift overlap.

### F-014 — Subscription Expiry, `cancelAtPeriodEnd`, Trial Abuse & `expectedSeats` Bypass
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/server/entitlements/engine.ts` (L122-208); `src/app/api/subscriptions/cancel/route.ts` (L30); `src/app/api/auth/register/route.ts` (L70, L113, L249); `src/server/subscriptions/service.ts` (L21-55); `src/workers/index.ts` (L75-83)
- **Exact Evidence:** `assertFeatureEnabled` & `assertAndIncrementQuota` never check `subscriptionStatus` (`PAST_DUE`/`EXPIRED`/`CANCELLED`) or `trialEndsAt <= NOW()` / `currentPeriodEnd <= NOW()`. `cancelAtPeriodEnd` is never processed anywhere. `checkTrialEligibility` ignores `deviceIpHmac` and runs outside transaction while `otpProof` is reusable 15m (`otp.ts:113-125`). `register` sets `seats = expectedSeats` (up to 500) without enforcing plan `max_seats` (30 on `FREE`, 100 on `STARTER`).
- **Reproduction Steps:** Register with `expectedSeats: 500` on `FREE` plan -> 500 seats created. Or let 7-day trial expire without running `worker` -> org retains `STARTER` quotas indefinitely.
- **Business Impact:** Free-tier abuse and uncollected SaaS subscription churn.
- **Recommended Fix:** Enforce `trialEndsAt`/`currentPeriodEnd`/grace periods dynamically in `getOrgEntitlements()`; run expiry/cancellation sweeps via Vercel Cron + worker; enforce `max_seats` on registration and branch capacity updates; consume `otpProof` nonce and validate trial eligibility inside transaction with unique constraints / locks.
- **Verification Test:** Integration tests proving expired trial/cancelled/past-due orgs downgrade to `FREE` gates automatically and `register` rejects `expectedSeats > max_seats`.

### F-015 — DPDP PII Retention Leak, Broken `DELETE /api/staff/[id]` & Unprotected Storage Serving
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/privacy/requests/route.ts` (L50-54, L94, L100-120); `src/app/api/staff/[id]/route.ts` (L159, L168-215); `src/app/api/students/[id]/documents/route.ts` (L64-69); `src/app/api/public/libraries/{photos/[photoId],video/[branchId]}/route.ts`; `src/app/api/public/libraries/[slug]/register-student/route.ts` (L141-178)
- **Exact Evidence:** `DELETION_ANONYMIZE` clears `photoObjectKey: null` without calling `deleteStorageObject()` and **keeps `aadhaarDocKey`, `aadhaarLast4`, and `passwordHash`**. `ACCESS_EXPORT` returns `passwordHash`. `DELETE /api/staff/[id]` checks only 5 of 14 FK references (crashing with FK violation on any staff who recorded payments/attendance/memberships). Public photo/video routes do not verify `branches.status = 'ACTIVE'`; video route lacks `206 Range` for Blob and caches unlisted videos publicly (`public, max-age=3600`). `register-student` uploads files before checking duplicates/quota.
- **Reproduction Steps:** Trigger `DELETION_ANONYMIZE` on a student with Aadhaar upload -> `aadhaarDocKey` and storage blob remain intact. Delete a receptionist who took 1 payment -> 500 FK error.
- **Business Impact:** DPDP Act compliance failure (Aadhaar documents retained after deletion request); staff offboarding breaks; orphan storage cost.
- **Recommended Fix:** Wipe `aadhaarDocKey`, `aadhaarLast4`, `passwordHash`, and delete physical storage objects on `DELETION_ANONYMIZE`; strip `passwordHash` from exports; replace hard `DELETE /api/staff/[id]` with soft-deactivation (`isActive = false` + session revocation) or anonymization; validate magic bytes and add `X-Content-Type-Options: nosniff`; enforce `branches.status = 'ACTIVE'` and `Range` support on media routes; upload files only after validation or clean up in `catch`.
- **Verification Test:** Integration test verifying storage deletion + zero Aadhaar/passwordHash retention on anonymization, staff offboarding with payment history, and `nosniff` headers.

### F-016 — WhatsApp Worker Lock-Holding HTTP, Overdraft, Consent Desync & Dead-Letter Bugs
- **Severity:** P1 (Confirmed Bug/Vulnerability)
- **Affected File/Module:** `src/server/whatsapp/service.ts` (L200-515, L612-658); `src/server/whatsapp/wallet.ts` (L156-352, L576-685, L795-835, L1030-1042); `src/workers/index.ts` (L62-70); `src/db/seed.ts` (L108 vs L389); `src/app/api/whatsapp/onboarding/route.ts`
- **Exact Evidence:** `queueAndSendWhatsappMessage` holds `FOR UPDATE` on `tenant_whatsapp_wallets` across Meta/BSP `fetch()` (with no timeout); credits are not reserved at preflight (concurrent sends overdraft and clamp at 0); `QUEUED` bursts bypass daily/monthly caps; rollover fails to reset `isPaused = false`; expired `temporaryExtensionUntil` still gets spent; staff-added students implicitly get `marketingConsent = true` if `whatsappOptIn` is set; `DEAD_LETTER` leaves `whatsapp_messages` at `'QUEUED'`; `seed.ts` sets `BUSINESS` `max_whatsapp_monthly` to `1500` vs wallet `3000`; `onboarding` accepts unverified WABA IDs.
- **Reproduction Steps:** Enqueue 20 concurrent WhatsApp messages on a wallet with 1 credit left -> all pass preflight and transmit via Meta/BSP.
- **Business Impact:** Unbilled provider spend, DB lock contention/timeouts, stuck message statuses, unauthorized marketing opt-ins.
- **Recommended Fix:** Always enqueue asynchronously (`FOR UPDATE` reserves credits atomically, releasing/reconciling on delivery/failure); add `AbortSignal.timeout(10000)` to HTTP adapters; re-check consent & kill-switch in worker; reset `isPaused` on cycle rollover when usage < cap; reconcile `BUSINESS` quota constant (`3000`); require explicit separate `marketingOptIn`.
- **Verification Test:** Integration tests for concurrent credit reservation preventing overdraft, expired extension denial, and dead-letter status sync.

### F-017 — Public `register-student` Trusts `staffMode` & Arbitrary `enquiryId`
- **Severity:** P1 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/public/libraries/[slug]/register-student/route.ts` (L70-72, L208, L249-262, L414-419)
- **Exact Evidence:** Reads unauthenticated `FormData` `staffMode === "true"` and `enquiryId`; updates `enquiries.joinedStudentId` for any `enquiryId` in the org; applies promo offers without matching `libraryOffers.branchId`.
- **Reproduction Steps:** Submit public `POST /api/public/libraries/[slug]/register-student` with `staffMode=true` and another person's `enquiryId` UUID.
- **Business Impact:** Unauthenticated tampering of CRM enquiry records and staff attribution, plus cross-branch promo abuse.
- **Recommended Fix:** Never accept `staffMode` on a public unauthenticated endpoint (require valid tenant session or dedicated authenticated route); validate UUID formats with Zod; bind `enquiryId` by mobile/branch/PENDING status; enforce offer `branchId` match.
- **Verification Test:** Route test rejecting spoofed `staffMode` / foreign `enquiryId` / wrong-branch `promoCode`.

---

## P2 — Medium-Severity Findings

### F-018 — Zero Rate Limiting, Login Timing Oracles & Replayable `verificationProof`
- **Severity:** P2 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/auth/{login,send-otp,verify-otp,register}/route.ts`; `src/app/api/student/login/route.ts`; `src/app/api/public/libraries/[slug]/check-mobile/route.ts`; `src/server/auth/otp.ts` (L102-125)
- **Exact Evidence:** `REDIS_URL` is unused; no IP or account rate limiters exist on login/OTP-verify/public routes; `student/login` loops Argon2id across all org matches (CPU DoS); login handlers skip `verifyPassword` for missing users (timing side-channel); `otpProof` is valid for 15m with no single-use jti.
- **Recommended Fix:** Implement sliding-window rate limiting (Upstash/Redis or Postgres atomic token bucket), dummy Argon2 verification on miss, single-use `jti` consumption on `otpProof`, and CAPTCHA/rate-limit on public `check-mobile`.
- **Verification Test:** Automated rate-limit `429` test and single-use `otpProof` replay rejection test.

### F-019 — Missing Middleware, CSRF Protections & Security Headers (CSP/HSTS/nosniff)
- **Severity:** P2 (Confirmed Vulnerability)
- **Affected File/Module:** Missing `src/middleware.ts`; `next.config.ts`; `src/app/api/docs/route.ts` (L9, L13)
- **Exact Evidence:** No middleware, no `Origin`/`Referer` check or CSRF token on multipart/JSON mutations, no `headers()` security policy in `next.config.ts`, and `/api/docs` loads unpinned `unpkg.com/swagger-ui-dist@5` without SRI.
- **Recommended Fix:** Add `src/middleware.ts` verifying `Origin`/`Host` on state-changing routes (`except` webhooks) and injecting `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Content-Security-Policy`; pin/self-host Swagger assets or restrict `/api/docs` in production.
- **Verification Test:** HTTP header assertions & cross-origin `POST` rejection test.

### F-020 — CSV & XLSX Formula Injection in Student & Financial Exports
- **Severity:** P2 (Confirmed Vulnerability)
- **Affected File/Module:** `src/app/api/students/export/route.ts` (L48, L59-63); `src/app/api/reports/export/route.ts` (L64-75, L112-125)
- **Exact Evidence:** Both exports serialize unescaped `fullName`, `studentCode`, `branchName`, `email` directly into CSV/XLSX cells without neutralizing leading `=`, `+`, `-`, `@`, `\t`, `\r`. Also unvalidated `branchId` causes 500s and `reports/export` silently truncates at 1,000 rows (100 in PDF).
- **Recommended Fix:** Prefix spreadsheet cells starting with `[=+\-@\t\r]` with `'`, validate `branchId` as UUID, and add date-range filters + streaming/pagination.
- **Verification Test:** Unit/route test exporting `=CMD|'/C calc'!A0` and verifying safe neutralized output.

### F-021 — Silent `.limit(300)` Truncation in `finance/dashboard` & Cash Requests
- **Severity:** P2 (Confirmed Bug)
- **Affected File/Module:** `src/app/api/finance/dashboard/route.ts` (L85, L106, L124, L147, L170, L179-325); `src/app/api/cash-requests/route.ts` (L58)
- **Exact Evidence:** Fetches at most 300 payments, 100 refunds, and 300 memberships, then sums revenue/dues KPIs in JS without filtering `payment.status` inside `branchStats` or subtracting `refunds` from branch `netSettlementPaise`.
- **Recommended Fix:** Compute all KPI totals, payment method splits, and dues via SQL `SUM`/`COUNT`/`GROUP BY` aggregations inside `withTenant()` and paginate detail tables separately.
- **Verification Test:** Integration test seeding 350 payments and asserting `finance/dashboard` totals equal exact SQL sums.

### F-022 — DOM XSS in QR Poster Print, SSRF in BSP Provider Config & Import DoS
- **Severity:** P2 (Confirmed Vulnerability)
- **Affected File/Module:** `src/components/admin/LibraryQrCard.tsx` (L93-119); `src/app/api/admin/whatsapp/providers/route.ts` (L60); `src/server/whatsapp/providers.ts` (L161, L311); `src/app/api/students/import/route.ts` (L45-78, L199-226)
- **Exact Evidence:** `LibraryQrCard` interpolates `libraryName`/`branchName` unescaped into `w.document.write(...)`. `providers/route.ts` accepts arbitrary `http://` / loopback / metadata `apiBaseUrl`. `students/import` has no file size cap and runs up to 4,000 sequential queries.
- **Recommended Fix:** HTML-escape or use React/DOM text nodes (`textContent`) in print window; restrict `apiBaseUrl` to HTTPS non-private hosts (block `127.0.0.0/8`, `169.254.169.254`, `10.0.0.0/8`, `::1`); cap import files at 5 MB and batch inserts.
- **Verification Test:** Unit tests for HTML escaping, SSRF URL rejection, and import file size limit `413`/`400`.

### F-023 — Raw Error / `dbUser` Leakage, Weak TLS (`ssl: "prefer"`), Health Pool Churn & Timezone Off-By-One
- **Severity:** P2 (Confirmed Bug/Risk)
- **Affected File/Module:** `src/lib/api-response.ts` (L91); `src/app/api/health/route.ts` (L15, L21, L30); `src/db/client.ts` (L20, L38); 8 IST date routes (`new Date().toISOString().slice(0, 10)`)
- **Exact Evidence:** `api-response.ts` leaks raw `error.message` on 500s; `/api/health` leaks `dbUser` and opens a fresh unpooled `postgres()` per call; `client.ts` uses `ssl: "prefer"` instead of `"require"`; 8 places compare UTC `.toISOString().slice(0,10)` instead of IST (`Asia/Kolkata`), causing 1-day drift between 00:00 and 05:30 IST.
- **Recommended Fix:** Redact 500 error details in production (`correlationId` only); remove `dbUser` & error string from public `/api/health` and reuse pooled check; enforce `ssl: "require"` for non-local Postgres; centralize `todayIST()`.
- **Verification Test:** Unit test for IST date formatting at `18:45 UTC` (`00:15 IST` next day) and 500 error redaction in `NODE_ENV=production`.

### F-024 — Incomplete i18n, Missing Cashfree Student SDK Checkout, Docker Hindi Font Bug & E2E Drift
- **Severity:** P2 (Confirmed Bug)
- **Affected File/Module:** `messages/{en,hi}.json`; `src/app/{page.tsx,staff/page.tsx,student/page.tsx,app/page.tsx,libraries/**}`; `src/components/student/StudentMonthlyBillingCard.tsx` (L176-180); `Dockerfile` (L21-25); `tests/e2e/smoke.spec.ts` (L6)
- **Exact Evidence:** `useTranslations` is only in 4 routes (`47` keys); `/student`, `/staff`, `/libraries`, `/`, `/admin` lack i18n; `StudentMonthlyBillingCard` has no Cashfree checkout UI; `Dockerfile` omits `/app/assets` breaking Hindi PDF receipts in Docker; `smoke.spec.ts` asserts a non-existent button text; `app/page.tsx` shows 16 tabs unconditionally to non-owner staff, stacks sidebar on mobile without drawer, lacks `role="dialog"`, and swallows `fetch` errors.
- **Recommended Fix:** Wire Cashfree JS SDK + verify flow in `StudentMonthlyBillingCard`; copy `assets/` in `Dockerfile`; fix `smoke.spec.ts`; hide forbidden tabs for staff and add accessible dialog semantics + error banners; expand `messages/{en,hi}.json` coverage.
- **Verification Test:** Updated Playwright E2E suite passing on mobile & desktop viewports; Docker container Hindi PDF receipt verification.

### F-025 — Missing Operational Indexes, N+1 Loops, Hardcoded `1.18` Subscription GST & Cron/Worker Absence on Vercel
- **Severity:** P2 (Confirmed Bug/Risk)
- **Affected File/Module:** `src/app/api/offers/[id]/broadcast/route.ts` (L89-131); `src/server/whatsapp/service.ts` (L710-764); `src/server/subscriptions/service.ts` (L395-465); `src/app/api/health/route.ts`; `vercel.json` (absent)
- **Exact Evidence:** Broadcast & renewal scans run sequential N+1 queries and synchronous Meta/BSP fetches; subscription webhook hardcodes `1.18` GST and ignores `payment.failed`; no Vercel Cron endpoint exists for `processExpiredTrials` or `scheduleMembershipRenewalReminders` when deployed serverlessly.
- **Recommended Fix:** Batch inbox inserts and queue broadcast jobs (`enqueueOnly: true`); add secured `/api/cron/sweeps` (`CRON_SECRET`) + `vercel.json` schedules with distributed advisory/row locks; handle `payment.failed` webhooks.
- **Verification Test:** Cron endpoint authorization test + batched broadcast job enqueue test.

---

## P3 — Low-Severity Findings & Improvements

| ID | Affected File / Module | Issue | Recommended Fix |
|---|---|---|---|
| `F-026` | `src/db/schema/*.ts` vs `0001`–`0012` | Drizzle schema omits `.references()` on 10 columns that have SQL FKs; missing FKs on `branches.manager_user_id`, `payments.payment_order_id`, `payments.cash_payment_request_id`, `whatsapp_messages.{wallet_ledger_id,rate_card_id}`; missing CHECKs on gender/WA enums. | Align Drizzle `.references()` and add FKs/CHECK constraints in migration `0013`. |
| `F-027` | `0004`, `0007`, `0009` migrations | Missing unique partial indexes on `library_offers(organization_id, promo_code)`, `whatsapp_provider_accounts(provider_type) WHERE is_default`, `whatsapp_messages(organization_id, idempotency_key)`, `cash_reconciliations(organization_id, branch_id, reconciliation_date)`, `membership_plans(organization_id, branch_id, name)`. | Add partial/unique indexes in migration `0013` after deduplication checks. |
| `F-028` | `src/app/api/organizations/current/route.ts:55` | `gstin` validates `.max(15)` with no GSTIN regex; `GET` exposes owner email/mobile to any staff. | Validate 15-char GSTIN regex and restrict owner PII fields on `GET`. |
| `F-029` | `src/app/api/branches/route.ts:193`, `[id]/route.ts:72` | `managerUserId` is not verified to belong to `ctx.organizationId`; `DELETE /api/branches/[id]` doesn't decrement `seats` counter or archive branch seats. | Verify `users.organizationId = ctx.organizationId` and sync seats/usage counters on branch archive. |
| `F-030` | `0001_initial.sql:554-567`, `0009:333-346` | `payment_allocations`, `refunds`, and `audit_logs` lack immutability triggers; `receipts` lacks `BEFORE UPDATE` immutability; `organizations` `ON DELETE CASCADE` crashes against financial `BEFORE DELETE` triggers. | Add missing immutability triggers (`UPDATE`/`DELETE`) and replace hard org delete with soft-archival (`DELETED` status + DPDP scrub). |
| `F-031` | `src/db/client.ts:75-83`, `src/server/auth/session.ts:111` | Dead code `withPlatformAdmin()` and inconsistent `clearSessionCookie()` helper missing student cookie; weak UUID regex `/^[0-9a-fA-F-]{36}$/` in `withTenant()`. | Enforce strict UUID v4/hex regex in `withTenant()`, remove/wire `withPlatformAdmin()`, align `clearSessionCookie()`. |
| `F-032` | `src/db/migrate.ts:41`, `0001_initial.sql:10`, `src/db/seed.ts:360` | Hardcoded dev role password `'libraryos_app_dev'` and fallback Super Admin password `'Admin@LibraryOS2026!'`; `0009` omits explicit `GRANT ... TO libraryos_app`. | Require explicit env passwords in production; add `0009` grants explicitly. |
| `F-033` | `src/app/api/auth/login/route.ts`, `student/login/route.ts` | Multi-org login response reveals matching org names/slugs/cities before password verification is eliminated for OTP or shared password; `otpProof` login doesn't stamp `mobileVerifiedAt`. | Require `organizationSlug` or verify credentials cleanly without leaking org metadata prematurely; stamp `mobileVerifiedAt`. |
| `F-034` | `src/app/api/{payments,public/*,students/export,reports/export}` | Route path/query UUIDs (`branchId`, `id`, `photoId`) aren't Zod `.uuid()`-validated before hitting Postgres, returning `500` on malformed IDs. | Add `z.string().uuid()` validation on all UUID params returning `400 VALIDATION_ERROR`. |
| `F-035` | `src/app/page.tsx:60` vs `src/db/seed.ts:108,389` | Marketing page & WhatsApp entitlement say `BUSINESS = 3,000` WA/mo while `plan_features.max_whatsapp_monthly` seeds `1500`. | Align `BUSINESS` `max_whatsapp_monthly` to `3000` in `seed.ts` + migration. |
| `F-036` | `src/app/page.tsx:112-115` | Public landing header includes direct `Super Admin` link. | Remove public `Super Admin` link from marketing navbar (`/admin/login` remains directly accessible to admins). |
| `F-037` | `.env.example`, `src/lib/env.ts` | Unused `REDIS_URL`, `S3_*` and undocumented `BLOB_READ_WRITE_TOKEN`, `CASHFREE_*`, `SEED_SUPER_ADMIN_*`. | Reconcile `.env.example` with actual required production vars. |
| `F-038` | `src/server/audit/logger.ts` | Audit logs run via `getAdminDb()` outside caller transaction and skip sensitive read/export/login/document-view events; `audit_logs_actor_type_check` lacks `'STUDENT'`. | Add `'STUDENT'` actor type, accept optional `tx`, and log login, PII export, and document access events. |
| `F-039` | `src/app/api/students/route.ts` & `public/libraries/...` | `check-mobile` enables unauthenticated student phone enumeration; `payment_transactions` & `payments` allow `status` update via SQL without trigger guard; `receipts` omits refund status. | Add rate limit + minimal masked response on `check-mobile`, tighten `payments` trigger column locks, reflect refund status on receipts. |
| `F-040` | `scripts/backup.sh`, `scripts/restore.sh` | Backup/restore scripts exist locally (`NOT VERIFIED` against Neon PITR / executed restore test). | Run & document live backup/restore verification drill on non-prod Neon branch. |
| `F-041` | `loadtests/k6-libraryos.js` | Covers only `/api/health` and `/api/openapi.json`; zero load evidence for 10–1,000 tenants. | Expand k6 scenarios for read/write tenant flows and benchmark in Phase 6. |
| `F-042` | `src/app/api/payments/route.ts:111`, `wallet.ts:348` | `Math.random()` fallback for idempotency keys defeats retry safety. | Require client-provided or deterministic idempotency keys (use `crypto.randomUUID()` only when server creates non-retryable internal records). |
| `F-043` | `src/app/libraries/[slug]/join/page.tsx:479,498` | File `<input>` uses `className="hidden"` (inaccessible via keyboard) and `app/page.tsx` modals lack `role="dialog"` / `aria-modal`. | Replace `hidden` with `sr-only` and add accessible modal attributes + Escape handling. |
| `F-044` | `src/app/api/health/route.ts` & `src/app/app/page.tsx:380` | `loadBranchData` fires 6 unconditional requests and `loadInitial` double-fetches when `selectedBranchId` initializes. | Fetch active-tab data lazily and decouple `selectedBranchId` from `loadInitial` deps. |
