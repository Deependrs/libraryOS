# LibraryOS India — Security Audit Report

**Scope:** Multi-Tenant Data Isolation, PostgreSQL RLS, Authentication, OTP, Sessions, Cookies, CSRF, RBAC, and File Storage Isolation.

---

## 1. Multi-Tenant Data Isolation

### Confirmed Protections (Verified Clean)
1. **Transaction-Scoped Tenant Variable (`src/db/client.ts:56-70`):** `withTenant(organizationId, fn)` opens a transaction on `getAppDb()` and runs `SELECT set_config('app.current_org_id', ${organizationId}, true), set_config('app.is_platform_admin', 'false', true)`. Because `is_local = true`, tenant scope is automatically cleared on transaction commit/rollback, preventing connection-pool bleed.
2. **Cookie-Derived Tenant Context (`src/server/auth/session.ts:207-236, 272-319`):** `ctx.organizationId` is always looked up server-side from HMAC-SHA256 hashed session tokens in `sessions`, never accepted from request headers, query params, or JSON bodies.
3. **Storage Key Prefixing & Traversal Protection (`src/server/storage/blob-driver.ts:12-18`):** All file keys are generated server-side under `orgs/${organizationId}/...` using `crypto.randomUUID()`, and `assertSafeStorageKey()` rejects `..` and non-`orgs/` paths. Private Vercel Blob objects (`access: "private"`) are never exposed directly to clients.

### Critical & High Multi-Tenant Risks
- **`F-001` [P0 — Potential Runtime Risk] Silent RLS Bypass via `neondb_owner` (`BYPASSRLS`):** Live `/api/health` connects as `neondb_owner`, and `migrate.ts:6-70` strips `CREATE ROLE libraryos_app` and grants if role creation fails. Any PostgreSQL role with `BYPASSRLS` / `neon_superuser` silently bypasses `FORCE ROW LEVEL SECURITY` on all 48 RLS-enabled tables. *(Live `pg_roles.rolbypassrls` status on Neon `NOT VERIFIED`.)*
- **`F-008` [P1 — Confirmed] 7 `organization_id`-Bearing Tables Lack RLS:** `organizations`, `trial_history`, `sessions`, `audit_logs`, `background_jobs`, `whatsapp_message_events`, `whatsapp_audit_logs`.
- **`F-008` [P1 — Confirmed] Routes/Services Calling `getAdminDb()` on Tenant Data:** `POST /api/subscriptions/cancel`, `activatePaidSubscription` (`/api/subscriptions/verify`), `GET/PATCH /api/organizations/current`, `getOrgEntitlements` (default when `tx` omitted — 8 route callers), `POST /api/webhooks/student-payments`, `processWhatsappWebhookEvents`, and `scheduleMembershipRenewalReminders`.
- **`F-009` / `F-010` [P1 — Confirmed] Cross-Branch Staff Leakage & Mutations:**
  - `GET /api/memberships` (`L43`) and `GET /api/whatsapp/messages` (`L26`) omit branch filtering when `allowedBranchIds.length === 0`.
  - `GET /api/cash-requests` (`L147-152`) omits `allowedBranchIds` filtering on `cashReconciliations`.
  - `GET /api/offers` (`L10-28`) and `GET /api/membership-plans` (`L21-39`) return org-wide records without branch restriction.
  - `POST /api/seats/release`, `POST /api/seats/transfer`, `POST/PATCH /api/attendance`, `POST /api/payments` (`finalizeVerifiedPayment`), and `POST /api/whatsapp/consents` do not verify target `seatId`/`studentId`/`membershipId` matches the authorized `branchId`.
  - `PATCH /api/whatsapp/onboarding` (`L115`) updates `whatsappAccounts` by `id` without `organizationId` predicate.

---

## 2. Authentication, Passwords, OTP & Sessions

