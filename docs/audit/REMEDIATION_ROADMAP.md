# LibraryOS India — Prioritized Remediation Roadmap

**Objective:** Resolve all P0 and P1 blockers cleanly in dependency order without breaking backward compatibility or existing working features, followed by P2/P3 hardening and full Phase 6 verification.

---

## Wave 1 — P0 Critical Security, RLS & Payment Blockers (Immediate)
*Dependencies: Database migration `0013` + env/gateway adapters.*

| Order | Findings | Workstream | Key Changes | Est. Effort |
|---|---|---|---|---|
| 1.1 | `F-005`, `F-008`, `F-026`, `F-027`, `F-030` | **Migration `0013` + DB/RLS Hardening** | Add `'CASHFREE'` to `payments_payment_method_check`; enable/force RLS on 7 missing tenant tables; add `0009` explicit grants & tighten `0001` grants off `platform_admins`/`whatsapp_provider_accounts`; add missing immutability triggers (`receipts` update, `payment_allocations`, `refunds`, `audit_logs`); add `'STUDENT'` to `audit_logs_actor_type_check`; add unique/check constraints; align `drizzle` schema. | 4–6h |
| 1.2 | `F-001`, `F-023` | **Neon Role (`NOBYPASSRLS`) & DB Client Safety** | Update `migrate.ts` & `client.ts` to validate/require non-`BYPASSRLS` app role in production (and prepare exact Neon role provisioning SQL/verification check), enforce `ssl: "require"` on non-local Postgres, remove `getAdminDb()` bypasses from tenant routes (`subscriptions/*`, `organizations/current`, `webhooks/student-payments`, `whatsapp/service.ts`, 8 `assertFeatureEnabled` callers). | 4–6h |
| 1.3 | `F-002`, `F-004` | **Webhook Fail-Closed Verification & Anti-Poisoning** | Fail closed (`401`) on `webhooks/whatsapp` when secret unset + support per-provider `webhookSecretEnc`; verify signatures *before* deduplication `INSERT` in `webhooks/student-payments` & `webhooks/razorpay`; require deterministic event IDs, verify gateway `amount`, block `PAID -> FAILED` downgrades, honor plan `gstRateBps`, handle `payment.failed`. | 4–5h |
| 1.4 | `F-003` | **Razorpay Order Binding & Production `DEV_CHECKOUT` Gate** | Persist `subscription_checkout_orders` and `branch_checkout_orders` with `organizationId`, `planId`, `amountPaise`, `status`; verify Razorpay payment/order via Razorpay REST API (`status === "captured"`, matching `amount` & `order_id`); mark orders single-use (`FOR UPDATE`); gate `DEV_CHECKOUT` strictly on `NODE_ENV !== "production"`. | 5–6h |
| 1.5 | `F-006` | **Auth Secrets Startup Guard & Real OTP Delivery (`MSG91` / `SMTP`)** | Enforce real secrets & forbid `OTP_PROVIDER=console` when `NODE_ENV === "production"` in `env.ts`; implement `MSG91` SMS + `SMTP` email delivery adapters in `otp.ts`; consume `otpProof` via single-use nonce/DB column. | 4–6h |
| 1.6 | `F-007` | **Registration Seat Holds & Safe Payment Recording** | Add transactional seat hold (`seat_assignments` pending hold or `seat_holds` TTL) in `register-student` inside `withTenant()`, filter active holds out of public availability, upload files only after validation (or clean up on rollback), and handle rare post-payment conflict cleanly without dropping verified payment records. | 5–7h |

---

## Wave 2 — P1 RBAC, Seat Engine, Financial Integrity, Subscriptions, WhatsApp & DPDP
*Dependencies: Wave 1 schema & `withTenant()` updates.*

