"use client";

import Link from "next/link";
import { ArrowRight, ArrowLeft, BookOpen, Building2, Compass, GraduationCap, Layers, ShieldCheck, Sparkles, Users } from "lucide-react";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

const PROMISE_PILLARS = [
  {
    num: "01",
    title: "Clarity",
    desc: "Make important information and learning opportunities easier to understand and access.",
    color: "bg-[#365CFF]",
  },
  {
    num: "02",
    title: "Accessibility",
    desc: "Build experiences that are straightforward, inclusive and easy to use.",
    color: "bg-[#62B9F0]",
  },
  {
    num: "03",
    title: "Trust",
    desc: "Respect user information and communicate product capabilities honestly.",
    color: "bg-[#7551E8]",
  },
  {
    num: "04",
    title: "Continuous Improvement",
    desc: "Keep improving the experience based on real user needs and feedback.",
    color: "bg-[#F39A43]",
  },
];

const ECOSYSTEM_NODES = [
  {
    name: "Study Spaces",
    status: "Live via ChapterAtoZ Libraries",
    active: true,
    icon: Compass,
    desc: "Compare quiet study environments, shift options, facilities, and seat availability.",
  },
  {
    name: "Libraries",
    status: "Live via ChapterAtoZ Libraries",
    active: true,
    icon: Building2,
    desc: "Manage seats, shifts, memberships, payments, receipts, and student enquiries.",
  },
  {
    name: "Students",
    status: "Live Today",
    active: true,
    icon: GraduationCap,
    desc: "Discover libraries, carry a Digital Library Pass, and stay focused in dedicated sessions.",
  },
  {
    name: "Books & Learning Resources",
    status: "Future Roadmap",
    active: false,
    icon: BookOpen,
    desc: "Planned expansion to connect readers with study materials and learning guides.",
  },
  {
    name: "Educators",
    status: "Future Roadmap",
    active: false,
    icon: Users,
    desc: "Planned collaboration tools connecting mentors and independent learning communities.",
  },
  {
    name: "Educational Institutions",
    status: "Future Roadmap",
    active: false,
    icon: Layers,
    desc: "Planned ecosystem support for academic institutions and structured campuses.",
  },
];

