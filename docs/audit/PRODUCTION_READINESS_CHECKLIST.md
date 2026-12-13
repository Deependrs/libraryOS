# LibraryOS India — Production Readiness Checklist

Use this launch gate before onboarding paying libraries or enabling live gateway settlements. Items marked **`[UNVERIFIED]`** must be executed and evidenced in Phase 6–7.

---

## 1. Multi-Tenant Data Isolation & PostgreSQL Security
- [ ] Dedicated non-owner `libraryos_app` role (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) provisioned on production Neon PostgreSQL (`F-001` — currently `neondb_owner` observed on `/api/health`).
- [ ] Automated startup/test check confirming `rolbypassrls = false` and `rolsuper = false` for runtime `DATABASE_URL` (`F-001`).
- [ ] RLS enabled + forced on `organizations`, `trial_history`, `sessions`, `audit_logs`, `background_jobs`, `whatsapp_message_events`, `whatsapp_audit_logs` (`F-008`).
- [ ] Zero tenant operations calling `getAdminDb()` (`subscriptions/*`, `organizations/current`, `webhooks/student-payments`, `whatsapp/service.ts`, `assertFeatureEnabled` callers refactored to `withTenant()`, `F-008`).
- [ ] Cross-tenant integration tests (Tenant A vs Tenant B: `SELECT`, `INSERT`, `UPDATE`, `DELETE`) executed and passing under restricted `libraryos_app` role `[UNVERIFIED]`.

## 2. Authentication, OTP, Sessions & RBAC
- [ ] Production env validator blocks default `SESSION_SECRET`, `OTP_HMAC_SECRET`, `TRIAL_FINGERPRINT_SECRET`, `ENCRYPTION_MASTER_KEY_HEX`, and `OTP_PROVIDER=console` (`F-006`).
- [ ] Real OTP provider (`MSG91` SMS and/or `SMTP` email) implemented, configured in Vercel env vars, and end-to-end OTP delivery verified `[UNVERIFIED]`.
- [ ] Super Admin default seeded password rotated from `Admin@LibraryOS2026!` (`F-032`) and MFA/2FA enabled on Vercel & Admin accounts.
- [ ] Rate limiting active on `/api/auth/{login,send-otp,verify-otp,register}`, `/api/student/login`, and `/api/public/*` (`F-018`).
- [ ] `src/middleware.ts` active enforcing `Origin` CSRF validation and security headers (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `F-019`).
- [ ] Negative RBAC & cross-branch HTTP tests passing for `STAFF`, `RECEPTIONIST`, `ACCOUNTANT`, `BRANCH_MANAGER`, 0-branch users, and `ORG_OWNER` (`F-009`, `F-010`, `F-011`).

## 3. Seat Concurrency, Payments & Subscriptions
- [ ] Migration `0013` applied adding `'CASHFREE'` to `payments_payment_method_check` (`F-005`).
- [ ] Transactional seat hold implemented on `register-student` + concurrency stress test proving no double-booking or lost paid orders (`F-007`, `F-013`).
- [ ] Daily attendance check-out (`PATCH /api/attendance`) preserves monthly `RESERVED` seat assignments (`F-013`).
- [ ] `POST /api/subscriptions/verify` and `POST /api/branches` verify Razorpay order/payment via Razorpay API (`amount`, `status`, `notes.organization_id`, single-use consumption) and block `DEV_CHECKOUT` in production (`F-003`).
- [ ] `webhooks/student-payments`, `webhooks/razorpay`, and `webhooks/whatsapp` fail closed on missing/invalid signatures *before* writing dedup event IDs (`F-002`, `F-004`).
- [ ] Cash Drop Box dual verification enforced (`CASH_PENDING` -> `CASH_UNDER_VERIFICATION` -> distinct verifier `CONFIRM_CASH_RECEIVED`, `F-011`).
- [ ] Refunds locked `FOR UPDATE`, synced with membership balance/status, and verified without double-refund race (`F-012`).
- [ ] Subscription expiry (`trialEndsAt`, `currentPeriodEnd`, `cancelAtPeriodEnd`, `PAST_DUE`) enforced in `getOrgEntitlements()` + automated Cron sweep configured (`F-014`, `F-025`).

## 4. Storage, DPDP Compliance & Exports
- [ ] `BLOB_READ_WRITE_TOKEN` verified in production Vercel environment with private Blob store (`libraryos-media`).
- [ ] `POST /api/privacy/requests` (`DELETION_ANONYMIZE`) deletes storage objects and wipes `aadhaarDocKey`, `aadhaarLast4`, and `passwordHash` (`F-015`).
- [ ] File uploads validate magic bytes, inline downloads emit `X-Content-Type-Options: nosniff`, and CSV/XLSX exports neutralize spreadsheet formulas (`F-015`, `F-020`).

## 5. Performance, Monitoring, Backups & Testing
- [ ] `finance/dashboard` KPI sums computed in SQL without `.limit(300)` truncation (`F-021`).
- [ ] `/api/health` reuses pool, omits `dbUser`/raw errors, and external uptime monitor (e.g., BetterStack / Vercel Checks) configured (`F-023`).
- [ ] Error monitoring (e.g., Sentry / Vercel Log Drains + alerting) configured `[UNVERIFIED]`.
- [ ] `vercel.json` Cron configured for `/api/cron/sweeps` (trial expiry, subscription cancellations, membership expiry, renewal reminders, `F-025`).
- [ ] Synthetic load tests (`k6` for 10–1,000 tenant workloads) executed against staging `[UNVERIFIED]` (`F-041`).
- [ ] PostgreSQL backup + PITR restoration drill executed and verified (`scripts/backup.sh` / `scripts/restore.sh` or Neon branch PITR `[UNVERIFIED]`, `F-040`).
- [ ] Rollback procedure documented (Vercel `vercel rollback <deployment-url>` + reversible additive SQL migrations without destructive drops before validation).
- [ ] Full `typecheck`, `lint`, unit, integration, and Playwright E2E suites passing in CI after final fixes `[UNVERIFIED]`.
