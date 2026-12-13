"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";

export function LanguageSwitcher() {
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

  return (
    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs">
      <Globe className="h-3.5 w-3.5 text-slate-500" />
      <button
        type="button"
        onClick={() => switchLocale("en")}
        className={`rounded px-1.5 py-0.5 font-medium ${
          locale === "en" ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-100"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => switchLocale("hi")}
        className={`rounded px-1.5 py-0.5 font-medium ${
          locale === "hi" ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-100"
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}
