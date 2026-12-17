import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — ChapterAtoZ",
  description:
    "How ChapterAtoZ and ChapterAtoZ Libraries collect, isolate, and protect student, staff, and library owner data.",
};

export default function PrivacyPage() {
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
          Legal &amp; Data Protection
        </p>
        <h1 className="ledger-section-title ledger-display text-[var(--ink)]">Privacy Policy</h1>
        <div className="ledger-card rounded-2xl p-6 sm:p-8 space-y-5 text-sm text-[var(--ink)] leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--primary-deep)]">
              1. Multi-Tenant Data Isolation
            </h2>
            <p className="text-[var(--muted)]">
              ChapterAtoZ Libraries uses PostgreSQL Row-Level Security (RLS) so student enquiries, member
              profiles, payment ledgers, and branch rosters of each registered library remain
              isolated from other organizations.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--primary-deep)]">
              2. Verification &amp; Contact Information
            </h2>
            <p className="text-[var(--muted)]">
              Email addresses used for registration OTP verification are stored as hashed tokens with
              limited expiry windows. Mobile numbers and email addresses collected during student
              onboarding are accessible only to the library you register or enquire with.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--primary-deep)]">
              3. Public Listings vs. Private Records
            </h2>
            <p className="text-[var(--muted)]">
              Only library branch metadata explicitly opted into public discovery (branch name,
              address, opening hours, fee plans, and aggregate seat counts) appears in student search
              directories. Personal student records are never published on public routes.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
