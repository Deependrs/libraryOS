# LibraryOS India — Database Architecture & PostgreSQL RLS Audit

**Target:** `src/db/` (`client.ts`, `migrate.ts`, `seed.ts`, `reset.ts`, `schema/*.ts`, `migrations/0001`–`0012`)

---

## 1. PostgreSQL RLS Coverage & Neon `BYPASSRLS` Risk

### RLS Policy Inventory
- **48 Tables Protected (`ENABLE` + `FORCE ROW LEVEL SECURITY`):**
  - `0001_initial.sql:728-774` (30 tables): `organization_settings`, `organization_subscriptions`, `subscription_invoices`, `subscription_payments`, `subscription_events`, `usage_counters`, `users`, `user_roles`, `user_branch_access`, `branches`, `seat_categories`, `seats`, `students`, `membership_plans`, `memberships`, `seat_assignments`, `attendance`, `payments`, `payment_allocations`, `payment_transactions`, `refunds`, `receipts`, `whatsapp_accounts`, `whatsapp_templates`, `notification_preferences`, `notification_jobs`, `whatsapp_messages`, `library_settings`, `support_tickets`, `data_privacy_requests`.
  - `0002` (1): `student_extension_requests`.
  - `0003` (1): `branch_photos`.
  - `0004` (3): `library_offers`, `offer_broadcasts`, `student_offer_inbox`.
  - `0005` (1): `demo_bookings`.
  - `0007` (7): `enquiries`, `enquiry_followups`, `payment_gateway_fee_configs`, `payment_orders`, `cash_payment_requests`, `cash_collections`, `cash_reconciliations`.
  - `0009` (5): `tenant_whatsapp_wallets`, `whatsapp_wallet_ledger`, `whatsapp_usage_records`, `whatsapp_provider_costs`, `whatsapp_consents`.
- **7 `organization_id` Tables WITHOUT RLS (`F-008`):** `organizations`, `trial_history`, `sessions`, `audit_logs`, `background_jobs`, `whatsapp_message_events`, `whatsapp_audit_logs`.
- **15 Global / Platform Tables WITHOUT RLS:** `platform_admins`, `subscription_plans`, `plan_features`, `billing_webhooks`, `roles`, `permissions`, `role_permissions`, `otp_verifications`, `announcements`, `payment_webhook_events`, `whatsapp_provider_accounts`, `whatsapp_platform_controls`, `whatsapp_plan_entitlements`, `whatsapp_rate_cards`, `whatsapp_monthly_invoices` (+ `schema_migrations`).
- **Over-Broad Role Grants (`F-008`):** `0001_initial.sql:722-724` grants `SELECT, INSERT, UPDATE, DELETE ON ALL TABLES` and `ALTER DEFAULT PRIVILEGES` to `libraryos_app`, exposing `platform_admins` (`password_hash`, `totp_secret_enc`), `sessions`, `otp_verifications`, `billing_webhooks`, and `whatsapp_provider_accounts` (`credentials_enc`). Meanwhile `0009_whatsapp_platform_billing.sql` lacks explicit `GRANT ... TO libraryos_app`.

### Critical Neon Execution Risk (`F-001`)
1. `src/db/migrate.ts:37-52, 70` catches `CREATE ROLE libraryos_app ... NOBYPASSRLS` permission errors and strips role/grant DDL when `hasAppRole === false`.
2. Production `https://libraryos-india.vercel.app/api/health` returned `"dbUser": "neondb_owner"`.
3. In Neon PostgreSQL, `neondb_owner` carries `neon_superuser` / `BYPASSRLS`, which overrides `FORCE ROW LEVEL SECURITY` (`0001:766`) silently without error.
4. *(Live `pg_roles.rolbypassrls` on the Neon database: **NOT VERIFIED** — requires privileged query check.)*

---

## 2. Constraints, Relationships & Schema Drift

### Confirmed Broken Constraint (`F-005` — P0)
- `0001_initial.sql:472`:
  `payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'UPI_MANUAL', 'BANK_TRANSFER', 'CARD_MANUAL', 'RAZORPAY', 'OTHER_GATEWAY'))`
- `'CASHFREE'` is missing, causing `POST /api/payments`, `POST /api/student/payments/verify`, and `POST /api/webhooks/student-payments` to throw PostgreSQL `23514` CHECK violations on every Cashfree payment.

