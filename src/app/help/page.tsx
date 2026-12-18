"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, HelpCircle, Search, ShieldCheck, ArrowRight, ArrowLeft, RotateCcw } from "lucide-react";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

interface HelpTopic {
  id: string;
  category: "For Students" | "For Library Owners" | "Account & Security" | "Payments & Membership";
  question: string;
  answer: string;
  linkHref?: string;
  linkLabel?: string;
}

const HELP_CATEGORIES = [
  "All Topics",
  "For Students",
  "For Library Owners",
  "Account & Security",
  "Payments & Membership",
] as const;

const HELP_TOPICS: HelpTopic[] = [
  {
    id: "stu-discover",
    category: "For Students",
    question: "How to discover a study library on ChapterAtoZ",
    answer:
      "Visit Explore Libraries to search reading rooms and study halls by city, area, PIN code, or library name. You can filter results by monthly budget, special offers, 24/7 opening hours, or free demo availability.",
    linkHref: "/libraries",
    linkLabel: "Open Library Directory",
  },
  {
    id: "stu-details",
    category: "For Students",
    question: "How to view library details, photos, and shifts",
    answer:
      "Click View Library on any listing card to inspect uploaded branch photos, opening hours, reserved and non-reserved seating options, shift pricing, house rules, and live seat counts when published by the branch.",
  },
  {
    id: "stu-enquire",
    category: "For Students",
    question: "How to enquire about membership before joining",
    answer:
      "Use Enquire Now on a library listing to submit your name, mobile number, and preferred study shift. Your enquiry is recorded directly for that library's front desk team.",
  },
  {
    id: "stu-join",
    category: "For Students",
    question: "How to join a library online",
    answer:
      "Select Join This Library, verify your email address using the 6-digit Email OTP (valid for 5 minutes), select a shift or open seat, upload your student photo (Aadhaar upload is optional), accept the library's terms, and choose Cash or online payment.",
  },
  {
    id: "stu-pass",
    category: "For Students",
    question: "How to access your Digital Library Pass",
    answer:
      "Sign in to the Student Portal using your registered mobile number or email and password. Your Digital Library Pass displays your member code, active seat, shift, library branch, and current validity dates.",
    linkHref: "/student",
    linkLabel: "Open Student Portal",
  },
  {
    id: "stu-validity",
    category: "For Students",
    question: "How to check membership validity and request an extension",
    answer:
      "Your current start date, expiry date, and payment status appear inside the Digital Library Pass. To request extra days for exams or renewal grace, submit a 2–4 day extension request directly from your Membership section for owner approval.",
  },
  {
    id: "own-register",
    category: "For Library Owners",
    question: "How to register a library on ChapterAtoZ Libraries",
    answer:
      "Use List Your Library to start a 7-day trial. Verify the owner email via 6-digit OTP, then enter your library name, category, address, total seats, opening hours, shift fees, and optional hall photos.",
    linkHref: "/register",
    linkLabel: "Register Your Library",
  },
  {
    id: "own-seats",
    category: "For Library Owners",
    question: "How to manage seats, shifts, enquiries, and memberships",
    answer:
      "Sign in to the Owner Workspace to allocate reserved or non-reserved seats across morning, evening, night, and full-time shifts, follow up on visitor enquiries, review 2–4 day extension requests, and approve branch cash verifications.",
    linkHref: "/login",
    linkLabel: "Owner Sign-In",
  },
  {
    id: "own-branches",
    category: "For Library Owners",
    question: "How to manage multiple branches, staff roles, and WhatsApp reminders",
    answer:
      "Add additional branches within your subscription plan limits, create branch-isolated staff accounts under Staff & Roles, and send configurable WhatsApp fee reminders while retaining full manual control over renewals.",
  },
  {
    id: "sec-otp",
    category: "Account & Security",
    question: "Email OTP rules, cooldowns, and failed attempt limits",
    answer:
      "Email OTP codes contain 6 digits, expire after 5 minutes, allow a resend after a 30–60 second cooldown, and enforce a maximum of 5 incorrect verification attempts before requesting a fresh code.",
  },
  {
    id: "sec-privacy",
    category: "Account & Security",
    question: "How student documents and privacy are protected",
    answer:
      "Student records, uploaded photographs, and optional KYC documents are isolated per library using PostgreSQL Row-Level Security (RLS) and are never shared with other students or across unrelated libraries.",
    linkHref: "/privacy",
    linkLabel: "Read Privacy Policy",
  },
  {
    id: "pay-methods",
    category: "Payments & Membership",
    question: "How Cash, UPI, Online Payments, and bilingual PDF receipts work",
    answer:
      "Libraries accept cash verification at the branch desk using a generated Cash Payment ID, as well as online UPI/Card payments via supported Razorpay or Cashfree integrations where configured. Verified payments generate downloadable English and Hindi PDF receipts.",
  },
  {
    id: "pay-manual",
    category: "Payments & Membership",
    question: "Why Pay Now is locked until 2 days before due date",
    answer:
      "ChapterAtoZ Libraries follows manual monthly billing with no AutoPay mandates. When your current cycle is paid, the Pay Now action stays locked until 2 days before your expiry date so accidental duplicate charges are prevented.",
  },
];

