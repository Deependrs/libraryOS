import Link from "next/link";
import {
  Building2,
  ShieldCheck,
  Armchair,
  IndianRupee,
  Globe,
  Check,
  ArrowRight,
  Search,
  MapPin,
  Clock,
  Sparkles,
  Tag,
  Palette,
  PhoneCall,
  Wallet,
} from "lucide-react";

const PLANS = [
  {
    name: "Free",
    price: "₹0",
    period: "forever",
    highlight: false,
    items: ["1 Branch", "30 Seats", "50 Active Students", "Cash & UPI Recording", "EN + हिन्दी UI"],
  },
  {
    name: "Starter",
    price: "₹999",
    period: "/month",
    highlight: false,
    badge: "7-Day Free Trial",
    items: ["1 Branch", "80 Active Students", "2 Staff Accounts", "PDF Receipts", "WhatsApp Reminders"],
  },
  {
    name: "Professional",
    price: "₹1,899",
    period: "/month",
    highlight: true,
    badge: "Most Popular",
    items: [
      "2 Branches",
      "180 Active Students",
      "5 Staff Accounts",
      "1,000 WhatsApp Reminders/mo",
      "Attendance + Excel Exports",
      "Branch Analytics",
    ],
  },
  {
    name: "Business",
    price: "₹3,499",
    period: "/month",
    highlight: false,
    items: [
      "5 Branches",
      "500 Active Students",
      "15 Staff Accounts",
      "3,000 WhatsApp/mo + API Access",
    ],
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Modern Glassmorphic Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#142B49] via-[#1B3A61] to-[#16A6A1] text-white font-heading font-extrabold shadow-sm group-hover:scale-105 transition">
              L
            </div>
            <div>
              <span className="font-heading text-lg font-extrabold tracking-tight text-[#142B49]">
                LibraryOS
              </span>
              <span className="ml-1.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#E31C5F]">
                INDIA
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-3 text-sm font-semibold">
            <Link
              href="/libraries"
              className="rounded-full px-3.5 py-2 text-slate-800 hover:bg-slate-100 transition"
            >
              Find Libraries
            </Link>
            <Link
              href="/brand-kit"
              className="hidden md:inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[#142B49] bg-teal-50/70 border border-teal-200/70 hover:bg-teal-100/70 transition text-xs font-bold"
            >
              <Palette className="h-3.5 w-3.5 text-[#16A6A1]" />
              Brand &amp; IP Kit
            </Link>
            <Link
              href="/student/login"
              className="hidden sm:inline-block rounded-full px-3.5 py-2 text-slate-600 hover:bg-slate-100 transition"
            >
              Student Login
            </Link>
            <Link
              href="/login"
              className="hidden md:inline-block rounded-full px-3.5 py-2 text-slate-600 hover:bg-slate-100 transition"
            >
              Owner Login
            </Link>
            <Link
              href="/admin/login"
              className="hidden lg:inline-block rounded-full px-3 py-2 text-slate-500 hover:bg-slate-100 transition"
            >
              Super Admin
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 transition"
            >
              List Your Library
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Modern Split Hero Showcase with Architectural Visual Bento */}
        <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-slate-50/90 via-rose-50/25 to-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-16 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-white px-3.5 py-1.5 text-xs font-bold text-[#142B49] shadow-2xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#16A6A1]" />
                  India&apos;s Modern SaaS for Reading Rooms &amp; Study Halls
                </div>

                <h1 className="font-heading text-4xl font-extrabold tracking-tight text-[#142B49] sm:text-5xl xl:text-[3.5rem] leading-[1.08]">
                  Find your silent study seat.{" "}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FF385C] via-[#E31C5F] to-[#16A6A1]">
                    Run your library on autopilot.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                  Compare Reserved &amp; Non-Reserved shift pricing, preview real hall &amp; cabin photos,
                  book trial demos, pay via UPI or receptionist-free Cash Drop Box, and automate manual
                  WhatsApp renewals.
                </p>

                {/* Airbnb-Style Search Pill */}
                <form
                  action="/libraries"
                  method="GET"
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-3xl sm:rounded-full border border-slate-200/90 bg-white p-2 airbnb-shadow max-w-xl"
                >
                  <div className="flex flex-1 items-center gap-3 px-4 py-2">
                    <Search className="h-4 w-4 text-[#FF385C] shrink-0" />
                    <input
                      name="q"
                      placeholder="City, area, PIN or library name (e.g. Patna, Boring Road)..."
                      className="w-full text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl sm:rounded-full bg-gradient-to-r from-[#FF385C] to-[#E61E4D] px-6 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 transition shrink-0"
                  >
                    <Search className="h-4 w-4" />
                    Explore Libraries
                  </button>
                </form>

                {/* Capability Pills */}
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 shadow-2xs">
                    <Clock className="h-3.5 w-3.5 text-[#16A6A1]" /> 24/7 &amp; Shift Timings
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 shadow-2xs">
                    <Wallet className="h-3.5 w-3.5 text-emerald-600" /> UPI, Card &amp; Cash Drop Box
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 shadow-2xs">
                    <Tag className="h-3.5 w-3.5 text-amber-600" /> Student Offers &amp; Demos
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 shadow-2xs">
                    <MapPin className="h-3.5 w-3.5 text-[#FF385C]" /> Live Seat Availability
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    href="/libraries"
                    className="inline-flex items-center gap-2 rounded-full bg-[#142B49] px-6 py-3 text-sm font-bold text-white hover:bg-[#1c3b63] transition shadow-sm"
                  >
                    Browse All Study Halls
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 transition"
                  >
                    Owners: 7-Day Free Trial
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
                  >
                    Owner Sign In
                  </Link>
                </div>
              </div>

              {/* Right Column: Curated Photo Bento Visual Grid */}
              <div className="lg:col-span-6">
                <div className="grid grid-cols-12 gap-3.5 sm:gap-4">
                  {/* Large Hero Interior */}
                  <div className="col-span-12 relative overflow-hidden rounded-3xl border border-slate-200/80 airbnb-shadow aspect-[16/10] group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/libraries/hero-study-hall.jpg"
                      alt="Modern sunlit Indian study hall interior with wooden individual desks"
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#142B49]/80 via-[#142B49]/15 to-transparent" />
                    <div className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur px-3 py-1 text-[11px] font-bold text-[#142B49] shadow-sm">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      Silent Focus Zone • Reserved &amp; Non-Reserved
                    </div>
                    <div className="absolute bottom-3.5 inset-x-4 flex items-end justify-between gap-2 text-white">
                      <div>
                        <div className="font-heading text-base sm:text-lg font-extrabold">
                          Private Desk Partitions &amp; Ergonomic Seating
                        </div>
                        <div className="text-xs text-slate-200">
                          Dedicated power outlets, warm task lamps &amp; high-speed fiber Wi-Fi
                        </div>
                      </div>
                      <span className="hidden sm:inline-flex shrink-0 rounded-full bg-[#16A6A1] px-3 py-1 text-[11px] font-bold text-white shadow-sm tabular-nums">
                        Zero AutoPay
                      </span>
                    </div>
                  </div>

                  {/* Bottom Left Card */}
                  <div className="col-span-6 sm:col-span-4 relative overflow-hidden rounded-2xl border border-slate-200/80 airbnb-card-shadow aspect-[4/3] group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/libraries/study-cabins.jpg"
                      alt="Acoustic timber individual study cabins"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 text-xs font-bold text-white">
                      Acoustic Cabins
                    </div>
                  </div>

                  {/* Bottom Middle Card */}
                  <div className="col-span-6 sm:col-span-4 relative overflow-hidden rounded-2xl border border-slate-200/80 airbnb-card-shadow aspect-[4/3] group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/libraries/open-reading-lounge.jpg"
                      alt="Open-plan library reading hall"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 text-xs font-bold text-white">
                      Open Study Lounge
                    </div>
                  </div>

                  {/* Bottom Right Card */}
                  <div className="col-span-12 sm:col-span-4 relative overflow-hidden rounded-2xl border border-slate-200/80 airbnb-card-shadow aspect-[4/3] group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/libraries/cafe-break-zone.jpg"
                      alt="Peaceful lunch and tea break corner"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 text-xs font-bold text-white">
                      Tea &amp; Lunch Break Zone
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Platform Modules */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-9">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#16A6A1]">
                Built for Owners &amp; Students
              </span>
              <h2 className="mt-1 font-heading text-2xl sm:text-3xl font-extrabold text-[#142B49]">
                Everything a high-occupancy study hall needs
              </h2>
            </div>
            <Link href="/api/docs" className="text-xs font-semibold text-slate-500 hover:text-[#142B49]">
              View OpenAPI Docs →
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: ShieldCheck,
                accent: "bg-teal-50 text-[#16A6A1]",
                title: "PostgreSQL RLS Tenant Isolation",
                desc: "Every library and private student account is strictly isolated at both session and database Row Level Security layers.",
              },
              {
                icon: Armchair,
                accent: "bg-rose-50 text-[#FF385C]",
                title: "Visual Seat Map & Concurrency Lock",
                desc: "Reserved vs Non-Reserved plans, Morning/Evening/Night/Full-Time shifts, and DB-locked double-booking prevention.",
              },
              {
                icon: IndianRupee,
                accent: "bg-slate-100 text-[#142B49]",
                title: "Cash Drop Box + Razorpay/Cashfree",
                desc: "Receptionist-free Cash Payment IDs, optional dual-person Drop Box verification, merchant fee settlement & immutable ledger.",
              },
              {
                icon: PhoneCall,
                accent: "bg-amber-50 text-amber-700",
                title: "WhatsApp Alerts & Overdue Call List",
                desc: "Configurable pre-due & overdue reminders (no AutoPay), plus one-tap Call Now for unpaid expired memberships.",
              },
              {
                icon: Building2,
                accent: "bg-blue-50 text-blue-700",
                title: "Visitor Onboarding & Enquiry CRM",
                desc: "Track campus walk-ins (JOIN NOW vs ONLY ENQUIRY), prevent duplicate mobile admissions, and archive Lost leads safely.",
              },
              {
                icon: Globe,
                accent: "bg-emerald-50 text-emerald-700",
                title: "English + हिन्दी & Bilingual PDFs",
                desc: "Full EN/हिन्दी UI, Indian ₹ formatting, IST visit timestamps, and downloadable GST-ready PDF fee receipts.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-3xl border border-slate-200/80 bg-white p-6 airbnb-card-shadow transition-all"
              >
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${item.accent}`}>
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-heading text-base font-bold text-[#142B49]">{item.title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Owner Brand Kit & IP Safety Review Card */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16">
          <div className="rounded-3xl bg-gradient-to-r from-[#142B49] via-[#19375E] to-[#11253E] p-7 sm:p-10 text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-bold text-[#7CE5E0]">
                <Palette className="h-3.5 w-3.5" /> Owner Brand Review Portal
              </div>
              <h2 className="font-heading text-2xl sm:text-3xl font-extrabold">
                Review 5 Name Candidates, 3 Original SVG/PNG Logos &amp; IP Checklist
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Evaluate commercial naming options (Vachanik, SeatVeda, KakshGrid, PustakGrid, LectoGrid),
                compare Smart Library / LO Monogram / Library Network vector marks, and review domain &amp;
                India trademark Class 9/35/42 guidance before finalizing your brand.
              </p>
            </div>
            <Link
              href="/brand-kit"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#16A6A1] px-6 py-3.5 text-sm font-bold text-white hover:bg-[#13918d] transition shadow-md"
            >
              Open Brand &amp; IP Kit
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* SaaS Launch Pricing */}
        <section className="border-t border-slate-100 bg-slate-50/80 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="text-center max-w-2xl mx-auto">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FF385C]">
                SaaS Pricing for Library Owners
              </span>
              <h2 className="mt-1 font-heading text-2xl sm:text-3xl font-extrabold text-[#142B49]">
                Transparent Indian Launch Pricing
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Students search &amp; join for free. Owners start with a 7-day Starter free trial.
              </p>
            </div>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`rounded-3xl border p-6 flex flex-col justify-between transition ${
                    plan.highlight
                      ? "border-[#FF385C] bg-white ring-2 ring-rose-500/15 airbnb-shadow"
                      : "border-slate-200 bg-white airbnb-card-shadow"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-heading text-base font-bold text-[#142B49]">{plan.name}</h3>
                      {plan.badge && (
                        <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-[#E31C5F]">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex items-baseline gap-1 tabular-nums">
                      <span className="font-heading text-3xl font-extrabold text-[#142B49]">{plan.price}</span>
                      <span className="text-xs text-slate-500">{plan.period}</span>
                    </div>
                    <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
                      {plan.items.map((f) => (
                        <li key={f} className="flex items-center gap-2">
                          <Check className="h-4 w-4 text-[#16A6A1] shrink-0" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    href="/register"
                    className={`mt-6 block w-full rounded-full py-2.5 text-center text-sm font-bold transition ${
                      plan.highlight
                        ? "bg-gradient-to-r from-[#FF385C] to-[#E61E4D] text-white hover:opacity-95"
                        : "bg-[#142B49] text-white hover:bg-[#1c3b63]"
                    }`}
                  >
                    Get Started
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