export default function AboutPage() {
  const isNativeApp = useIsNativeApp();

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
            <span className="text-sm font-extrabold text-[#111827]">About ChapterAtoZ</span>
            <Link href="/help" className="text-xs font-bold text-[#365CFF]">
              Help
            </Link>
          </header>
        ) : (
          <SculpturalHeader
            subtitle="About Us"
            rightSecondaryHref="/help"
            rightSecondaryLabel="Help Center"
            rightPrimaryHref="/libraries"
            rightPrimaryLabel="Explore Libraries"
          />
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
          {/* Hero */}
          <section className="rounded-[2.25rem] border border-white/85 bg-white/70 backdrop-blur-xl p-7 sm:p-11 shadow-[0_28px_68px_-28px_rgba(32,43,80,0.16)] grid gap-8 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E8E8E6] bg-white/90 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                <Sparkles className="h-3.5 w-3.5 text-[#F39A43]" />
                THE STORY BEHIND CHAPTERATOZ
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#202B50] leading-[1.08]">
                Learning Has No Boundaries.{" "}
                <span className="text-[#365CFF]">Neither Should Opportunity.</span>
              </h1>
              <p className="text-base sm:text-lg text-[#646A75] leading-relaxed">
                ChapterAtoZ is building a connected education ecosystem that brings students,
                learning spaces and educational opportunities closer together.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <Link
                  href="/libraries"
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#365CFF] px-6 text-sm font-semibold text-white shadow-[0_12px_26px_-8px_rgba(54,92,255,0.5)] hover:bg-[#2a4de0] transition"
                >
                  Explore Our Platform <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/help"
                  className="inline-flex min-h-[46px] items-center rounded-full border border-[#E8E8E6] bg-white/90 px-5 text-sm font-semibold text-[#202B50] hover:border-[#365CFF] transition"
                >
                  Help Center
                </Link>
              </div>
            </div>

            {/* Translucent Brand Emblem Artwork */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-[1.75rem] border border-white/80 bg-[#FFFFFF]/65 backdrop-blur-md p-7 shadow-inner space-y-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/chapteratoz/logo-primary.svg"
                alt="ChapterAtoZ — LEARN • PRACTICE • GROW"
                width={320}
                height={96}
                className="w-full max-w-[290px] h-auto"
              />
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#646A75]">
                Connected Learning Architecture
              </p>
            </div>
          </section>

          {/* Our Story */}
          <section className="rounded-[2rem] border border-white/85 bg-white/75 backdrop-blur-xl p-7 sm:p-10 shadow-[0_18px_46px_-26px_rgba(32,43,80,0.12)] grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-2">
              <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#365CFF]">
                Our Story
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#202B50] leading-snug">
                Built Around the Way People Learn.
              </h2>
            </div>
            <div className="lg:col-span-8 space-y-4 text-sm sm:text-base text-[#646A75] leading-relaxed">
              <p>
                Every learner needs more than information. They need the right environment, useful
                resources and opportunities to keep moving forward.
              </p>
              <p>
                ChapterAtoZ is being built to connect different parts of the learning journey through
                one accessible digital ecosystem.
              </p>
              <p>
                We are starting by helping students discover study spaces and helping independent
                libraries organise their everyday operations.
              </p>
            </div>
          </section>

          {/* Vision & Mission */}
          <section className="grid gap-6 md:grid-cols-2">
            <article className="rounded-[2rem] border border-white/85 bg-white/72 backdrop-blur-xl p-7 sm:p-8 shadow-[0_18px_46px_-26px_rgba(32,43,80,0.12)] space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#365CFF]/25 bg-[#365CFF]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                Our Vision
              </div>
              <h2 className="text-2xl font-extrabold text-[#202B50]">
                A More Connected World of Learning.
              </h2>
              <p className="text-sm text-[#646A75] leading-relaxed">
                Our vision is to make learning opportunities easier to discover, access and manage
                by connecting students, libraries, books, educators and educational institutions
                through a unified education ecosystem.
              </p>
            </article>

            <article className="rounded-[2rem] border border-white/85 bg-white/72 backdrop-blur-xl p-7 sm:p-8 shadow-[0_18px_46px_-26px_rgba(32,43,80,0.12)] space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#7551E8]/25 bg-[#7551E8]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7551E8]">
                Our Mission
              </div>
              <h2 className="text-2xl font-extrabold text-[#202B50]">
                Make Every Step of Learning More Accessible.
              </h2>
              <p className="text-sm text-[#646A75] leading-relaxed">
                Our mission is to build useful, reliable and accessible technology that helps students
                find the right learning environment and helps education providers serve their
                communities more effectively.
              </p>
            </article>
          </section>

          {/* Our Promise */}
          <section className="space-y-6">
            <div className="space-y-2">
              <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#365CFF]">
                Our Promise
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#202B50]">
                What You Can Expect From Us.
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PROMISE_PILLARS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-3xl border border-white/85 bg-white/75 backdrop-blur-xl p-6 space-y-3 shadow-[0_14px_34px_-22px_rgba(32,43,80,0.12)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#646A75]">{item.num}</span>
                    <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                  </div>
                  <h3 className="text-base font-extrabold text-[#202B50]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[#646A75] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Our Ecosystem */}
          <section className="rounded-[2rem] border border-white/85 bg-white/74 backdrop-blur-xl p-7 sm:p-10 shadow-[0_20px_50px_-28px_rgba(32,43,80,0.14)] space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#365CFF]">
                  Our Ecosystem
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#202B50]">
                  Live Foundation &amp; Long-Term Vision.
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E8E6] bg-white px-3 py-1 text-xs font-semibold text-[#646A75]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#365CFF]" />
                Roadmap services are clearly marked as planned
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ECOSYSTEM_NODES.map((node) => {
                const Icon = node.icon;
                return (
                  <div
                    key={node.name}
                    className={`rounded-2xl border p-5 space-y-2.5 ${
                      node.active
                        ? "border-[#365CFF]/25 bg-white/95"
                        : "border-[#E8E8E6] bg-[#F7F7F5]/85"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          node.active
                            ? "bg-[#365CFF]/10 text-[#365CFF]"
                            : "bg-[#E8E8E6] text-[#646A75]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                          node.active
                            ? "bg-[#C9EA45]/35 text-[#202B50]"
                            : "bg-white border border-[#E8E8E6] text-[#646A75]"
                        }`}
                      >
                        {node.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[#202B50]">{node.name}</h3>
                    <p className="text-xs text-[#646A75] leading-relaxed">{node.desc}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Final CTA */}
          <section className="rounded-[2rem] border border-white/85 bg-white/80 backdrop-blur-xl p-8 sm:p-11 text-center space-y-5 shadow-[0_24px_60px_-28px_rgba(32,43,80,0.14)]">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#202B50]">
              Be Part of a Better Learning Journey.
            </h2>
            <p className="text-sm text-[#646A75] max-w-xl mx-auto">
              Discover quiet study spaces with ChapterAtoZ Libraries or register your library to
              organise daily operations cleanly.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link
                href="/libraries"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#365CFF] px-7 text-sm font-semibold text-white hover:bg-[#2a4de0] transition"
              >
                Explore Libraries <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-[46px] items-center rounded-full border border-[#E8E8E6] bg-white px-6 text-sm font-semibold text-[#202B50] hover:border-[#365CFF] transition"
              >
                Join ChapterAtoZ
              </Link>
            </div>
          </section>
        </main>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
