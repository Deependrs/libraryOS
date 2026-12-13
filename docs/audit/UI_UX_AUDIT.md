# LibraryOS India — UI/UX, Accessibility & Localization Audit

**Scope:** Responsive Layouts, Owner/Staff/Student/Public Portals, Seat Map & Admission Flows, Payment UX, Loading/Error/Empty States, Accessibility, and English/Hindi (`en`/`hi`) Localization.

---

## 1. Confirmed Usability, Functional & UI/API Mismatch Findings

### 1.1 Broken Student Cashfree Checkout Flow (`F-024` — P2)
- **File:** `src/components/student/StudentMonthlyBillingCard.tsx:176-180`
- **Evidence:** When `create-order` returns a Cashfree session (`payment_session_id`), the UI only displays a static message (`Cashfree Order ... created (Session ID: ...). Complete payment & verify.`) with **no Cashfree JS SDK modal/redirect launcher** and no verification trigger (unlike Razorpay Checkout wired earlier in the component).

### 1.2 Staff Dashboard Forbidden Tabs & Silent Fetch Failures (`F-024`, `F-044` — P2/P3)
- **File:** `src/app/app/page.tsx` (`L376-408`, `L433-471`, `L906-946`, `L3250-3256`)
- **Evidence:**
  1. Sidebar navigation renders all 16 tabs unconditionally regardless of user permissions (owner-only/restricted tabs trigger forbidden actions or empty errors when clicked by `STAFF`/`RECEPTIONIST`).
  2. `privacy` tab (`L3250-3256`) is a stub displaying developer instructions (`POST /api/privacy/requests`) instead of an operational UI.
  3. Multiple `fetch(...).then(...)` chains (`L433-471`) omit `.catch()` and error state feedback, silently failing on network/API errors.

### 1.3 Plan Quota Copy & Super Admin Link (`F-035`, `F-036` — P3)
- `src/app/page.tsx:60` advertises Business plan `"3,000 WhatsApp/mo + API Access"`, matching `whatsapp_plan_entitlements` (`3000`, `seed.ts:389`) but contradicting `plan_features.max_whatsapp_monthly` (`1500`, `seed.ts:108`).
- `src/app/page.tsx:112-115` includes a `Super Admin` link directly in the public top navigation bar.

### 1.4 DOM XSS in QR Poster Print Helper (`F-022` — P2)
- `src/components/admin/LibraryQrCard.tsx:93-119`: `handlePrintPoster()` writes `libraryName` and `branchName` unescaped directly into `w.document.write(...)`.

### 1.5 Stale E2E Test Suite (`F-024` — P2)
- `tests/e2e/smoke.spec.ts:6` expects link text `/Start 7-Day Free Trial/i`, whereas `src/app/page.tsx` uses `"List Your Library"` (`L121`) and `"Owners: 7-Day Free Trial"` (`L203`).

---

## 2. Hindi (`hi`) & English (`en`) Localization Audit (`F-024`)

- **Coverage Gap:** `messages/en.json` and `messages/hi.json` contain **47 keys** across 4 namespaces (`common`, `nav`, `dashboard`, `auth`).
- Only **4 routes** call `useTranslations`: `src/app/admin/login/page.tsx`, `src/app/app/page.tsx`, `src/app/login/page.tsx`, and `src/app/register/page.tsx`.
- **0% i18n coverage** on `/`, `/staff`, `/student`, `/student/login`, `/libraries`, `/libraries/[slug]/*`, `/admin`, `/app/branches/new`, and all components under `src/components/{admin,student,superadmin}/*`. `<LanguageSwitcher />` is only mounted in `src/app/app/page.tsx:1040`.
- Mixed hardcoded strings appear inside translated pages (`app/page.tsx:919-932` English nav labels, `L1133` `"Empty / Vacant Seats (Khali)"`; `student/page.tsx:206` `"Aaj aapke renewal ki date hai!"`).
- **Docker Hindi PDF Regression (`F-024`):** `receipt-pdf.ts:88-96` relies on `assets/fonts/NotoSansDevanagari-Regular.ttf`, which is omitted from `Dockerfile` `COPY` instructions (`L21-25`).
- **Devanagari Visual Overflow Check:** Runtime tablet/mobile viewport rendering in Hindi (`360px`–`1280px`) is **NOT VERIFIED** yet (will be executed in Phase 6 Playwright responsive checks).

---

## 3. Mobile Responsiveness & Accessibility Audit (`F-024`, `F-043`)

- **Mobile Sidebar Stacking:** `src/app/app/page.tsx:954` uses `<aside className="w-full md:w-68 ...">`, stacking all 16 vertical navigation items above workspace content on mobile phones instead of a collapsible mobile drawer.
- **Modal Accessibility:** Custom overlays (`app/page.tsx:1948`, `libraries/[slug]/page.tsx:592`) lack `role="dialog"`, `aria-modal="true"`, and Escape/focus-trap handling (`0` ARIA modal matches in `src/`).
- **Hidden File Inputs:** `src/app/libraries/[slug]/join/page.tsx:479,498` hides photo/Aadhaar `<input type="file">` controls with `className="hidden"` instead of `sr-only`, blocking keyboard focus.
