"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";

export function LanguageSwitcher({
  variant = "light",
}: {
  variant?: "light" | "pearl" | "dark";
}) {
  const locale = useLocale();
  const router = useRouter();

  async function switchLocale(nextLocale: "en" | "hi") {
    await fetch("/api/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: nextLocale }),
    });
    // Persist user preference if logged in (best effort)
    await fetch("/api/organizations/current", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userPreferredLanguage: nextLocale }),
    }).catch(() => undefined);
    router.refresh();
  }

  const isPearl = variant === "pearl" || variant === "dark";

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${
        isPearl
          ? "border-[#E5E5E2] bg-white/85 backdrop-blur-md text-[#171A23] shadow-2xs"
          : "border-slate-200 bg-white text-slate-800"
      }`}
    >
      <Globe className={`h-3.5 w-3.5 ${isPearl ? "text-[#365CFF]" : "text-slate-500"}`} />
      <button
        type="button"
        onClick={() => switchLocale("en")}
        className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
          locale === "en"
            ? isPearl
              ? "bg-[#365CFF] text-white"
              : "bg-blue-700 text-white"
            : isPearl
              ? "text-[#646A75] hover:bg-[#F7F7F5] hover:text-[#171A23]"
              : "text-slate-600 hover:bg-slate-100"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => switchLocale("hi")}
        className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
          locale === "hi"
            ? isPearl
              ? "bg-[#365CFF] text-white"
              : "bg-blue-700 text-white"
            : isPearl
              ? "text-[#646A75] hover:bg-[#F7F7F5] hover:text-[#171A23]"
              : "text-slate-600 hover:bg-slate-100"
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}
