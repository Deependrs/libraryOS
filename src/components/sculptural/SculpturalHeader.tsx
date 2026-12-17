"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

interface SculpturalHeaderProps {
  backHref?: string;
  backLabel?: string;
  subtitle?: string;
  rightPrimaryHref?: string;
  rightPrimaryLabel?: string;
  rightSecondaryHref?: string;
  rightSecondaryLabel?: string;
}

/**
 * Minimal porcelain header shared across public LibraryOS Sculptural White routes.
 */
export function SculpturalHeader({
  backHref,
  backLabel,
  subtitle,
  rightPrimaryHref = "/register",
  rightPrimaryLabel = "List Your Library",
  rightSecondaryHref = "/student/login",
  rightSecondaryLabel = "Student Login",
}: SculpturalHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E5E2] bg-[#FFFFFF]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          {backHref && backLabel ? (
            <Link
              href={backHref}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-1.5 text-xs font-semibold text-[#171A23] hover:bg-[#E8E8E6] transition truncate"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-[#646A75]" />
              <span className="truncate">{backLabel}</span>
            </Link>
          ) : (
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/chapteratoz/icon-only.svg"
                alt="ChapterAtoZ logo"
                width={32}
                height={32}
                className="h-8 w-8 rounded-xl"
              />
              <div className="flex items-baseline gap-2">
                <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#202B50]">
                  Chapter<span className="text-[#365CFF]">AtoZ</span>
                </span>
                {subtitle && (
                  <span className="hidden sm:inline font-mono text-[11px] font-medium uppercase tracking-wider text-[#646A75]">
                    {subtitle}
                  </span>
                )}
              </div>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {rightSecondaryHref && rightSecondaryLabel && (
            <Link
              href={rightSecondaryHref}
              className="hidden sm:inline-flex min-h-[38px] items-center rounded-full px-3 py-1.5 text-xs font-semibold text-[#646A75] hover:bg-[#F0F0EE] hover:text-[#171A23] transition whitespace-nowrap"
            >
              {rightSecondaryLabel}
            </Link>
          )}
          {rightPrimaryHref && rightPrimaryLabel && (
            <Link
              href={rightPrimaryHref}
              className="inline-flex min-h-[38px] items-center gap-1 sm:gap-1.5 rounded-full bg-[#365CFF] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold text-white shadow-[0_8px_18px_-6px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] transition whitespace-nowrap"
            >
              <span>{rightPrimaryLabel}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