export default function HelpCenterPage() {
  const [selectedCategory, setSelectedCategory] = useState<(typeof HELP_CATEGORIES)[number]>(
    "All Topics"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const isNativeApp = useIsNativeApp();
  const [openTopicId, setOpenTopicId] = useState<string | null>(HELP_TOPICS[0].id);

  const normalized = searchQuery.trim().toLowerCase();
  const filteredTopics = HELP_TOPICS.filter((item) => {
    const matchesCategory =
      selectedCategory === "All Topics" || item.category === selectedCategory;
    const matchesSearch =
      !normalized ||
      item.question.toLowerCase().includes(normalized) ||
      item.answer.toLowerCase().includes(normalized) ||
      item.category.toLowerCase().includes(normalized);
    return matchesCategory && matchesSearch;
  });

  return (
    <div
      className={`relative min-h-screen overflow-x-clip ${
        isNativeApp
          ? "bg-[#F7F8FA] text-[#111827] pb-[calc(92px+env(safe-area-inset-bottom))]"
          : "bg-[#F7F7F5] text-[#171A23]"
      }`}
    >
      {!isNativeApp && <SculpturalWhiteBackdrop mode="rich" />}

      <div className="relative z-10 flex min-h-screen flex-col">
        {isNativeApp ? (
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E6E9F0] bg-white/95 backdrop-blur-xl px-4 pb-3 pt-[max(10px,env(safe-area-inset-top))]">
            <Link
              href="/m/account"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E6E9F0] bg-[#F7F8FA] px-3 text-xs font-bold text-[#111827]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Account
            </Link>
            <span className="text-sm font-extrabold text-[#111827]">Help Center</span>
            <Link href="/about" className="text-xs font-bold text-[#365CFF]">
              About
            </Link>
          </header>
        ) : (
          <SculpturalHeader
            subtitle="Help Center"
            rightSecondaryHref="/about"
            rightSecondaryLabel="About Us"
            rightPrimaryHref="/student/login"
            rightPrimaryLabel="Student Login"
          />
        )}

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-8">
          {/* Hero */}
          <section className="rounded-[2.25rem] border border-white/85 bg-white/75 backdrop-blur-xl p-7 sm:p-10 shadow-[0_24px_60px_-28px_rgba(32,43,80,0.14)] space-y-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E8E8E6] bg-white px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                <HelpCircle className="h-3.5 w-3.5 text-[#7551E8]" />
                ChapterAtoZ Help Center
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#202B50]">
                How Can We Help You?
              </h1>
              <p className="text-sm sm:text-base text-[#646A75] leading-relaxed">
                Find answers, understand your account and get help with your ChapterAtoZ experience.
              </p>
            </div>

            {/* Working Help Search */}
            <div className="rounded-2xl border border-[#E8E8E6] bg-white p-2 flex items-center gap-2 shadow-2xs">
              <Search className="h-4 w-4 text-[#365CFF] ml-2.5 shrink-0" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search help topics (e.g., OTP, Digital Pass, Cash ID, Receipts, Branches)..."
                aria-label="Search help topics"
                className="min-w-0 flex-1 bg-transparent py-2 text-xs sm:text-sm text-[#171A23] placeholder:text-[#8A9099] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F7F7F5] px-3 py-1.5 text-xs font-semibold text-[#646A75] hover:text-[#171A23]"
                >
                  <RotateCcw className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-2">
              {HELP_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    selectedCategory === cat
                      ? "border-[#365CFF] bg-[#365CFF] text-white"
                      : "border-[#E8E8E6] bg-white/90 text-[#646A75] hover:border-[#365CFF] hover:text-[#202B50]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </section>

          {/* Expandable Help Accordions */}
          <section className="space-y-3">
            {filteredTopics.length === 0 ? (
              <div className="rounded-3xl border border-white/85 bg-white/80 backdrop-blur-xl p-8 text-center space-y-3">
                <p className="text-sm font-bold text-[#202B50]">
                  No help topics matched &ldquo;{searchQuery}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory("All Topics");
                  }}
                  className="rounded-full bg-[#365CFF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2a4de0]"
                >
                  Show All Help Topics
                </button>
              </div>
            ) : (
              filteredTopics.map((topic) => {
                const isOpen = openTopicId === topic.id;
                return (
                  <div
                    key={topic.id}
                    className="rounded-3xl border border-white/85 bg-white/85 backdrop-blur-xl overflow-hidden shadow-[0_12px_30px_-22px_rgba(32,43,80,0.12)]"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenTopicId(isOpen ? null : topic.id)}
                      className="w-full min-h-[60px] px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F7F7F5]/60 transition"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                          {topic.category}
                        </span>
                        <div className="text-sm font-bold text-[#202B50]">{topic.question}</div>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#365CFF] transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-[#E8E8E6] bg-white px-6 py-4 space-y-3">
                        <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">
                          {topic.answer}
                        </p>
                        {topic.linkHref && topic.linkLabel && (
                          <div>
                            <Link
                              href={topic.linkHref}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#365CFF] hover:underline"
                            >
                              {topic.linkLabel} <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          {/* Verified Support Channels */}
          <section className="rounded-[2rem] border border-white/85 bg-white/80 backdrop-blur-xl p-7 sm:p-9 shadow-[0_18px_46px_-26px_rgba(32,43,80,0.12)] space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#365CFF]">
              <ShieldCheck className="h-4 w-4" /> Support &amp; Account Assistance
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#202B50]">
              Need Help with a Library Membership or Workspace?
            </h2>
            <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">
              Seat allocations, branch timings, cash payment confirmations, and extension approvals
              are managed directly by each registered library branch. Dedicated ChapterAtoZ direct
              support email/phone channels are operator-configured rather than hard-coded.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/student/login"
                className="inline-flex min-h-[42px] items-center rounded-full bg-[#365CFF] px-5 text-xs font-semibold text-white hover:bg-[#2a4de0] transition"
              >
                Student Portal Sign-In
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[42px] items-center rounded-full border border-[#E8E8E6] bg-white px-5 text-xs font-semibold text-[#202B50] hover:border-[#365CFF] transition"
              >
                Owner &amp; Staff Sign-In
              </Link>
              <Link
                href="/api/health"
                className="inline-flex min-h-[42px] items-center rounded-full border border-[#E8E8E6] bg-[#F7F7F5] px-5 text-xs font-semibold text-[#646A75] hover:text-[#202B50] transition"
              >
                System Health Status
              </Link>
            </div>
          </section>
        </main>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
