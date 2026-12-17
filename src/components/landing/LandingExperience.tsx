"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowRight,
  Armchair,
  CalendarClock,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Compass,
  FileText,
  IndianRupee,
  MapPin,
  Menu,
  MessageSquare,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { SculpturalWorld3DBackground } from "@/components/landing/SculpturalWorld3DBackground";
import {
  DayPhaseMotivationStrip,
  detectCurrentDayPhase,
  TimeOfDayBackdropCanvas,
  type DayPhase,
} from "@/components/landing/TimeOfDayHero3DScene";
import { FacilityBadges } from "@/components/facilities/FacilityUI";
import {
  HeroDashboardMockup,
  ProductWindowShowcase,
} from "@/components/landing/InteractiveShowcase";
import {
  CONFIGURABLE_PRICING_PLANS,
  PRICING_COMPARISON_ROWS,
} from "@/components/landing/pricing-config";
import {
  ReviewsShowcase,
  type PlatformReviewItem,
  type ReviewStats,
} from "@/components/landing/ReviewsShowcase";

const OWNER_MODULES = [
  {
    title: "Seats & Shifts",
    desc: "Organise reserved and non-reserved seating across morning, evening, night and full-time shifts.",
  },
  {
    title: "Student Enquiries",
    desc: "Keep walk-ins, membership requests and follow-ups organised in one place.",
  },
  {
    title: "Memberships",
    desc: "Track memberships, renewals and extension requests with greater clarity.",
  },
  {
    title: "Payments & Records",
    desc: "Record cash, UPI and supported online payments. Keep fee records and downloadable receipts organised.",
  },
  {
    title: "WhatsApp Reminders",
    desc: "Send configurable reminders for upcoming and overdue membership payments while keeping renewal decisions under your control.",
  },
  {
    title: "Branch & Staff Management",
    desc: "Organise multiple branches and assign staff access according to their roles and permissions.",
  },
];

const CAPABILITY_GROUPS = [
  {
    title: "Seat & Shift Management",
    desc: "Define numbered seating pools and shift schedules so members always know their study slot.",
    icon: Armchair,
    accent: "bg-[#365CFF]",
    tint: "bg-[#365CFF]/10 text-[#365CFF] border-[#365CFF]/20",
  },
  {
    title: "Student Admissions & Enquiries",
    desc: "Separate general visitor enquiries from active admissions and verify student emails via OTP.",
    icon: Users,
    accent: "bg-[#7551E8]",
    tint: "bg-[#7551E8]/10 text-[#7551E8] border-[#7551E8]/20",
  },
  {
    title: "Membership & Renewal Tracking",
    desc: "Monitor expiry dates, review student extension requests, and approve renewals manually.",
    icon: CalendarClock,
    accent: "bg-[#C9EA45]",
    tint: "bg-[#C9EA45]/25 text-[#171A23] border-[#C9EA45]/50",
  },
  {
    title: "Payments & Fee Records",
    desc: "Maintain accurate paise-exact ledgers for cash collections, UPI entries, and online checkouts.",
    icon: IndianRupee,
    accent: "bg-[#F18B82]",
    tint: "bg-[#F18B82]/18 text-[#171A23] border-[#F18B82]/35",
  },
  {
    title: "WhatsApp Reminders & Receipts",
    desc: "Generate English and Hindi PDF fee receipts and dispatch pre-due and overdue fee notifications.",
    icon: MessageSquare,
    accent: "bg-[#E9A8C9]",
    tint: "bg-[#E9A8C9]/22 text-[#171A23] border-[#E9A8C9]/45",
  },
  {
    title: "Branches, Staff & Reports",
    desc: "Restrict staff dashboards to assigned branches and export operational summaries per plan.",
    icon: FileText,
    accent: "bg-[#171A23]",
    tint: "bg-[#F0F0EE] text-[#171A23] border-[#E5E5E2]",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "STEP 01",
    title: "Set Up Your Library",
    desc: "Add your library details, branches, seats, shifts and membership information.",
  },
  {
    step: "STEP 02",
    title: "Manage Your Daily Operations",
    desc: "Organise student enquiries, memberships, seating and payments through your workspace.",
  },
  {
    step: "STEP 03",
    title: "Help Students Find Your Space",
    desc: "Make your library discoverable and let interested students explore details and send enquiries.",
  },
];

const FAQ_ITEMS = [
  {
    q: "What is ChapterAtoZ and ChapterAtoZ Libraries?",
    a: "ChapterAtoZ (LEARN • PRACTICE • GROW) is an integrated education ecosystem. Its live platform, ChapterAtoZ Libraries, connects students searching for study libraries and reading rooms with independent library owners managing seats, shifts, memberships, payments and student enquiries.",
  },
  {
    q: "Who can use ChapterAtoZ Libraries?",
    a: "Independent reading rooms, study halls and multi-branch operators use ChapterAtoZ Libraries for daily operations, while students can discover listed libraries, compare options and send enquiries at no charge.",
  },
  {
    q: "How do reserved and non-reserved seats and shifts work?",
    a: "Owners configure reserved or non-reserved seating alongside morning, evening, night and full-time shifts. Availability displayed on public listings depends on the information maintained by each library.",
  },
  {
    q: "How do payments, reminders and membership renewals work?",
    a: "Libraries record cash and UPI payments, track supported Razorpay or Cashfree online payments based on configuration, issue bilingual PDF receipts and send configurable WhatsApp reminders. Membership renewals remain under owner control with no automatic debits.",
  },
  {
    q: "How can students discover and join a study library?",
    a: "Students search listed libraries by city, area, PIN code or library name on the ChapterAtoZ Libraries directory, compare shift options and photos, and submit a visitor enquiry or complete Email OTP onboarding.",
  },
  {
    q: "Can staff accounts be restricted to a single branch?",
    a: "Yes. Role-based permissions isolate owner, branch manager and receptionist access so staff only view and operate within their assigned branch.",
  },
];

