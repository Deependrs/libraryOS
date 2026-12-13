# LibraryOS India — Performance & Scalability Audit

**Verification Status:** Runtime latency (P50/P95/P99), DB CPU/memory, pool saturation, and 10 / 100 / 500 / 1,000-tenant benchmarks are **NOT VERIFIED** (no synthetic k6 load run executed yet; scheduled after remediation in Phase 6). Findings below are **Confirmed Static Bottlenecks** observed in source code.

---

## 1. Confirmed Performance & Scalability Bottlenecks

### 1.1 Silent Truncation & JS Aggregation (`F-021` — P2)
- `src/app/api/finance/dashboard/route.ts`: Fetches up to `.limit(300)` `payments`, `.limit(150)` `paymentOrders`, `.limit(100)` `refunds`, `.limit(300)` `memberships`, and `.limit(300)` `whatsappMessages`, then calculates financial summary KPIs in Node.js memory. Same `.limit(200)` truncation pattern in `src/app/api/cash-requests/route.ts:58` and `.limit(1000)` / `.slice(0, 100)` in `src/app/api/reports/export/route.ts:48,96`.
- **Fix:** Replace JS loops with PostgreSQL `SUM(...)` / `COUNT(*)` / `GROUP BY` queries and server-side pagination for detail rows.

### 1.2 Synchronous N+1 Loops & Lock-Holding External HTTP (`F-016`, `F-025` — P1/P2)
- `src/app/api/offers/[id]/broadcast/route.ts:89-131`: Inserts `student_offer_inbox` one row per student, then awaits `queueAndSendWhatsappMessage()` synchronously inside the HTTP handler. Each call opens a separate `withTenant()` transaction, acquires `FOR UPDATE` on `tenant_whatsapp_wallets`, and calls Meta/BSP `fetch()` with **no timeout** (`AbortSignal` missing). At 200+ students, serverless request timeouts (10s–60s) and wallet lock contention occur.
- `src/server/whatsapp/service.ts:710-764` (`scheduleMembershipRenewalReminders`): Loads **all** active memberships across all tenants without pagination or date-window filter and processes sequentially.
- `src/app/api/students/import/route.ts:199-226`: Performs up to 4,000 sequential single-row `INSERT`s (`students` + `notification_preferences`) inside one transaction with no max upload size guard.

### 1.3 Connection Pool & Serverless Cold/Hot Overhead (`F-023`, `F-044` — P2/P3)
- `src/app/api/health/route.ts:15`: Creates and tears down an unpooled `postgres(dbUrl, { max: 1, connect_timeout: 3 })` client on every health probe instead of reusing `getAppSql()`.
- `src/db/client.ts:11-42`: Uses `max: 3` (`getAppSql`) + `max: 2` (`getAdminSql`) per Vercel serverless lambda with default `prepare: true`. Compatibility with Neon's PgBouncer transaction pooler (`prepare: false`) and behavior under concurrent lambda scaling are **NOT VERIFIED**.
- `src/server/storage/branch-video.ts:38`: Buffers up to `50 MB` videos in serverless function RAM before upload.

### 1.4 CPU DoS on Unbounded Argon2 Verification (`F-018` — P2)
- `src/app/api/student/login/route.ts:43-47`: Loops `verifyPassword()` (Argon2id `64 MiB`, `t=3`) across all student rows matching a mobile number across organizations, with zero rate limiting. Automated bursts can saturate Node CPU/memory.

### 1.5 Frontend Request Waterfalls (`F-044` — P3)
- `src/app/app/page.tsx:376-408`: `loadBranchData` fires 6 parallel `fetch` calls regardless of active tab/role permissions, and `loadInitial` depends on `selectedBranchId` (`L380`), re-fetching `/api/organizations/current` and `/api/branches` redundantly on initial load.

---

## 2. Existing Load Test Coverage (`F-041`)
- `loadtests/k6-libraryos.js` (27 lines) only exercises `GET /api/health` and `GET /api/openapi.json` (`1` endpoint each), providing zero coverage of multi-tenant reads, seat allocation contention, student registration, or dashboard aggregations.
- Plan for Phase 6: Expand k6 scripts (against isolated local/staging environment, never production customer data) to capture real P50/P95/P99 latency, error rates, and connection pool behavior before scoring Performance & Scalability.
