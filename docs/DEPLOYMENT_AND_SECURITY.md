# Deployment, Operations & Security Checklist

## 1. Free Open-Source Dev Tools vs. Paid Production Services

### Local Development (`₹0`, Free OSS)
- PostgreSQL 16 (or 18), Redis 7, MinIO (S3-compatible), Mailpit (SMTP capture) via `docker-compose.yml`
- Vitest, Playwright, k6, Drizzle Kit

### Production Services Requiring Payment
1. **Cloud Compute & Managed Database (Mumbai `ap-south-1`):** Next.js web replicas + worker container + Managed PostgreSQL with PgBouncer & WAL PITR backups.
2. **Object Storage:** AWS S3 (`ap-south-1`) or Cloudflare R2 for student photos, imports, and PDF receipts.
3. **India SMS OTP & TRAI DLT Registration:** Mandatory DLT entity/template registration + Indian SMS gateway (e.g., MSG91 / Kaleyra / AWS SNS) per-SMS billing.
4. **Meta WhatsApp Business Cloud API:** Per-conversation/template charges billed by Meta in INR.
5. **Razorpay:** Payment gateway fee (~2% + GST) on SaaS subscriptions and student online fee payments.
6. **Observability:** Sentry / Grafana Cloud (beyond free starter quotas).

## 2. Production Deployment Steps
1. Copy `.env.example` to `.env` and set strong random 32+ byte secrets (`SESSION_SECRET`, `OTP_HMAC_SECRET`, `TRIAL_FINGERPRINT_SECRET`, `ENCRYPTION_MASTER_KEY_HEX`).
2. Run `npm run db:migrate` (connects as `DATABASE_ADMIN_URL`) and `npm run db:seed`.
3. Ensure runtime `DATABASE_URL` uses the non-superuser `libraryos_app` role (`NOBYPASSRLS`).
4. Build and start Web (`npm run build && npm start`) and Worker (`npm run worker`).
5. Configure Razorpay webhook -> `https://<domain>/api/webhooks/razorpay` and Meta WhatsApp webhook -> `https://<domain>/api/webhooks/whatsapp`.
6. Enable automated daily backups (`scripts/backup.sh`) + continuous WAL archiving.

## 3. Security & DPDP Checklist
- [x] Non-superuser DB role (`libraryos_app` with `NOBYPASSRLS`) enforced at runtime
- [x] Transaction-scoped `SET LOCAL app.current_org_id` via `withTenant()`
- [x] `FORCE ROW LEVEL SECURITY` enabled on all 30+ tenant-owned tables
- [x] Argon2id password hashing + HttpOnly/SameSite=Lax session cookies
- [x] AES-256-GCM envelope encryption for BYO WhatsApp access tokens
- [x] Immutable financial triggers preventing deletion/amount tampering on `payments` & `payment_transactions`
- [x] Concurrency-safe seat allocations via `btree_gist` exclusion constraint & partial unique index
- [x] DPDP access export & PII anonymization workflow preserving statutory financial records
- [ ] Legal counsel & third-party penetration review completed prior to public commercial launch
