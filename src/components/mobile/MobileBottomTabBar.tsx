"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Compass, Home, QrCode, User } from "lucide-react";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

interface MobileBottomTabBarProps {
  forceShow?: boolean;
}

const APP_TABS = [
  {
    id: "home",
    label: "Home",
    href: "/m",
    icon: Home,
    match: (p: string) => p === "/m" || p === "/",
  },
  {
    id: "explore",
    label: "Explore",
    href: "/libraries",
    icon: Compass,
    match: (p: string) => p.startsWith("/libraries"),
  },
  {
    id: "pass",
    label: "My Pass",
    href: "/student",
    icon: QrCode,
    match: (p: string) => p.startsWith("/student") && p !== "/student/login",
  },
  {
    id: "owner",
    label: "Owner",
    href: "/app",
    icon: Building2,
    match: (p: string) => p.startsWith("/app") || p.startsWith("/staff"),
  },
  {
    id: "account",
    label: "Account",
    href: "/m/account",
    icon: User,
    match: (p: string) =>
      p.startsWith("/m/account") ||
      p === "/login" ||
      p === "/student/login" ||
      p === "/register" ||
      p === "/help" ||
      p === "/about",
  },
] as const;

export function MobileBottomTabBar({ forceShow = false }: MobileBottomTabBarProps) {
  const pathname = usePathname() || "/";
  const isNative = useIsNativeApp(forceShow);

  if (!isNative && !forceShow) {
    return null;
  }

  return (
    <nav
      aria-label="ChapterAtoZ App Navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-[#E6EAF2] bg-white/95 backdrop-blur-2xl shadow-[0_-10px_30px_-14px_rgba(20,43,73,0.14)] px-2 pt-1.5 pb-[max(10px,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1">
        {APP_TABS.map((tab) => {
          const active = tab.match(pathname);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`group flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1 transition-all duration-150 active:scale-95 ${
                active ? "text-[#365CFF]" : "text-[#6B7280] hover:text-[#111827]"
              }`}
            >
              <span
                className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                  active
                    ? "bg-[#365CFF]/12 text-[#365CFF]"
                    : "bg-transparent group-hover:bg-[#F3F4F6]"
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.4 : 1.9} />
              </span>
              <span
                className={`text-[10px] leading-tight tracking-tight ${
                  active ? "font-bold text-[#365CFF]" : "font-medium text-[#6B7280]"
                }`}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