### Seat Exclusion & Shift Constraints (`F-013`)
- `excl_reserved_seat_overlap` (`0001_initial.sql:436-442`) uses `EXCLUDE USING gist (seat_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status = 'ACTIVE' AND assignment_type = 'RESERVED')`, and `uq_seat_active_non_reserved` (`L447-449`) enforces 1 active `NON_RESERVED` row per `seat_id`.
- **Gaps:**
  - `seat_assignments` has no `shift` column -> Morning + Evening students cannot share a reserved seat.
  - Nothing prevents one `student_id` from holding multiple concurrent `ACTIVE` assignments, or simultaneous `RESERVED` + `NON_RESERVED` assignments on the same `seat_id`.
  - No hold/exclusion exists on `payment_orders.seat_id` or `cash_payment_requests.seat_id` during checkout.
  - `memberships/[id]/renew` and `extension-requests/[id]` update `seat_assignments.ends_at` without catching `23P01` (`exclusion_violation`).

### Missing FKs, Unique Indexes & Schema Drift (`F-026`, `F-027`, `F-030`)
- Missing FKs on `branches.manager_user_id`, `payments.payment_order_id`, `payments.cash_payment_request_id`, `whatsapp_messages.{wallet_ledger_id,rate_card_id}`, and non-composite FKs (child tables reference `(id)` rather than `(organization_id, id)`).
- Drizzle `src/db/schema/` omits `.references()` present in SQL for 10 columns (`library.ts:204,205,237,264,292,338,366,474`; `finance.ts:44,103`; `auth.ts:104`).
- Missing CHECK constraints on `students.gender` / `seats.occupant_gender` (`0010`), `whatsapp_accounts.provider_type`, `whatsapp_templates.category`, `whatsapp_messages.{message_category,billing_status}` (`0009`), `memberships.selected_shift` (`0006`), `cash_collections.collection_method` (`0007`), `whatsapp_audit_logs.actor_type` (`0009`), and `'STUDENT'` missing from `audit_logs_actor_type_check` (`0001:679`).
- Missing partial/unique indexes: `library_offers(organization_id, promo_code)`, `whatsapp_provider_accounts(provider_type) WHERE is_default`, `whatsapp_rate_cards` non-overlap, `whatsapp_messages(organization_id, idempotency_key)`, `cash_reconciliations(organization_id, branch_id, reconciliation_date)`, `membership_plans(organization_id, branch_id, name)`.
- Immutability trigger holes: `receipts` only blocks `DELETE` (`UPDATE` allowed); `payments` allows mutating `status`, `gateway_fee_paise`, `net_settlement_paise`, `external_reference`, `organization_id`, `branch_id`; `payment_allocations`, `refunds`, and `audit_logs` have no triggers.

---

## 3. Cascading Deletes & `DELETE /api/staff/[id]` Bug (`F-015`, `F-030`)

1. **`DELETE /api/staff/[id]` (`src/app/api/staff/[id]/route.ts:168-215`):** Checks only 5 tables before `tx.delete(users)` (`L211-213`), ignoring 9 other `NO ACTION` FK columns (`payments.recorded_by`, `memberships.created_by`, `seat_assignments.assigned_by`, `attendance.recorded_by`, `refunds.approved_by`, `student_extension_requests.reviewed_by`, `library_offers.created_by`, `offer_broadcasts.sent_by`, `enquiry_followups.created_by`). Any operational staff member cannot be deleted without a 500 FK error. Also `tx.delete(sessions)` (`L159`) omits `organizationId`.
2. **`organizations` Hard-Delete Conflict:** `ON DELETE CASCADE` on `payments`, `payment_transactions`, `receipts`, `whatsapp_wallet_ledger`, and `whatsapp_usage_records` triggers `BEFORE DELETE` immutability exceptions whenever any financial/WhatsApp row exists, and `cash_collections` enforces `ON DELETE RESTRICT` (`0007:165-166`).

---

## 4. Connection Pooling, Query Safety & Backup Verification

- **Pooling (`src/db/client.ts:11-42`):** `getAppSql()` (`max: 3` on Vercel / `20` local) + `getAdminSql()` (`max: 2` on Vercel / `5` local), `idle_timeout: 20`, `connect_timeout: 10`. Uses `ssl: isLocal ? false : "prefer"` (weak — should be `"require"`) and default `prepare: true` (PgBouncer transaction-mode compatibility `NOT VERIFIED` on live Neon pooler). `/api/health` (`route.ts:15`) spawns a fresh `postgres()` connection per request instead of reusing the pool.
- **`withPlatformAdmin()` (`client.ts:75-83`):** Dead code (0 callers); admin routes use `getAdminDb()`.
- **Backup & Restore (`scripts/backup.sh`, `scripts/restore.sh`):** Shell scripts exist (`F-040`), but Neon Point-In-Time Recovery settings and actual database restoration have **NOT VERIFIED** execution.
