"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Clock,
  CreditCard,
  FileText,
  Gamepad2,
  HelpCircle,
  Home,
  Library,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

interface StudentPortalNavProps {
  activePath: "/student" | "/student/timer" | "/student/games/water-ring-toss";
  activeSection?: "all" | "library" | "account" | "payments";
  libraryName?: string;
  branchName?: string;
  studentName?: string;
  studentCode?: string;
}

interface NavGroupItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  children?: Array<{ label: string; href: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroupItem[] = [
  {
    id: "home",
    label: "Home",
    href: "/student#overview",
    icon: Home,
  },
  {
    id: "library",
    label: "My Library",
    href: "/student?section=library#pass",
    icon: Library,
    children: [
      { label: "Digital Library Pass", href: "/student?section=library#pass", icon: ShieldCheck },
      { label: "Membership & Shift", href: "/student?section=library#membership", icon: Sparkles },
      { label: "Extension Requests", href: "/student?section=library#extensions", icon: Clock },
    ],
  },
  {
    id: "account",
    label: "My Account",
    href: "/student?section=account#profile",
    icon: User,
    children: [
      { label: "Profile & Details", href: "/student?section=account#profile", icon: User },
      { label: "KYC Documents & Terms", href: "/student?section=account#documents", icon: FileText },
      { label: "Write Verified Review", href: "/student?section=account#review", icon: Sparkles },
    ],
  },
  {
    id: "payments",
    label: "Payments",
    href: "/student?section=payments#payments",
    icon: CreditCard,
  },
  {
    id: "focus",
    label: "Focus Tools",
    href: "/student/timer",
    icon: Clock,
    children: [
      { label: "3D Study Timer", href: "/student/timer", icon: Clock },
      { label: "Water Ring Toss", href: "/student/games/water-ring-toss", icon: Gamepad2 },
    ],
  },
  {
    id: "help",
    label: "Help",
    href: "/help",
    icon: HelpCircle,
  },
];

export function StudentPortalNav({
  activePath,
  activeSection = "all",
  libraryName,
  branchName,
  studentName,
  studentCode,
}: StudentPortalNavProps) {
  const router = useRouter();
  const isNativeApp = useIsNativeApp();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const isGroupActive = (id: string) => {
    if (activePath === "/student/timer" || activePath === "/student/games/water-ring-toss") {
      return id === "focus";
    }
    if (id === "library") return activeSection === "library";
    if (id === "account") return activeSection === "account";
    if (id === "payments") return activeSection === "payments";
    return id === "home" && activeSection === "all";
  };

  return (
    <>
      <header
        className={`sticky top-0 z-30 border-b ${
          isNativeApp
            ? "border-[#EAEDF4] bg-white/95 backdrop-blur-xl pt-[max(10px,env(safe-area-inset-top))]"
            : "border-white/85 bg-[#FFFFFF]/78 backdrop-blur-xl pt-3"
        }`}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pb-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <Link href={isNativeApp ? "/m" : "/student"} className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/chapteratoz/icon-only.svg"
                  alt="ChapterAtoZ logo"
                  width={34}
                  height={34}
                  className="h-8.5 w-8.5 rounded-xl"
                />
              </Link>
              <div className="min-w-0">
                <div className="truncate text-sm sm:text-base font-extrabold text-[#202B50]">
                  {libraryName
                    ? `${libraryName} — Student Space`
                    : "ChapterAtoZ Student Space"}
                </div>
                {studentName ? (
                  <div className="truncate text-xs text-[#646A75]">
                    {branchName ? `${branchName} • ` : ""}
                    {studentName}
                    {studentCode ? ` (${studentCode})` : ""}
                  </div>
                ) : (
                  <div className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                    ChapterAtoZ • LEARN • PRACTICE • GROW
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST" });
                  router.push("/student/login");
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E8E8E6] bg-white/90 px-3 sm:px-4 py-1.5 text-xs font-bold text-[#202B50] hover:border-[#F18B82] hover:bg-[#F18B82]/10 transition"
              >
                <LogOut className="h-3.5 w-3.5 text-[#F18B82]" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
              <button
                type="button"
                aria-label="Open student menu"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
                className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E8E8E6] bg-white text-[#202B50]"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Simplified 6-Category Desktop & Tablet Navigation */}
          <nav
            aria-label="Student portal navigation"
            className="hidden md:flex flex-wrap items-center gap-1.5 pb-0.5"
          >
            {NAV_GROUPS.map((grp) => {
              const Icon = grp.icon;
              const active = isGroupActive(grp.id);
              const hasChildren = Boolean(grp.children && grp.children.length > 0);
              const isOpen = openMenuId === grp.id;

              if (!hasChildren) {
                return (
                  <Link
                    key={grp.id}
                    href={grp.href}
                    className={`inline-flex shrink-0 min-h-[34px] items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold transition ${
                      active
                        ? "border-[#365CFF] bg-[#365CFF] text-white shadow-2xs"
                        : "border-[#E8E8E6]/90 bg-white/85 text-[#646A75] hover:border-[#365CFF] hover:text-[#171A23]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{grp.label}</span>
                  </Link>
                );
              }

              return (
                <div
                  key={grp.id}
                  className="relative"
                  onMouseLeave={() => setOpenMenuId((cur) => (cur === grp.id ? null : cur))}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenMenuId((cur) => (cur === grp.id ? null : grp.id))}
                    className={`inline-flex shrink-0 min-h-[34px] items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold transition ${
                      active
                        ? "border-[#365CFF] bg-[#365CFF] text-white shadow-2xs"
                        : "border-[#E8E8E6]/90 bg-white/85 text-[#646A75] hover:border-[#365CFF] hover:text-[#171A23]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{grp.label}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>

                  {isOpen && grp.children && (
                    <div className="absolute left-0 top-full mt-1.5 w-56 rounded-2xl border border-[#E5E5E2] bg-white p-1.5 shadow-xl z-40">
                      {grp.children.map((sub) => {
                        const SubIcon = sub.icon;
                        const subActive =
                          sub.href === activePath ||
                          (sub.href === "/student/games/water-ring-toss" &&
                            activePath === "/student/games/water-ring-toss");
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            onClick={() => setOpenMenuId(null)}
                            className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                              subActive
                                ? "bg-[#365CFF]/10 text-[#365CFF]"
                                : "text-[#171A23] hover:bg-[#F7F7F5]"
                            }`}
                          >
                            <SubIcon className="h-3.5 w-3.5 shrink-0 text-[#365CFF]" />
                            <span>{sub.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Mobile Student Navigation Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Student mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[#202B50]/25 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed right-0 top-0 bottom-0 w-76 max-w-[85vw] bg-white/95 backdrop-blur-xl border-l border-[#E8E8E6] p-5 flex flex-col justify-between shadow-2xl overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#E8E8E6] pb-3">
                <span className="text-base font-extrabold text-[#202B50]">
                  Chapter<span className="text-[#365CFF]">AtoZ</span> Student
                </span>
                <button
                  type="button"
                  aria-label="Close student menu"
                  onClick={() => setDrawerOpen(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E8E6] bg-[#F7F7F5] text-[#202B50]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="flex flex-col gap-3 text-sm">
                {NAV_GROUPS.map((grp) => {
                  const Icon = grp.icon;
                  if (!grp.children) {
                    return (
                      <Link
                        key={grp.id}
                        href={grp.href}
                        onClick={() => setDrawerOpen(false)}
                        className={`min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 font-bold transition ${
                          isGroupActive(grp.id)
                            ? "bg-[#365CFF] text-white"
                            : "text-[#171A23] hover:bg-[#F7F7F5]"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{grp.label}</span>
                      </Link>
                    );
                  }
                  return (
                    <div key={grp.id} className="space-y-1">
                      <div className="px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8A9099]">
                        {grp.label}
                      </div>
                      {grp.children.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            onClick={() => setDrawerOpen(false)}
                            className="min-h-[40px] flex items-center gap-2.5 rounded-xl px-3 text-xs font-semibold text-[#171A23] hover:bg-[#F7F7F5]"
                          >
                            <SubIcon className="h-4 w-4 shrink-0 text-[#365CFF]" />
                            <span>{sub.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
