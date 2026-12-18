"use client";

import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "dark" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-[#365CFF] text-white border border-transparent shadow-[0_8px_20px_-8px_rgba(54,92,255,0.55)] hover:bg-[#2a4de0]",
  secondary:
    "bg-white text-[#111827] border border-[#E2E8F0] hover:border-[#365CFF]/50 hover:bg-[#F8FAFC]",
  dark:
    "bg-[#111827] text-white border border-transparent shadow-[0_8px_18px_-8px_rgba(17,24,39,0.45)] hover:bg-[#202B50]",
  ghost:
    "bg-[#F1F4F9] text-[#374151] border border-transparent hover:bg-[#E5EAF3] hover:text-[#111827]",
  danger:
    "bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3.5 py-1.5 text-xs rounded-xl",
  md: "min-h-[42px] px-4.5 py-2.5 text-xs sm:text-sm rounded-2xl",
  lg: "min-h-[48px] px-6 py-3 text-sm rounded-2xl",
};

export function AppButton({
  variant = "primary",
  size = "md",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-bold transition-all duration-150 active:scale-[0.97] disabled:opacity-55 disabled:pointer-events-none cursor-pointer ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...props}
    >
      {loading && (
        <span
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}

export function AppCard({
  children,
  className = "",
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div
      className={`rounded-3xl border border-[#E6E9F0] bg-white shadow-[0_8px_24px_-14px_rgba(17,24,39,0.1)] ${
        interactive
          ? "transition-all duration-150 hover:border-[#365CFF]/35 hover:shadow-[0_14px_30px_-14px_rgba(54,92,255,0.18)] active:scale-[0.99]"
          : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger" | "violet";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "border-[#E6E9F0] bg-[#F5F7FB] text-[#374151]",
  primary: "border-[#365CFF]/25 bg-[#EEF2FF] text-[#365CFF]",
  success: "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]",
  warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]",
  danger: "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]",
  violet: "border-[#7551E8]/25 bg-[#F3E8FF] text-[#6D28D9]",
};

export function AppBadge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-tight ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function AppSectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        {eyebrow && (
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#365CFF]">
            {eyebrow}
          </div>
        )}
        <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[#111827]">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs font-medium text-[#6B7280] leading-relaxed">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function AppToast({
  message,
  tone = "success",
  onDismiss,
}: {
  message: string | null;
  tone?: "success" | "error";
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const isError = tone === "error";
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-semibold shadow-sm ${
        isError
          ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
          : "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isError ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
        )}
        <span className="break-words">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="rounded-lg p-1 hover:bg-black/5 transition shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function AppBottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-5 pb-[max(24px,env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-[#E5E7EB] sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-[#111827]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F4F6] text-[#111827] hover:bg-[#E5E7EB] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function AppEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-[#E6E9F0] bg-white p-7 sm:p-9 text-center space-y-3 shadow-[0_8px_24px_-16px_rgba(17,24,39,0.08)]">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#365CFF]">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-sm sm:text-base font-extrabold text-[#111827]">{title}</h3>
      <p className="mx-auto max-w-md text-xs sm:text-sm text-[#6B7280] leading-relaxed">
        {description}
      </p>
      {action && <div className="pt-1 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function LibraryCardSkeleton() {
  return (
    <div className="rounded-3xl border border-[#E6E9F0] bg-white overflow-hidden animate-pulse">
      <div className="h-44 sm:h-48 w-full bg-[#E5E7EB]" />
      <div className="p-4 space-y-3">
        <div className="flex justify-between gap-3">
          <div className="h-4 w-3/5 rounded-lg bg-[#E5E7EB]" />
          <div className="h-4 w-16 rounded-lg bg-[#E5E7EB]" />
        </div>
        <div className="h-3 w-2/5 rounded-lg bg-[#F3F4F6]" />
        <div className="flex gap-2">
          <div className="h-6 w-16 rounded-full bg-[#F3F4F6]" />
          <div className="h-6 w-20 rounded-full bg-[#F3F4F6]" />
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="h-10 rounded-2xl bg-[#F3F4F6]" />
          <div className="h-10 rounded-2xl bg-[#E5E7EB]" />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="rounded-3xl border border-[#E6E9F0] bg-white p-5 space-y-3">
        <div className="h-3.5 w-32 rounded bg-[#E5E7EB]" />
        <div className="h-6 w-64 rounded bg-[#E5E7EB]" />
        <div className="h-3 w-48 rounded bg-[#F3F4F6]" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="rounded-2xl border border-[#E6E9F0] bg-white p-4 space-y-2">
            <div className="h-3 w-20 rounded bg-[#F3F4F6]" />
            <div className="h-6 w-14 rounded bg-[#E5E7EB]" />
          </div>
        ))}
      </div>
      <div className="rounded-3xl border border-[#E6E9F0] bg-white p-6 space-y-3">
        <div className="h-4 w-44 rounded bg-[#E5E7EB]" />
        <div className="h-24 w-full rounded-2xl bg-[#F3F4F6]" />
      </div>
    </div>
  );
}