| Control | Current Implementation | Verified Gaps / Findings |
|---|---|---|
| **Password Hashing** | `@node-rs/argon2` (`64 MiB`, `t=3`, `p=1`) in `src/lib/crypto.ts:5-21`. | `F-018`: `auth/login` (`L43, L96`) and `student/login` (`L43`) skip `verifyPassword` for missing/inactive users (timing oracle); `student/login` hashes across all matching org rows sequentially with no rate limit (CPU DoS). |
| **OTP Generation & Storage** | `crypto.randomInt(100000, 1000000)`, HMAC-SHA256 bound to `(purpose, target, code)`, 5 min TTL, 5 max attempts (`src/server/auth/otp.ts`). | `F-006`: `OTP_PROVIDER=console` only (logs plaintext OTPs; `"msg91"` / `"smtp"` unimplemented). `F-018`: 30s cooldown per target allows resetting 5-attempt counter every 30s; `verificationProof` is stateless and reusable for 15 minutes; `otpProof` login does not mark `mobileVerifiedAt`. |
| **Session Management** | 32-byte random token, HMAC-SHA256 stored in `sessions.token_hash`; 7d TTL (tenant/student), 12h TTL (admin); DB revocation on logout (`src/server/auth/session.ts`). | `F-018`: Prior sessions are not rotated or invalidated on password change/login; exported `clearSessionCookie()` omits student cookie (`L111`); `POST /api/auth/login` accepts suspended orgs (intentional for billing/tickets; enforced downstream). |
| **Cookies** | `httpOnly: true`, `sameSite: "lax"`, `secure: NODE_ENV === "production"`, `path: "/"`. | Adequate cookie flags; relies on `SameSite=lax` without explicit CSRF validation (`F-019`). |
| **Rate Limiting & Brute Force** | None (`REDIS_URL` unused). | `F-018`: Zero IP/account rate limiting on login, `verify-otp`, `register`, or public `/check-mobile`, `/book-demo`, `/enquiries`. |
| **Secret & Seed Hygiene** | Zod env schema in `src/lib/env.ts`; super admin seeded in `src/db/seed.ts:360`. | `F-006`: Hardcoded dev defaults for `SESSION_SECRET`, `OTP_HMAC_SECRET`, `TRIAL_FINGERPRINT_SECRET`, `ENCRYPTION_MASTER_KEY_HEX` allowed in production; default `Admin@LibraryOS2026!` seed fallback. |

---

## 3. RBAC Enforcement Audit

- **Server-Side Owner Enforcement Verified Clean On:** `POST/PATCH/DELETE /api/staff*`, `POST /api/branches` & `/checkout`, `GET /api/students/export`, `GET /api/reports/export` & `/organization`, `POST/PATCH /api/offers*` & `/broadcast`, `POST /api/subscriptions/{checkout,verify}`, `POST /api/payments/[id]/refund` (`ORG_OWNER` + `ACCOUNTANT`), and all 11 `/api/admin/*` routes (`requirePlatformAdminContext`).
- **Confirmed RBAC Bypasses (`F-009`, `F-010`, `F-011`, `F-017`):**
  1. `GET /api/staff` (`src/app/api/staff/route.ts:15`): No permission check; returns all staff emails and phones to any authenticated user (`STAFF` included).
  2. `POST /api/finance/fee-configs` (`L42`): Only requires `payments:write`, allowing `RECEPTIONIST` / `BRANCH_MANAGER` to alter org-wide gateway fee percentages.
  3. `PATCH /api/whatsapp/kill-switch` & `POST /api/whatsapp/accounts` & `POST /api/whatsapp/onboarding`: Only require `whatsapp:send`, letting `RECEPTIONIST` / `BRANCH_MANAGER` pause org-wide WhatsApp or attach WABA credentials.
  4. `POST /api/public/libraries/[slug]/register-student`: Unauthenticated `FormData` `staffMode=true` (`L70`) overrides `registrationSource` to `"STAFF"`.
  5. UI vs API Drift (`F-024`): `src/app/app/page.tsx:906-946` shows forbidden sidebar tabs to non-owner staff; conversely, `GET /api/staff` isn't restricted on the backend even though the UI hides staff management.

---

## 4. Storage & DPDP Privacy Security

- **DPDP Deletion Failure (`F-015`):** `POST /api/privacy/requests` (`DELETION_ANONYMIZE`, `src/app/api/privacy/requests/route.ts:100-120`) nulls `photoObjectKey` in DB without deleting storage objects, leaves `aadhaarDocKey`, `aadhaarLast4`, and `passwordHash` intact, and `ACCESS_EXPORT` returns `passwordHash`.
- **MIME & Content-Type Sniffing (`F-015`):** `student-docs.ts` and `branch-photos.ts` trust client `file.type` with no magic-byte check, allow PDFs for `"photo"` uploads, and serve inline without `X-Content-Type-Options: nosniff`.
- **Orphaned & Leaked Media (`F-015`):** `register-student` writes PII documents before duplicate/quota validation (`L141-178`); `/api/public/libraries/photos/[photoId]` and `/video/[branchId]` omit `branches.status = 'ACTIVE'`; unlisted `/video/[branchId]` caches with `public, max-age=3600` and blocks enrolled student sessions.

---

## 5. Priority Security Fixes Summary
1. Lock down Neon Postgres role (`NOBYPASSRLS`) + add RLS to remaining 7 tenant tables + remove `getAdminDb()` from tenant flows (`F-001`, `F-008`).
2. Fail closed on WhatsApp webhooks, payment webhook pre-auth inserts, Razorpay order verification, and `DEV_CHECKOUT` production block (`F-002`, `F-003`, `F-004`).
3. Enforce real OTP delivery & production secret startup checks + IP/account rate limiting + middleware CSRF/security headers (`F-006`, `F-018`, `F-019`).
4. Close all server-side RBAC, cross-branch IDOR, and DPDP file deletion gaps (`F-009`, `F-010`, `F-011`, `F-015`, `F-017`).
