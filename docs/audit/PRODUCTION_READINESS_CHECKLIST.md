# LibraryOS India — Production Readiness Checklist

Items marked **`[x]`** were implemented and verified locally (`tsc`, `eslint`, `db:migrate`, `db:seed`, `vitest run`, `next build`, and local `next start` HTTP checks). Items marked **`[ ]`** require live production environment action or explicit verification before onboarding paying tenants.

---

## 1. Multi-Tenant Data Isolation & PostgreSQL Security
- [ ] **`[UNVERIFIED IN PROD]`** Dedicated non-owner `libraryos_app` role (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) provisioned on production Neon PostgreSQL and set in production `DATABASE_URL` (`F-001` — local Postgres role verified `rlsEnforced: true`, production Neon still unverified).
- [x] Automated runtime/integration check (`getDbRlsStatus()`) confirming `rolbypassrls = false` and `rolsuper = false` (`tests/integration/audit-hardening.test.ts` passed).
- [x] RLS enabled & forced across tenant tables including `checkout_orders`, `seat_holds`, `organizations`, `trial_history`, `sessions`, `audit_logs`, `background_jobs`, `whatsapp_message_events`, `whatsapp_audit_logs` (`0013_audit_hardening.sql`).
- [x] Tenant API routes & services refactored from `getAdminDb()` to `withTenant()` (`subscriptions/cancel`, `organizations/current`, `webhooks/student-payments`, `whatsapp/service.ts`, `entitlements/engine.ts`).
- [x] Cross-tenant integration tests (Tenant A vs Tenant B: `SELECT`, `INSERT`, `UPDATE`, `DELETE`) executed and passing under restricted local role (`tests/integration/rls-and-domain.test.ts`, `tests/integration/enhancements.test.ts`, `tests/integration/audit-hardening.test.ts`).

## 2. Authentication, OTP, Sessions & RBAC
- [x] Production env validator blocks default `SESSION_SECRET`, `OTP_HMAC_SECRET`, `TRIAL_FINGERPRINT_SECRET`, `ENCRYPTION_MASTER_KEY_HEX`, and `OTP_PROVIDER=console` (`tests/unit/audit-hardening.test.ts` passed).
- [ ] **`[UNVERIFIED IN PROD]`** Real OTP provider (`MSG91` SMS and/or `SMTP` email) configured with live production credentials and end-to-end delivery tested (code implemented in `src/server/auth/otp.ts`, live provider round-trip unverified).
- [ ] **`[ACTION REQUIRED]`** Rotate Super Admin password from seed default (`Admin@LibraryOS2026!`) after provisioning production DB, set `CRON_SECRET` & strong 32+ char secrets in Vercel, and enable MFA on Vercel/Neon/Razorpay/Cashfree accounts.
- [x] Rate limiting active via PostgreSQL `rate_limit_buckets` (`enforceRateLimit()`) on `/api/auth/{login,send-otp,verify-otp,register}`, `/api/student/login`, and public mobile check (`tests/integration/audit-hardening.test.ts` passed).
- [x] `src/middleware.ts` active enforcing cross-origin `Origin` CSRF validation and security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` in prod). *(Note: explicit `Content-Security-Policy` header not yet added in `middleware.ts`.)*
- [x] RBAC & cross-branch guards enforced (`GET /api/staff` owner-only, 0-branch fail-closed queries, branch ownership checks, safe soft-archive on staff delete).

## 3. Seat Concurrency, Payments & Subscriptions
- [x] Migrations `0013_audit_hardening.sql` & `0014_schema_sync_and_trigger_msg.sql` applied cleanly (adds `'CASHFREE'` check constraint, `checkout_orders`, `seat_holds`, `rate_limit_buckets`, immutability triggers, `enquiries.gender`, `demo_bookings.gender`).
- [x] Transactional seat hold (`seat_holds` + `uq_active_seat_hold`) implemented & concurrency conflict + hold conversion verified against PostgreSQL (`tests/integration/audit-hardening.test.ts` passed).
- [x] Daily attendance check-out (`PATCH /api/attendance`) preserves monthly `RESERVED` seat assignments (`seat_assignments`).
- [x] `POST /api/subscriptions/verify` and `POST /api/branches` verify Razorpay order/payment via `fetchRazorpayPayment()`, enforce single-use `checkout_orders`, and restrict `DEV_CHECKOUT` to `NODE_ENV !== "production"`.
- [ ] **`[UNVERIFIED IN PROD]`** Live Razorpay & Cashfree sandbox/production webhook & checkout end-to-end tests (`webhooks/student-payments`, `webhooks/razorpay`, and Cashfree v3 SDK modal verified in code/DB tests; live external gateway round-trip unverified).
- [x] `webhooks/student-payments`, `webhooks/razorpay`, and `webhooks/whatsapp` verify signatures fail-closed *before* writing dedup rows (`tests/unit/audit-hardening.test.ts` + DB tests passed).
- [x] Cash Drop Box dual verification (`CASH_PENDING` -> `CASH_UNDER_VERIFICATION` -> distinct verifier confirmation) and `FOR UPDATE` refund synchronization implemented (`tests/integration/enhancements.test.ts` passed).
- [x] Subscription expiry (`trialEndsAt`, `currentPeriodEnd`, `PAST_DUE` grace, `CANCELLED`) dynamically downgrades `getOrgEntitlements()` to `FREE` (`tests/integration/audit-hardening.test.ts` passed) + `/api/cron/sweeps` configured in `vercel.json`.

## 4. Storage, DPDP Compliance & Exports
- [x] Private `@vercel/blob` integration (`libraryos-media`) configured with proxy routes; `BLOB_READ_WRITE_TOKEN` must remain present in Vercel production env.
- [x] `POST /api/privacy/requests` (`DELETION_ANONYMIZE`) deletes storage objects and wipes `aadhaarDocKey`, `aadhaarLast4`, and `passwordHash`.
- [x] File uploads validate magic bytes (`tests/unit/audit-hardening.test.ts` passed), document downloads emit `X-Content-Type-Options: nosniff`, and CSV/XLSX exports escape spreadsheet formulas.

## 5. Performance, Monitoring, Backups & Testing
- [x] `finance/dashboard` KPI sums computed in SQL (`SUM`/`GROUP BY`) without `.limit(300)` truncation; `/api/health` reuses shared pool and omits `dbUser`/raw errors (`GET /api/health` -> `200`).
- [ ] **`[UNVERIFIED]`** External uptime monitor, Vercel Log Drain / Sentry error tracking, and Cron execution monitoring configured in production.
- [ ] **`[UNVERIFIED]`** Synthetic load tests (`loadtests/k6-libraryos.js` for 10–1,000 tenant workloads) executed against staging.
- [ ] **`[UNVERIFIED]`** PostgreSQL backup + PITR restoration drill executed and verified against Neon/Postgres.
- [x] Static checks, migrations, and unit+integration test suite (`tsc`, `eslint`, `vitest run`: 7 files, 40/40 tests, `next build`) passing cleanly locally.
- [ ] **`[UNVERIFIED]`** Headless browser Playwright suite (`npx playwright test` — blocked locally only because headless Chromium executable is not downloaded in `ms-playwright` cache).
- [ ] **`[APPROVAL GATE]`** Production deployment (`0013`–`0014` migrations on Neon + Vercel deploy) held pending explicit owner sign-off.