interface LandingExperienceProps {
  initialReviews: PlatformReviewItem[];
  initialStats: ReviewStats;
}

export function LandingExperience({ initialReviews, initialStats }: LandingExperienceProps) {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [discoveryQuery, setDiscoveryQuery] = useState("");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [dayPhase, setDayPhase] = useState<DayPhase>("MORNING");
  const [phaseManual, setPhaseManual] = useState(false);

  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (phaseManual) return;
    setDayPhase(detectCurrentDayPhase());
    const id = window.setInterval(() => {
      setDayPhase(detectCurrentDayPhase());
    }, 60_000);
    return () => window.clearInterval(id);
  }, [phaseManual]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    drawerCloseRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    menuTriggerRef.current?.focus();
  };

  function handleDiscoverySearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = discoveryQuery.trim();
    if (!trimmed) {
      router.push("/libraries");
      return;
    }
    const qs = new URLSearchParams({ q: trimmed });
    router.push(`/libraries?${qs.toString()}`);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="min-h-screen bg-[#F7F7F5] text-[#171A23] relative overflow-x-clip">
        <a href="#main-content" className="ledger-skip-link">
          Skip to content
        </a>

        {/* Real-Time White Sculptural 3D World */}
        <SculpturalWorld3DBackground />

        {/* Section 1: Floating Translucent Navigation */}
        <header className="fixed top-0 inset-x-0 z-40 px-3 sm:px-6 pt-2.5 sm:pt-3 pointer-events-none">
          <div
            className={`pointer-events-auto mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-2xl transition-all duration-300 ${
              scrolled
                ? "px-4 sm:px-6 py-2.5 border border-[#E5E5E2] bg-[#FFFFFF]/90 backdrop-blur-xl shadow-[0_14px_34px_-18px_rgba(23,26,35,0.16)]"
                : "px-4 sm:px-6 py-3 border border-[#E5E5E2]/60 bg-[#FFFFFF]/72 backdrop-blur-md"
            }`}
          >
            <Link href="/" className="ledger-focus flex items-center gap-2.5 rounded-lg shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/chapteratoz/icon-only.svg"
                alt="ChapterAtoZ logo"
                width={34}
                height={34}
                className="h-8.5 w-8.5 rounded-lg"
              />
              <div className="flex flex-col leading-none">
                <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#202B50]">
                  Chapter<span className="text-[#365CFF]">AtoZ</span>
                </span>
                <span className="hidden sm:block font-mono text-[8.5px] font-bold tracking-[0.2em] text-[#646A75] mt-0.5">
                  LEARN • PRACTICE • GROW
                </span>
              </div>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-6 text-xs font-semibold text-[#646A75]"
            >
              <a href="#for-students" className="hover:text-[#365CFF] transition py-1">
                For Students
              </a>
              <a href="#for-libraries" className="hover:text-[#365CFF] transition py-1">
                For Libraries
              </a>
              <a href="#how-it-works" className="hover:text-[#365CFF] transition py-1">
                How It Works
              </a>
              <a href="#pricing" className="hover:text-[#365CFF] transition py-1">
                Pricing
              </a>
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <Link
                href="/libraries"
                className="ledger-focus hidden sm:inline-flex min-h-[40px] items-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-4 text-xs font-semibold text-[#171A23] hover:border-[#365CFF] hover:text-[#365CFF] transition whitespace-nowrap"
              >
                Explore Libraries
              </Link>
              <Link
                href="/register"
                className="ledger-focus inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#365CFF] px-3.5 sm:px-4 text-xs font-semibold text-white shadow-[0_10px_22px_-8px_rgba(54,92,255,0.5)] hover:bg-[#2a4de0] transition whitespace-nowrap"
              >
                <span className="hidden sm:inline">List Your Library</span>
                <span className="sm:hidden">List Library</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
              <button
                ref={menuTriggerRef}
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                onClick={() => setMobileMenuOpen(true)}
                className="ledger-focus lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] text-[#171A23] shadow-2xs"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Accessible Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            id="mobile-nav-drawer"
          >
            <div
              className="fixed inset-0 bg-[#171A23]/30 backdrop-blur-xs"
              onClick={closeMobileMenu}
              aria-hidden="true"
            />
            <div className="fixed right-0 top-0 bottom-0 w-72 max-w-[85vw] bg-white border-l border-[#E5E5E2] p-5 flex flex-col justify-between shadow-2xl overflow-y-auto">
              <div className="space-y-6">
                <div className="flex items-center justify-between border-b border-[#E5E5E2] pb-3">
                  <span className="text-lg font-extrabold text-[#202B50]">
                    Chapter<span className="text-[#365CFF]">AtoZ</span>
                  </span>
                  <button
                    ref={drawerCloseRef}
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={closeMobileMenu}
                    className="ledger-focus inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] text-[#171A23]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="flex flex-col gap-1 text-sm font-semibold text-[#171A23]">
                  {[
                    { label: "For Students", href: "#for-students" },
                    { label: "For Libraries", href: "#for-libraries" },
                    { label: "How It Works", href: "#how-it-works" },
                    { label: "Pricing", href: "#pricing" },
                    { label: "FAQ", href: "#faq" },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={closeMobileMenu}
                      className="min-h-[44px] flex items-center rounded-xl px-3 hover:bg-[#F7F7F5] hover:text-[#365CFF]"
                    >
                      {item.label}
                    </a>
                  ))}
                  <Link
                    href="/libraries"
                    onClick={closeMobileMenu}
                    className="min-h-[44px] flex items-center rounded-xl px-3 hover:bg-[#F7F7F5] hover:text-[#365CFF]"
                  >
                    Explore Libraries
                  </Link>
                </nav>
              </div>

              <div className="pt-4 border-t border-[#E5E5E2] space-y-2.5">
                <Link
                  href="/student/login"
                  onClick={closeMobileMenu}
                  className="ledger-btn-outline w-full inline-flex items-center justify-center rounded-xl text-xs font-semibold"
                >
                  Student Login
                </Link>
                <Link
                  href="/login"
                  onClick={closeMobileMenu}
                  className="ledger-btn-outline w-full inline-flex items-center justify-center rounded-xl text-xs font-semibold"
                >
                  Owner Login
                </Link>
                <Link
                  href="/register"
                  onClick={closeMobileMenu}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#365CFF] text-white text-xs font-semibold"
                >
                  List Your Library <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}

        <main id="main-content" className="relative z-10 pt-18">
          {/* Seamless Dynamic Time-of-Day 3D Living Atmosphere dissolving into Pearl White */}
          <TimeOfDayBackdropCanvas phase={dayPhase} />

          {/* Section 2: Hero — Sculptural Floating Surface & Brand Promise */}
          <section className="relative z-10 mx-auto max-w-7xl px-4 sm:px-8 py-6 lg:py-10">
            <DayPhaseMotivationStrip
              phase={dayPhase}
              onSelectPhase={(p) => {
                setDayPhase(p);
                setPhaseManual(true);
              }}
            />

            <div className="relative w-full">
              {/* Restrained Floating 3D-Styled Geometric Accents at xl+ (never touching headline/CTAs) */}
              <div
                aria-hidden="true"
                className="pointer-events-none hidden xl:block absolute -top-6 -left-6 h-14 w-14 rounded-full bg-[#FFFFFF] border border-[#E5E5E2] shadow-[0_18px_36px_-10px_rgba(23,26,35,0.16)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none hidden xl:block absolute -bottom-6 left-14 h-9 w-9 rounded-full bg-[#C9EA45] shadow-[0_12px_24px_-8px_rgba(201,234,69,0.75)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none hidden xl:block absolute -top-5 right-14 h-10 w-10 rounded-2xl bg-[#7551E8] rotate-12 shadow-[0_14px_28px_-10px_rgba(117,81,232,0.55)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none hidden xl:block absolute -bottom-6 -right-5 h-12 w-12 rounded-full border-[6px] border-[#F18B82] bg-[#FFFFFF] shadow-[0_16px_32px_-10px_rgba(241,139,130,0.45)]"
              />

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                className="relative rounded-[2.25rem] border border-[#FFFFFF]/90 bg-[#FFFFFF]/88 backdrop-blur-xl shadow-[0_36px_80px_-24px_rgba(23,26,35,0.16),0_10px_24px_-8px_rgba(23,26,35,0.06)] overflow-hidden lg:[transform:perspective(1800px)_rotateX(1.3deg)_rotateY(-0.9deg)] hover:lg:[transform:perspective(1800px)_rotateX(0deg)_rotateY(0deg)] transition-transform duration-500"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E2] bg-[#F7F7F5]/90 px-5 sm:px-8 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#365CFF]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#7551E8]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#F39A43]" />
                    <span className="ml-2 font-mono text-[11px] font-medium text-[#646A75]">
                      chapteratoz.in · LEARN • PRACTICE • GROW
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#365CFF]">
                    <Sparkles className="h-3 w-3 text-[#7551E8]" />
                    CHAPTERATOZ LIBRARIES • LIVE PLATFORM
                  </div>
                </div>

                <div className="p-6 sm:p-10 lg:p-12 grid gap-10 lg:grid-cols-12 items-center">
                  <div className="lg:col-span-5 min-w-0 space-y-5">
                    <h1 className="text-4xl sm:text-5xl lg:text-[3.15rem] font-extrabold tracking-tight leading-[1.06] text-[#202B50]">
                      Find Your Space to Focus.{" "}
                      <span className="text-[#365CFF]">Build a Better Way to Learn.</span>
                    </h1>

                    <p className="text-base sm:text-lg text-[#646A75] leading-relaxed max-w-xl">
                      ChapterAtoZ Libraries helps students discover quiet reading rooms and gives
                      library owners one organised platform for seats, shifts, memberships,
                      payments and enquiries.
                    </p>

                    <div className="flex flex-wrap items-center gap-3.5 pt-1">
                      <Link
                        href="/libraries"
                        className="ledger-focus inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#365CFF] px-6 text-sm font-semibold text-white shadow-[0_12px_26px_-8px_rgba(54,92,255,0.55)] hover:bg-[#2a4de0] transition"
                      >
                        Explore Study Libraries
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        href="/register"
                        className="ledger-focus inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#C8C9CE] bg-[#FFFFFF] px-6 text-sm font-semibold text-[#202B50] hover:border-[#365CFF] hover:bg-[#F7F7F5] transition"
                      >
                        List Your Library
                      </Link>
                    </div>

                    <p className="text-xs font-medium text-[#646A75] pt-0.5">
                      Explore libraries for free. Powered by ChapterAtoZ Libraries.
                    </p>
                  </div>

                  <div className="lg:col-span-7 min-w-0">
                    <HeroDashboardMockup />
                  </div>
                </div>
                {/* ChapterAtoZ 3D Brand Ecosystem & Architecture Strip */}
                <div className="border-t border-[#E5E5E2] bg-[#F7F7F5]/90 px-6 sm:px-10 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/brand/chapteratoz/logo-horizontal.svg"
                      alt="ChapterAtoZ"
                      height={26}
                      className="h-6.5 w-auto"
                    />
                    <span className="text-xs font-medium text-[#646A75]">
                      Parent Ecosystem
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#365CFF]/30 bg-[#FFFFFF] px-3 py-1 text-[#365CFF]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#365CFF]" />
                      ChapterAtoZ Libraries (Live)
                    </span>
                    <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF]/70 px-3 py-1 text-[#646A75]">
                      ChapterAtoZ Learning (Future)
                    </span>
                    <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF]/70 px-3 py-1 text-[#646A75]">
                      ChapterAtoZ Books (Future)
                    </span>
                    <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF]/70 px-3 py-1 text-[#646A75]">
                      ChapterAtoZ Network (Future)
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          </section>

          {/* Section 3: Two Connected Journeys */}
          <section
            id="journeys"
            aria-labelledby="journeys-heading"
            className="mx-auto max-w-7xl px-4 sm:px-8 py-18 border-t border-[#E5E5E2]"
          >
            <div className="max-w-2xl space-y-3 mb-12">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#365CFF]">
                Connected Ecosystem
              </p>
              <h2
                id="journeys-heading"
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
              >
                Two Different Needs. One Connected Platform.
              </h2>
              <p className="text-sm sm:text-base text-[#646A75] leading-relaxed">
                Students need the right place to focus. Library owners need a better way to run
                their spaces. ChapterAtoZ Libraries brings both experiences together.
              </p>
            </div>

            <div className="relative grid gap-6 lg:grid-cols-11 items-stretch">
              {/* Student Card */}
              <div className="lg:col-span-5 rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/90 backdrop-blur-md p-7 sm:p-8 shadow-[0_18px_46px_-26px_rgba(23,26,35,0.14)] flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                    <span className="h-2 w-2 rounded-full bg-[#365CFF]" />
                    For Students
                  </div>
                  <h3 className="text-2xl font-extrabold text-[#171A23] leading-snug">
                    Find a Place That Fits Your Routine.
                  </h3>
                  <p className="text-sm text-[#646A75] leading-relaxed">
                    Explore reading rooms and study libraries, compare listed facilities and study
                    timings, and enquire about a space that works for you.
                  </p>
                </div>
                <div>
                  <Link
                    href="/libraries"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#365CFF] px-5 text-xs font-semibold text-white hover:bg-[#2a4de0] transition"
                  >
                    Explore Libraries <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {/* Center Sculptural Ecosystem Connector */}
              <div
                aria-hidden="true"
                className="hidden lg:flex lg:col-span-1 items-center justify-center relative"
              >
                <div className="h-px w-full bg-[#C8C9CE]" />
                <div className="absolute flex h-12 w-12 items-center justify-center rounded-full border border-[#E5E5E2] bg-[#FFFFFF] shadow-[0_12px_24px_-10px_rgba(54,92,255,0.3)]">
                  <div className="h-5 w-5 rounded-full bg-gradient-to-tr from-[#365CFF] via-[#7551E8] to-[#C9EA45]" />
                </div>
              </div>

              {/* Owner Card */}
              <div className="lg:col-span-5 rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/90 backdrop-blur-md p-7 sm:p-8 shadow-[0_18px_46px_-26px_rgba(23,26,35,0.14)] flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7551E8]">
                    <span className="h-2 w-2 rounded-full bg-[#C9EA45]" />
                    For Library Owners
                  </div>
                  <h3 className="text-2xl font-extrabold text-[#171A23] leading-snug">
                    Run Your Library with More Clarity.
                  </h3>
                  <p className="text-sm text-[#646A75] leading-relaxed">
                    Organise seats, shifts, memberships, payments and student enquiries from one
                    connected workspace.
                  </p>
                </div>
                <div>
                  <Link
                    href="/register"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#171A23] bg-[#FFFFFF] px-5 text-xs font-semibold text-[#171A23] hover:bg-[#171A23] hover:text-white transition"
                  >
                    List Your Library <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* Section 4: Student Discovery Experience */}
          <section
            id="for-students"
            aria-labelledby="discovery-heading"
            className="scroll-mt-24 mx-auto max-w-7xl px-4 sm:px-8 py-18 border-t border-[#E5E5E2]"
          >
            <div className="grid gap-10 lg:grid-cols-12 items-center">
              <div className="lg:col-span-5 min-w-0 space-y-6">
                <div className="space-y-2.5">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#365CFF]">
                    Student Discovery Experience
                  </p>
                  <h2
                    id="discovery-heading"
                    className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
                  >
                    Your Next Study Space Starts Here.
                  </h2>
                  <p className="text-sm sm:text-base text-[#646A75] leading-relaxed">
                    Explore libraries around your preferred location and find a study environment
                    that fits your schedule and budget.
                  </p>
                </div>

                {/* Working Live Discovery Search */}
                <form
                  onSubmit={handleDiscoverySearch}
                  className="rounded-2xl border border-[#E5E5E2] bg-[#FFFFFF] p-2 shadow-[0_14px_34px_-18px_rgba(23,26,35,0.14)] flex items-center gap-2"
                >
                  <Search className="h-4 w-4 text-[#365CFF] ml-2.5 shrink-0" />
                  <input
                    value={discoveryQuery}
                    onChange={(e) => setDiscoveryQuery(e.target.value)}
                    placeholder="Search by City, Area, PIN Code or Library Name..."
                    aria-label="Search libraries by city, area, PIN code or name"
                    className="min-w-0 flex-1 bg-transparent py-2 text-xs sm:text-sm text-[#171A23] placeholder:text-[#8A9099] outline-none"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-full bg-[#365CFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2a4de0] transition"
                  >
                    Search
                  </button>
                </form>

                {/* Supported Dimensions & Capabilities */}
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {["City", "Area", "PIN Code", "Library Name"].map((dim) => (
                      <span
                        key={dim}
                        className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] font-semibold text-[#171A23]"
                      >
                        {dim}
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#646A75]">
                    {[
                      "Reserved & non-reserved seats",
                      "Shift timings & information",
                      "Library photos",
                      "Listed facilities",
                      "Pricing information",
                      "Availability where provided",
                    ].map((cap) => (
                      <div key={cap} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
                        <span>{cap}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <Link
                    href="/libraries"
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#171A23] px-6 text-xs sm:text-sm font-semibold text-white hover:bg-[#365CFF] transition"
                  >
                    Find Your Library <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>

              {/* Translucent Sculptural Discovery Preview Cards (explicitly labelled as sample layout) */}
              <div className="lg:col-span-7 relative">
                <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/88 backdrop-blur-xl p-5 sm:p-7 shadow-[0_24px_60px_-28px_rgba(23,26,35,0.14)] space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E5E5E2] pb-3">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                      Directory Preview Format
                    </span>
                    <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-0.5 font-mono text-[10px] font-semibold text-[#365CFF]">
                      Sample Listing Layout
                    </span>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    {[
                      {
                        name: "Example Reading Room",
                        location: "Area, City · PIN Code",
                        seats: "Reserved & Non-Reserved",
                        shifts: "Morning · Evening · Full-Time",
                        image: "/images/libraries/hero-study-hall.jpg",
                        photos: "HD Hall Photos",
                        facilities: ["AC", "CAMERA", "WIFI", "BOOKS"],
                        tiltClass:
                          "lg:[transform:perspective(1200px)_rotateX(3deg)_rotateY(3deg)] hover:[transform:perspective(1200px)_rotateX(0deg)_rotateY(0deg)_translateY(-6px)]",
                        tone: "bg-[#365CFF]",
                      },
                      {
                        name: "Example Study Hall",
                        location: "Locality, City · PIN Code",
                        seats: "Live Seat Status if Provided",
                        shifts: "Shift-Wise Fee Options",
                        image: "/images/libraries/study-cabins.jpg",
                        photos: "Cabin & Desk View",
                        facilities: ["AC", "CAMERA", "RO_WATER", "LOCKER"],
                        tiltClass:
                          "lg:[transform:perspective(1200px)_rotateX(3deg)_rotateY(-3deg)] hover:[transform:perspective(1200px)_rotateX(0deg)_rotateY(0deg)_translateY(-6px)]",
                        tone: "bg-[#7551E8]",
                      },
                    ].map((card) => (
                      <div
                        key={card.name}
                        className={`rounded-3xl border border-[#FFFFFF] bg-[#FFFFFF] overflow-hidden shadow-[0_24px_48px_-20px_rgba(23,26,35,0.2),0_4px_12px_-4px_rgba(54,92,255,0.1)] transition-all duration-300 ${card.tiltClass}`}
                      >
                        <div className="relative h-32 w-full overflow-hidden bg-[#E8E8E6]">
                          <Image
                            src={card.image}
                            alt={`${card.name} high-resolution study hall preview`}
                            fill
                            sizes="(max-width: 640px) 100vw, 320px"
                            className="object-cover transition-transform duration-500 hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#171A23]/55 via-transparent to-transparent" />
                          <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/90 backdrop-blur px-2.5 py-0.5 text-[10px] font-bold text-[#171A23] shadow-2xs">
                              <Camera className="h-3 w-3 text-[#365CFF]" /> {card.photos}
                            </span>
                            <span className={`h-2.5 w-2.5 rounded-full ring-2 ring-white ${card.tone}`} />
                          </div>
                        </div>

                        <div className="p-4 space-y-2.5">
                          <div>
                            <div className="text-sm font-extrabold text-[#171A23]">{card.name}</div>
                            <div className="mt-0.5 flex items-center gap-1 text-xs text-[#646A75]">
                              <MapPin className="h-3 w-3 shrink-0" /> {card.location}
                            </div>
                          </div>

                          <FacilityBadges facilities={card.facilities} maxVisible={4} />

                          <div className="space-y-1.5 pt-0.5 text-[11px] text-[#171A23]">
                            <div className="flex items-center gap-1.5 rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-1.5">
                              <Armchair className="h-3.5 w-3.5 text-[#365CFF] shrink-0" />
                              <span>{card.seats}</span>
                            </div>
                            <div className="flex items-center gap-1.5 rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-1.5">
                              <Clock className="h-3.5 w-3.5 text-[#7551E8] shrink-0" />
                              <span>{card.shifts}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 5: Library Owner Experience */}
          <section
            id="for-libraries"
            aria-labelledby="owner-heading"
            className="scroll-mt-24 mx-auto max-w-7xl px-4 sm:px-8 py-18 border-t border-[#E5E5E2] space-y-12"
          >
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl space-y-2.5">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#7551E8]">
                  Library Owner Experience
                </p>
                <h2
                  id="owner-heading"
                  className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
                >
                  Less Front-Desk Chaos. More Control.
                </h2>
                <p className="text-sm sm:text-base text-[#646A75] leading-relaxed">
                  Keep your everyday library operations organised, from seat allocation and student
                  admissions to payments and membership follow-ups.
                </p>
              </div>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#365CFF] px-5 text-xs font-semibold text-white hover:bg-[#2a4de0] transition"
              >
                Explore ChapterAtoZ Libraries <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {OWNER_MODULES.map((mod, idx) => (
                <div
                  key={mod.title}
                  className="rounded-3xl border border-[#E5E5E2] bg-[#FFFFFF]/90 backdrop-blur-md p-6 space-y-2.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                      0{idx + 1}
                    </span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        idx % 3 === 0
                          ? "bg-[#365CFF]"
                          : idx % 3 === 1
                            ? "bg-[#7551E8]"
                            : "bg-[#C9EA45]"
                      }`}
                    />
                  </div>
                  <h3 className="text-base font-bold text-[#171A23]">{mod.title}</h3>
                  <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">{mod.desc}</p>
                </div>
              ))}
            </div>

            <ProductWindowShowcase />
          </section>

          {/* Section 6: LibraryOS Capabilities */}
          <section
            id="capabilities"
            aria-labelledby="capabilities-heading"
            className="scroll-mt-24 mx-auto max-w-7xl px-4 sm:px-8 py-18 border-t border-[#E5E5E2]"
          >
            <div className="max-w-2xl space-y-2.5 mb-12">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#365CFF]">
                Connected Workflows
              </p>
              <h2
                id="capabilities-heading"
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
              >
                Everything Connected. Nothing Lost in the Daily Rush.
              </h2>
              <p className="text-sm sm:text-base text-[#646A75]">
                Bring important library workflows into one organised workspace.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {CAPABILITY_GROUPS.map((cap, i) => {
                const Icon = cap.icon;
                return (
                  <motion.article
                    key={cap.title}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.38, delay: i * 0.04 }}
                    whileHover={{ y: -4 }}
                    className="group rounded-3xl border border-[#E5E5E2] bg-[#FFFFFF]/92 backdrop-blur-md p-6 space-y-3.5 shadow-2xs hover:shadow-md transition"
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border ${cap.tint} group-hover:scale-105 transition-transform`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className={`h-2.5 w-2.5 rounded-full ${cap.accent}`} />
                    </div>
                    <h3 className="text-base font-bold text-[#171A23]">{cap.title}</h3>
                    <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">{cap.desc}</p>
                  </motion.article>
                );
              })}
            </div>
          </section>

          {/* Section 7: How LibraryOS Works */}
          <section
            id="how-it-works"
            aria-labelledby="how-heading"
            className="scroll-mt-24 mx-auto max-w-7xl px-4 sm:px-8 py-18 border-t border-[#E5E5E2]"
          >
            <div className="max-w-2xl space-y-2.5 mb-12">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#365CFF]">
                Getting Started
              </p>
              <h2
                id="how-heading"
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
              >
                Simple to Start. Easier to Stay Organised.
              </h2>
              <p className="text-sm sm:text-base text-[#646A75]">
                Get your library online, organise everyday operations and make it easier for
                students to discover your space.
              </p>
            </div>

            <div className="relative grid gap-6 md:grid-cols-3">
              <div
                className="hidden md:block absolute top-11 left-14 right-14 h-px bg-gradient-to-r from-[#E5E5E2] via-[#C8C9CE] to-[#E5E5E2]"
                aria-hidden="true"
              />
              {HOW_IT_WORKS_STEPS.map((st, i) => (
                <motion.div
                  key={st.step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.42, delay: i * 0.08 }}
                  className="relative rounded-3xl border border-[#E5E5E2] bg-[#FFFFFF]/95 backdrop-blur-md p-7 space-y-4 shadow-xs"
                >
                  <span className="inline-flex items-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 font-mono text-[11px] font-bold text-[#365CFF]">
                    {st.step}
                  </span>
                  <h3 className="text-lg font-bold text-[#171A23]">{st.title}</h3>
                  <p className="text-sm text-[#646A75] leading-relaxed">{st.desc}</p>
                </motion.div>
              ))}
            </div>
          </section>

          {/* Section 8: User Reviews */}
          <ReviewsShowcase initialReviews={initialReviews} initialStats={initialStats} />

          {/* Section 9: Pricing */}
          <section
            id="pricing"
            aria-labelledby="pricing-heading"
            className="scroll-mt-24 mx-auto max-w-7xl px-4 sm:px-8 py-18 border-t border-[#E5E5E2] space-y-12"
          >
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#365CFF]">
                  Subscription Plans
                </p>
                <h2
                  id="pricing-heading"
                  className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
                >
                  Choose the Plan That Fits Your Library.
                </h2>
                <p className="text-sm sm:text-base text-[#646A75]">
                  Start with the essentials and move to more capacity as your library grows.
                </p>
              </div>

              <div className="inline-flex items-center rounded-full border border-[#E5E5E2] bg-white p-1 shadow-2xs">
                <button
                  type="button"
                  aria-pressed={billingCycle === "monthly"}
                  onClick={() => setBillingCycle("monthly")}
                  className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition ${
                    billingCycle === "monthly"
                      ? "bg-[#365CFF] text-white"
                      : "text-[#646A75] hover:text-[#171A23]"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  aria-pressed={billingCycle === "annual"}
                  onClick={() => setBillingCycle("annual")}
                  className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition ${
                    billingCycle === "annual"
                      ? "bg-[#365CFF] text-white"
                      : "text-[#646A75] hover:text-[#171A23]"
                  }`}
                >
                  Annual
                </button>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              {CONFIGURABLE_PRICING_PLANS.map((plan) => {
                const priceDisplay =
                  plan.monthlyInr === null
                    ? plan.customLabel || "Custom"
                    : billingCycle === "annual" && plan.annualInr !== null
                      ? `₹${plan.annualInr.toLocaleString("en-IN")}`
                      : `₹${plan.monthlyInr.toLocaleString("en-IN")}`;
                const periodDisplay =
                  plan.monthlyInr === null
                    ? ""
                    : billingCycle === "annual"
                      ? "/year"
                      : "/month";

                return (
                  <div
                    key={plan.id}
                    className={`rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 backdrop-blur-md ${
                      plan.highlighted
                        ? "border-2 border-[#365CFF] bg-white shadow-[0_24px_60px_-20px_rgba(54,92,255,0.18)]"
                        : "border border-[#E5E5E2] bg-white/95 shadow-xs"
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-bold text-[#171A23]">{plan.name}</h3>
                        {plan.trialLabel && (
                          <span className="rounded-full bg-[#C9EA45]/30 border border-[#C9EA45]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#171A23]">
                            {plan.trialLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#646A75] leading-relaxed">{plan.tagline}</p>
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-extrabold text-[#171A23]">
                          {priceDisplay}
                        </span>
                        {periodDisplay && (
                          <span className="text-xs text-[#646A75]">{periodDisplay}</span>
                        )}
                      </div>

                      <ul className="space-y-2 border-t border-[#E5E5E2] pt-4 text-xs text-[#171A23]">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="h-4 w-4 text-[#365CFF] shrink-0" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      href={`${plan.ctaHref}&billing=${billingCycle}`}
                      className={`min-h-[44px] inline-flex items-center justify-center rounded-full text-xs font-semibold transition ${
                        plan.highlighted
                          ? "bg-[#365CFF] text-white hover:bg-[#2a4de0]"
                          : "border border-[#E5E5E2] bg-[#F7F7F5] text-[#171A23] hover:border-[#365CFF]"
                      }`}
                    >
                      {plan.ctaLabel}
                    </Link>
                  </div>
                );
              })}
            </div>

            <div className="overflow-x-auto rounded-3xl border border-[#E5E5E2] bg-white/96 shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E5E2] bg-[#F7F7F5] font-mono text-[10px] font-semibold uppercase tracking-wider text-[#646A75]">
                  <tr>
                    <th className="px-4 py-3.5">Capability</th>
                    <th className="px-4 py-3.5">Starter</th>
                    <th className="px-4 py-3.5 text-[#365CFF]">Professional</th>
                    <th className="px-4 py-3.5">Enterprise</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E2] text-[#646A75]">
                  {PRICING_COMPARISON_ROWS.map((row) => (
                    <tr key={row.label} className="hover:bg-[#F7F7F5]/70 transition">
                      <td className="px-4 py-3 font-semibold text-[#171A23]">{row.label}</td>
                      <td className="px-4 py-3">{row.starter}</td>
                      <td className="px-4 py-3 font-semibold text-[#365CFF]">{row.pro}</td>
                      <td className="px-4 py-3">{row.enterprise}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 10: FAQ */}
          <section
            id="faq"
            aria-labelledby="faq-heading"
            className="scroll-mt-24 mx-auto max-w-4xl px-4 sm:px-8 py-18 border-t border-[#E5E5E2]"
          >
            <div className="space-y-2 mb-10 text-center">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#365CFF]">
                Questions &amp; Answers
              </p>
              <h2
                id="faq-heading"
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
              >
                Good Questions. Clear Answers.
              </h2>
            </div>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-3xl border border-[#E5E5E2] bg-white/96 overflow-hidden shadow-2xs"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="ledger-focus w-full min-h-[56px] px-6 py-4 text-left flex items-center justify-between gap-4 text-sm font-bold text-[#171A23] hover:bg-[#F7F7F5] transition"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#365CFF] transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden border-t border-[#E5E5E2]"
                        >
                          <div className="px-6 py-4 text-xs sm:text-sm text-[#646A75] leading-relaxed">
                            {item.a}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 11: Final CTA */}
          <section className="mx-auto max-w-5xl px-4 sm:px-8 pb-20">
            <div className="relative rounded-[2.25rem] border border-[#E5E5E2] bg-[#FFFFFF]/92 backdrop-blur-xl p-8 sm:p-12 text-center space-y-5 shadow-[0_28px_64px_-22px_rgba(23,26,35,0.12)]">
              <div className="mx-auto flex items-center justify-center gap-2" aria-hidden="true">
                <span className="h-3 w-3 rounded-full bg-[#365CFF]" />
                <span className="h-3.5 w-3.5 rounded-xl bg-[#7551E8] rotate-12" />
                <span className="h-3 w-3 rounded-full bg-[#C9EA45]" />
                <span className="h-3 w-3 rounded-full bg-[#F18B82]" />
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]">
                Make More Room for Better Learning.
              </h2>
              <p className="text-sm sm:text-base text-[#646A75] max-w-xl mx-auto leading-relaxed">
                Whether you are looking for a place to study or running one for others, ChapterAtoZ
                Libraries brings the experience closer together.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/libraries"
                  className="ledger-focus inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#365CFF] px-7 text-sm font-semibold text-white shadow-[0_12px_26px_-8px_rgba(54,92,255,0.5)] hover:bg-[#2a4de0] transition"
                >
                  Explore Libraries <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register"
                  className="ledger-focus inline-flex min-h-[46px] items-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-6 text-sm font-semibold text-[#171A23] hover:border-[#365CFF] transition"
                >
                  List Your Library
                </Link>
              </div>
            </div>
          </section>
        </main>

        {/* Section 12: Clean Studio White Footer */}
        <footer className="relative z-10 border-t border-[#E5E5E2] bg-[#FFFFFF]/95 backdrop-blur-md">
          <div className="mx-auto max-w-7xl px-4 sm:px-8 py-12">
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/chapteratoz/icon-only.svg"
                    alt="ChapterAtoZ logo"
                    width={28}
                    height={28}
                    className="h-7 w-7 rounded-md"
                  />
                  <span className="text-lg font-extrabold text-[#202B50]">
                    Chapter<span className="text-[#365CFF]">AtoZ</span>
                  </span>
                </div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#365CFF]">
                  LEARN • PRACTICE • GROW
                </p>
                <p className="text-xs text-[#646A75] leading-relaxed max-w-sm">
                  ChapterAtoZ connects students with study spaces and helps independent libraries
                  organise their everyday operations through ChapterAtoZ Libraries—from seats and
                  memberships to payments and student enquiries.
                </p>
              </div>

              <div className="lg:col-span-2 space-y-2.5">
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#171A23]">
                  Product
                </h3>
                <ul className="space-y-2 text-xs text-[#646A75]">
                  <li>
                    <a href="#capabilities" className="hover:text-[#365CFF] transition">
                      Features
                    </a>
                  </li>
                  <li>
                    <a href="#for-libraries" className="hover:text-[#365CFF] transition">
                      Workspace Preview
                    </a>
                  </li>
                  <li>
                    <a href="#pricing" className="hover:text-[#365CFF] transition">
                      Pricing Plans
                    </a>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-3 space-y-2.5">
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#171A23]">
                  Solutions
                </h3>
                <ul className="space-y-2 text-xs text-[#646A75]">
                  <li>
                    <Link href="/libraries" className="hover:text-[#365CFF] transition">
                      Student Study Discovery
                    </Link>
                  </li>
                  <li>
                    <Link href="/student/login" className="hover:text-[#365CFF] transition">
                      Student Portal Login
                    </Link>
                  </li>
                  <li>
                    <Link href="/login" className="hover:text-[#365CFF] transition">
                      Owner &amp; Staff Login
                    </Link>
                  </li>
                  <li>
                    <Link href="/register" className="hover:text-[#365CFF] transition">
                      Owners: 7-Day Free Trial
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-3 space-y-2.5">
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#171A23]">
                  Company &amp; Support
                </h3>
                <ul className="space-y-2 text-xs text-[#646A75]">
                  <li>
                    <Link href="/about" className="hover:text-[#365CFF] transition">
                      About ChapterAtoZ
                    </Link>
                  </li>
                  <li>
                    <Link href="/help" className="hover:text-[#365CFF] transition">
                      Help Center
                    </Link>
                  </li>
                  <li>
                    <Link href="/privacy" className="hover:text-[#365CFF] transition">
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link href="/terms" className="hover:text-[#365CFF] transition">
                      Terms &amp; Conditions
                    </Link>
                  </li>
                  <li>
                    <Link href="/api/docs" className="hover:text-[#365CFF] transition">
                      Developer Documentation
                    </Link>
                  </li>
                  <li>
                    <Link href="/api/health" className="hover:text-[#365CFF] transition">
                      System Status &amp; Support
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-10 border-t border-[#E5E5E2] pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-wider text-[#646A75]">
              <p>© {new Date().getFullYear()} ChapterAtoZ. All rights reserved.</p>
              <span className="inline-flex items-center gap-2">
                <Compass className="h-3.5 w-3.5 text-[#365CFF]" />
                English &amp; हिन्दी · Manual Renewals · No AutoPay
              </span>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
