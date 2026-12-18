"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Building2,
  ChevronRight,
  Compass,
  FileText,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  LogIn,
  LogOut,
  PlusCircle,
  QrCode,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";

export default function MobileAccountHubPage() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/m");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#F5F7FB] text-[#111827] pb-[calc(92px+env(safe-area-inset-bottom))]">
      {/* Native Account Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#EAEDF4] bg-white/95 backdrop-blur-xl px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/chapteratoz/icon-only.svg"
              alt="ChapterAtoZ"
              width={32}
              height={32}
              className="h-8 w-8 rounded-xl border border-[#E5E7EB] bg-white p-0.5"
            />
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight text-[#111827]">
                Account &amp; Portals
              </h1>
              <p className="text-[11px] font-medium text-[#6B7280]">
                Switch between Student &amp; Owner tools
              </p>
            </div>
          </div>

          <LanguageSwitcher variant="pearl" />
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 pt-4 space-y-5">
        {/* Role Switch Cards (Airbnb / Zomato style) */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            href="/student"
            className="rounded-3xl bg-gradient-to-br from-[#142B49] to-[#365CFF] p-4 text-white shadow-[0_12px_26px_-14px_rgba(54,92,255,0.65)] active:scale-[0.98] transition"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
              <QrCode className="h-5 w-5 text-[#C9EA45]" />
            </div>
            <div className="mt-3 text-sm font-extrabold">Student Pass</div>
            <p className="mt-0.5 text-[11px] text-white/80">Seat, fees &amp; receipts</p>
          </Link>

          <Link
            href="/app"
            className="rounded-3xl bg-gradient-to-br from-[#064E3B] to-[#10B981] p-4 text-white shadow-[0_12px_26px_-14px_rgba(16,185,129,0.55)] active:scale-[0.98] transition"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15">
              <Building2 className="h-5 w-5 text-white" />
            </div>
            <div className="mt-3 text-sm font-extrabold">Owner Studio</div>
            <p className="mt-0.5 text-[11px] text-white/85">Manage library &amp; staff</p>
          </Link>
        </section>

        {/* Sign In & Onboarding List */}
        <section className="rounded-3xl border border-[#E5E7EB] bg-white overflow-hidden shadow-xs">
          <div className="px-4 pt-3.5 pb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6B7280]">
            Sign In &amp; Setup
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            <Link
              href="/student/login"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F8FAFC] active:bg-[#F1F5F9]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#365CFF]">
                  <GraduationCap className="h-4.5 w-4.5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#111827]">Student Login</div>
                  <div className="text-[11px] text-[#6B7280]">Access your pass, extensions &amp; fees</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>

            <Link
              href="/login"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F8FAFC] active:bg-[#F1F5F9]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
                  <LogIn className="h-4.5 w-4.5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#111827]">Owner &amp; Staff Login</div>
                  <div className="text-[11px] text-[#6B7280]">Password or Email OTP access</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>

            <Link
              href="/register"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F8FAFC] active:bg-[#F1F5F9]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
                  <PlusCircle className="h-4.5 w-4.5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#111827]">List Your Library</div>
                  <div className="text-[11px] text-[#6B7280]">Start a 7-day trial &amp; manage seats</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>
          </div>
        </section>

        {/* Student Focus & Break Tools */}
        <section className="rounded-3xl border border-[#E5E7EB] bg-white overflow-hidden shadow-xs">
          <div className="px-4 pt-3.5 pb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6B7280]">
            Study &amp; Discovery Tools
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            <Link
              href="/libraries"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F8FAFC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F3F4F6] text-[#111827]">
                  <Compass className="h-4.5 w-4.5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#111827]">Browse All Libraries</div>
                  <div className="text-[11px] text-[#6B7280]">Search by PIN, city, 24×7 &amp; deals</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>

            <Link
              href="/student/timer"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F8FAFC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F3E8FF] text-[#7551E8]">
                  <Timer className="h-4.5 w-4.5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#111827]">3D Focus Study Timer</div>
                  <div className="text-[11px] text-[#6B7280]">Pomodoro &amp; deep study sessions</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>

            <Link
              href="/student/games/water-ring-toss"
              className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F8FAFC]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
                  <Gamepad2 className="h-4.5 w-4.5" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#111827]">Water Ring Toss Break Game</div>
                  <div className="text-[11px] text-[#6B7280]">Relax between study blocks</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>
          </div>
        </section>

        {/* Support & Policies */}
        <section className="rounded-3xl border border-[#E5E7EB] bg-white overflow-hidden shadow-xs">
          <div className="px-4 pt-3.5 pb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6B7280]">
            Support &amp; Trust
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            <Link
              href="/help"
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8FAFC]"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-[#111827]">
                <HelpCircle className="h-4 w-4 text-[#365CFF]" />
                Help Center &amp; Guides
              </span>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>
            <Link
              href="/about"
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8FAFC]"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-[#111827]">
                <BookOpen className="h-4 w-4 text-[#7551E8]" />
                About ChapterAtoZ
              </span>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>
            <Link
              href="/privacy"
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8FAFC]"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-[#111827]">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                DPDP Privacy Policy
              </span>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>
            <Link
              href="/terms"
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8FAFC]"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-[#111827]">
                <FileText className="h-4 w-4 text-[#6B7280]" />
                Terms of Service
              </span>
              <ChevronRight className="h-4 w-4 text-[#9CA3AF]" />
            </Link>
          </div>
        </section>

        {/* Sign Out */}
        <button
          type="button"
          disabled={signingOut}
          onClick={handleSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] py-3.5 text-xs font-extrabold text-[#B91C1C] active:scale-[0.98] transition disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" />
          {signingOut ? "Signing out..." : "Sign Out Active Session"}
        </button>

        <p className="text-center font-mono text-[10px] font-semibold uppercase tracking-widest text-[#9CA3AF] pb-2">
          ChapterAtoZ App · LEARN • PRACTICE • GROW
        </p>
      </main>

      <MobileBottomTabBar forceShow />
    </div>
  );
}
