# LibraryOS India — Payment, Ledger & Subscription Integrity Audit

**Scope:** Student Online Payments (Razorpay & Cashfree), Cash Drop Box Workflow, Manual Fee Entry, Webhooks, Ledger Immutability, Refunds, Financial Dashboard, and SaaS Subscription Billing.

---

## 1. Confirmed Financial & Ledger Failures (`P0` / `P1`)

### 1.1 Broken Cashfree DB Constraint (`F-005` — P0)
- `0001_initial.sql:472` restricts `payments.payment_method` to `('CASH', 'UPI_MANUAL', 'BANK_TRANSFER', 'CARD_MANUAL', 'RAZORPAY', 'OTHER_GATEWAY')`.
- `src/app/api/payments/route.ts:90`, `src/app/api/student/payments/verify/route.ts:78`, and `src/app/api/webhooks/student-payments/route.ts:120` attempt to insert `paymentMethod: "CASHFREE"` -> guaranteed PostgreSQL CHECK failure.

### 1.2 Subscription & Branch Razorpay Order Tampering / Replay (`F-003` — P0)
- **Subscriptions (`src/app/api/subscriptions/verify/route.ts:51-105`):** Verifies only HMAC `orderId|paymentId`. Never stores `initiatePlanCheckout` orders in DB or calls Razorpay API to check `amount === totalPaise`, `notes.organization_id`, or `notes.plan_id`. A ₹999 (or ₹10) Razorpay payment signature can activate `BUSINESS` `ANNUAL` (₹34,990). Also `DEV_CHECKOUT` (L65) omits `NODE_ENV === "production"`, and altering client `paymentRef` (L104) allows replaying one `checkoutProof`.
- **Branches (`src/app/api/branches/route.ts:135-145`):** Only verifies Razorpay HMAC signature without binding order purpose (`BRANCH_REGISTRATION`), amount (`58882`), or preventing replay across multiple branch creations.

### 1.3 Webhook Event-ID Poisoning & Amount/Status Gaps (`F-004` — P0)
- Both `POST /api/webhooks/student-payments` (`L54-74`) and `POST /api/webhooks/razorpay` -> `processRazorpayWebhookIdempotent` insert `(provider, providerEventId)` into deduplication tables **before** rejecting invalid signatures (`status: "IGNORED"`). Unauthenticated attackers can pre-consume real `providerEventId`s so subsequent signed gateway deliveries are silently dropped (`{ deduplicated: true, processed: false }`).
- Fallback `eventId`s (`rzp_${Date.now()}`, Cashfree `order_id` fallback at `L38`), missing `amount` comparison against `payment_orders.amount_paise` (both Razorpay & Cashfree in webhook and `fetchCashfreeOrderStatus` in `gateways.ts:136-161`), and overwriting `PAID` orders with `FAILED` events (`L145-153`).
- `processRazorpayWebhookIdempotent` (`subscriptions/service.ts:434`) hardcodes GST extraction `Math.round(amountPaise / 1.18)` and ignores `payment.failed` / subscription events.

### 1.4 Payment Settlement & Allocation Bugs (`F-012` — P1)
- `finalizeVerifiedPayment()` (`src/server/finance/payment-settlement.ts`):
  - Queries `payments.idempotencyKey` without catching `23505` (`uq_payments_org_idempotency`), causing 500s when `/student/payments/verify` and `/webhooks/student-payments` race concurrently.
  - Locks neither `memberships` (`FOR UPDATE` missing) nor verifies `mem.studentId === params.studentId` or `mem.branchId === params.branchId` (`L168-169`).
  - Any positive payment on an already `PAID` membership unconditionally extends `endDate` by **30 days** (`addDaysISO(anchor, 29)`, L193) regardless of plan duration (`DAILY`, `WEEKLY`, `QUARTERLY`, `ANNUAL`) and skips extending `seat_assignments.endsAt`.
  - Overpayments on `UNPAID`/`PARTIAL` memberships are swallowed into `amountPaidPaise` with no advance ledger balance.
  - Calls `allocateSeatTransactional` without `startsAt`/`endsAt` (`L238-245`), defaulting seat assignment end date to `now + 30d` instead of membership `[startDate, endDate]`.
  - Combined with `F-007`: when online self-registration lacks a seat hold and `allocateSeatTransactional` throws `409 SEAT_CONFLICT`, the entire payment/receipt DB transaction rolls back after the gateway already captured money.

### 1.5 Staff Payment Forgery & Cash Drop Box Bypass (`F-011` — P1)
- `POST /api/payments` (`L113-145`) accepts `RAZORPAY` / `CASHFREE` / `OTHER_GATEWAY` from staff with any arbitrary string `externalReference` and records `verificationSource: "GATEWAY_VERIFIED"`.
- `PATCH /api/cash-requests/[id]` (`L113-126`) only blocks same-user verification when `status === "CASH_UNDER_VERIFICATION"`; sending `CONFIRM_CASH_RECEIVED` directly from `CASH_PENDING` bypasses dual verification, and `expiresAt` / `FOR UPDATE` are ignored.

### 1.6 Double-Refund Race & Ledger Immutability Holes (`F-012`, `F-030` — P1/P3)
- `POST /api/payments/[id]/refund` (`L25-82`) lacks `FOR UPDATE`, never checks `payment.status === 'COMPLETED'`, never filters `refunds.status = 'COMPLETED'`, never calls Razorpay/Cashfree Refund APIs, and **never reduces `memberships.amountPaidPaise`, reverts `paymentStatus`, or releases seats**.
- SQL Triggers (`0001_initial.sql:534-567`): `payment_transactions` is strictly append-only; however `receipts` only blocks `DELETE` (not `UPDATE`), `payments` only blocks updates to 4 columns (`status`, `external_reference`, `gateway_fee_paise`, `organization_id`, `branch_id` remain mutable via SQL `UPDATE`), and `payment_allocations` & `refunds` have zero immutability triggers.

---

## 2. Subscription Enforcement & Financial Reporting (`F-014`, `F-021`)

- **Ignored Expiry/Cancellation (`src/server/entitlements/engine.ts:122-208`):** `assertFeatureEnabled` & `assertAndIncrementQuota` check `organizationStatus === "SUSPENDED"` only, ignoring `TRIALING` expiry (`trialEndsAt`), `PAST_DUE`/`EXPIRED`/`CANCELLED` statuses, and `cancelAtPeriodEnd: true` (`subscriptions/cancel/route.ts:30`).
- **Truncated Financial KPIs (`src/app/api/finance/dashboard/route.ts:85-325`):** Loads at most 300 payments, 100 refunds, and 300 memberships, then sums metrics in JS without filtering payment `status` or subtracting branch refunds.
- **Receipts (`src/server/finance/receipt-pdf.ts`):** When `totalAllocated < payment.amountPaise`, `receiptSnapshot.allocations` omits the unallocated portion; receipts never indicate post-issuance refunds; Docker standalone builds omit `assets/fonts/NotoSansDevanagari-Regular.ttf` (`F-024`).