| Order | Findings | Workstream | Key Changes | Est. Effort |
|---|---|---|---|---|
| 2.1 | `F-009`, `F-010`, `F-017` | **RBAC & Cross-Branch Isolation Hardening** | Guard `GET /api/staff` with `staff:manage + isOrgOwner`; fix 0-branch bypass (`allowedBranchIds.length === 0 -> []`) in `memberships`, `whatsapp/messages`, `cash-requests` reconciliations, `offers`, `membership-plans`; verify `branchId` match across `seats/*`, `attendance`, `payments`, `whatsapp/*`; restrict `finance/fee-configs`, `whatsapp/kill-switch`, `whatsapp/accounts`, `whatsapp/onboarding` to owner/`org:settings`; strip public `staffMode` trust and bind `enquiryId`/promo branch in `register-student`. | 5–6h |
| 2.2 | `F-011`, `F-012` | **Payment Settlement, Drop Box Dual-Verify & Safe Refunds** | Block manual `GATEWAY_VERIFIED` spoofing in `POST /api/payments`; enforce `CASH_UNDER_VERIFICATION` + distinct verifier in `cash-requests/[id]`; lock `memberships` & `payments` `FOR UPDATE`; derive renewal days from plan `durationDays`; sync `seat_assignments.endsAt`; catch `23505` idempotency; revert membership & release seat on full refund + integrate gateway refund call where online. | 6–8h |
| 2.3 | `F-013`, `F-023` | **Seat/Attendance Lifecycle, Shifts & IST Helper** | Centralize `todayIST()`; fix `PATCH /api/attendance` so daily checkout doesn't destroy monthly `RESERVED` seats; guard `PATCH /api/seats/[id]` and `seats/transfer` lock ordering; harden `vacate` (`FOR UPDATE` + cancel pending payment/cash requests); add membership expiry/seat release sweep + shift-aware slot checks. | 5–7h |
| 2.4 | `F-014`, `F-025`, `F-035` | **Subscription Expiry, `expectedSeats`, Cron & Quota Alignment** | Check `trialEndsAt`, `currentPeriodEnd`, `subscriptionStatus`, and `cancelAtPeriodEnd` dynamically in `getOrgEntitlements()`; add secured `/api/cron/sweeps` + `vercel.json`; enforce `max_seats` on registration and branch updates; align `BUSINESS` `max_whatsapp_monthly` to `3000`; lock `checkTrialEligibility` inside registration tx. | 4–6h |
| 2.5 | `F-015` | **DPDP Scrubbing, Staff Deactivation & Media Hardening** | Delete storage blobs + wipe `aadhaarDocKey`, `aadhaarLast4`, `passwordHash` in `DELETION_ANONYMIZE`; strip `passwordHash` from exports; make `DELETE /api/staff/[id]` safely soft-deactivate when referenced by historical records; add magic-byte MIME validation, `X-Content-Type-Options: nosniff`, `branches.status = 'ACTIVE'` media guard, and `Range` (`206`) on Blob video streaming. | 4–6h |
| 2.6 | `F-016` | **WhatsApp Credit Reservation, Rollover & Worker Dispatch** | Reserve credits atomically on enqueue (move Meta/BSP `fetch()` with timeout out of `FOR UPDATE` transactions); check consent + kill-switch at dispatch time; fix `isPaused` rollover, `temporaryExtensionUntil` expiry check, `DEAD_LETTER` status sync, and explicit `marketingOptIn`. | 5–7h |

---

## Wave 3 — P2/P3 Security Hardening, Performance, UI/UX & DevOps
*Dependencies: Waves 1–2 complete.*

| Order | Findings | Workstream | Key Changes | Est. Effort |
|---|---|---|---|---|
| 3.1 | `F-018`, `F-019`, `F-028`, `F-034`, `F-039` | **Middleware, Rate Limiting, Security Headers & Input Validation** | Add `src/middleware.ts` (`Origin` CSRF check + CSP/HSTS/XFO/nosniff headers); add rate limiting on auth/OTP/public endpoints + dummy Argon2 hash on miss; validate all route UUIDs & GSTIN regex; redact 500 error details and `dbUser` from `/api/health`. | 4–6h |
| 3.2 | `F-020`, `F-021`, `F-022`, `F-025`, `F-044` | **Formula Injection, SQL Aggregations, SSRF/XSS & Batching** | Escape `=+-@\t\r` in CSV/XLSX exports; move `finance/dashboard` KPIs to SQL `SUM`/`GROUP BY`; fix `LibraryQrCard` XSS (`textContent`), BSP URL SSRF filter, `students/import` size cap + batch insert, pooled `/api/health`, and queued offer broadcasts. | 4–6h |
| 3.3 | `F-024`, `F-036`, `F-043` | **Cashfree Student Checkout, UI RBAC/a11y, i18n & Dockerfile** | Wire Cashfree JS SDK in `StudentMonthlyBillingCard`; filter sidebar tabs by permissions; make mobile sidebar drawer + ARIA dialogs + `sr-only` file inputs; copy `assets/` in `Dockerfile`; expand `en`/`hi` keys; fix `smoke.spec.ts`. | 6–8h |
| 3.4 | `F-037`, `F-040`, `F-041` | **Verification, Load Tests & Backup Drill** | Add negative security/RLS/concurrency/webhook integration tests, update `smoke.spec.ts`, expand `loadtests/k6-libraryos.js`, run non-prod `backup.sh`/`restore.sh` verification, update `.env.example`. | 6–8h |

**Estimated Total Engineering Effort:** ~60–80 hours across 3 waves (~1.5–2 weeks for 1 senior full-stack + DB engineer).
