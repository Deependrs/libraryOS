import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms & Conditions — ChapterAtoZ",
  description:
    "Platform terms for study library owners, branch staff, and students using ChapterAtoZ and ChapterAtoZ Libraries.",
};

export default function TermsPage() {
  return (
    <div className="ledger-shell">
      <header className="border-b border-[var(--line)] bg-[var(--card)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 sm:px-8 py-4">
          <Link href="/" className="ledger-focus ledger-display text-xl text-[var(--ink)]">
            Chapter<span className="text-[var(--primary)]">AtoZ</span>
          </Link>
          <Link
            href="/"
            className="ledger-focus text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            ← Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-8 py-12 space-y-6">
        <p className="ledger-mono text-[11px] uppercase tracking-[0.16em] text-[var(--primary)]">
          Platform Terms
        </p>
        <h1 className="ledger-section-title ledger-display text-[var(--ink)]">
          Terms and Conditions
        </h1>
        <div className="ledger-card rounded-2xl p-6 sm:p-8 space-y-5 text-sm text-[var(--ink)] leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--primary-deep)]">
              1. Library Listings &amp; Enquiries
            </h2>
            <p className="text-[var(--muted)]">
              Library owners manage their own seat inventory, shift timings, and monthly fee rates.
              Submitting a student enquiry sends your request to the selected library branch and does
              not confirm a seat allocation unless verified and activated by that library or backed
              payment confirmation.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--primary-deep)]">
              2. Manual Fee Payments &amp; Receipts
            </h2>
            <p className="text-[var(--muted)]">
              ChapterAtoZ Libraries does not enforce mandatory AutoPay mandates for monthly student fees.
              Supported payment methods (such as UPI or Cash) are recorded per branch and reflect the
              verification status confirmed by the payment gateway or branch desk.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--primary-deep)]">
              3. Subscription Plans &amp; Quotas
            </h2>
            <p className="text-[var(--muted)]">
              Owner plan quotas (branches, seats, active students, and staff accounts) apply per
              organization tier. Owners remain responsible for lawful collection and verification of
              member details within their branches.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
