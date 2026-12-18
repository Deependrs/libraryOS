"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, GraduationCap, Lock, ShieldCheck } from "lucide-react";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

const SculpturalAccentCanvas = dynamic(
  () =>
    import("@/components/sculptural/SculpturalAccent3D").then(
      (m) => m.SculpturalAccentCanvas
    ),
  { ssr: false }
);

export default function StudentLoginPage() {
  const router = useRouter();
  const isNativeApp = useIsNativeApp();
  const [mobile, setMobile] = useState("");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const m = new URLSearchParams(window.location.search).get("mobile");
    if (m) setMobile(m);
  }, []);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [libraries, setLibraries] = useState<Array<{ slug: string; name: string; city: string }>>(
    []
  );
  const [organizationSlug, setOrganizationSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/student/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: mobile.trim(),
          mobile: mobile.trim(),
          password,
          ...(organizationSlug ? { organizationSlug } : {}),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Invalid credentials");

      if (json.data.requiresOrgSelection) {
        setLibraries(json.data.libraries);
        setOrganizationSlug(json.data.libraries[0]?.slug || "");
        return;
      }

      if (typeof window !== "undefined") {
        const nextParam = new URLSearchParams(window.location.search).get("next");
        if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
          router.push(nextParam);
          return;
        }
      }
      router.push("/student");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={`min-h-screen overflow-x-clip ${
        isNativeApp
          ? "bg-[#F5F7FB] text-[#111827] pb-[calc(88px+env(safe-area-inset-bottom))]"
          : "bg-[#F7F7F5] text-[#171A23] grid md:grid-cols-12"
      }`}
    >
      {/* Left Sculptural White Student Showcase */}
      {!isNativeApp && (
      <div className="hidden md:flex md:col-span-6 relative overflow-hidden bg-[#F0F0EE] border-r border-[#E5E5E2]">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 70% at 35% 30%, #FFFFFF 0%, rgba(247, 247, 245, 0.9) 55%, #E8E8E6 100%)",
          }}
          aria-hidden="true"
        />
        <SculpturalAccentCanvas mode="subtle" />

        <div className="relative z-10 flex w-full flex-col justify-between p-10 lg:p-12">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-sm font-extrabold text-[#202B50]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/chapteratoz/icon-only.svg"
                alt="ChapterAtoZ logo"
                width={34}
                height={34}
                className="h-8.5 w-8.5 rounded-xl"
              />
              <span>
                Chapter<span className="text-[#365CFF]">AtoZ</span>{" "}
                <span className="text-xs font-bold tracking-wider text-[#646A75]">STUDENT</span>
              </span>
            </Link>

            <Link
              href="/libraries"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#FFFFFF]/90 px-3.5 py-1.5 text-xs font-semibold text-[#646A75] hover:text-[#171A23] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Explore Libraries
            </Link>
          </div>

          <div className="max-w-md rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/90 backdrop-blur-xl p-7 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)] space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
              <span className="h-2 w-2 rounded-full bg-[#C9EA45] ring-1 ring-[#171A23]/15" />
              Zero Peer Visibility • Private Access
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-[#171A23] leading-tight">
              Your Digital Library Pass &amp; Receipts in One Place.
            </h2>
            <p className="text-sm text-[#646A75] leading-relaxed">
              View your seat allocation, track membership validity, submit extension requests, and
              download English &amp; Hindi PDF fee receipts—with manual renewals only and no
              automatic debits.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold text-[#171A23]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#365CFF]" />
                Isolated Documents
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1">
                <Lock className="h-3.5 w-3.5 text-[#7551E8]" />
                Manual Monthly Billing
              </span>
            </div>
          </div>

          <div className="font-mono text-[11px] uppercase tracking-wider text-[#8A9099]">
            ChapterAtoZ Student Portal · LEARN • PRACTICE • GROW
          </div>
        </div>
      </div>
      )}

      {/* Right Column: Clean Login Form */}
      <div
        className={
          isNativeApp
            ? "mx-auto flex w-full max-w-md flex-col px-4 pt-[max(16px,env(safe-area-inset-top))] py-6"
            : "md:col-span-6 flex items-center justify-center px-4 sm:px-8 py-10"
        }
      >
        {isNativeApp && (
          <div className="mb-4 flex items-center justify-between gap-2">
            <Link
              href="/m/account"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-[#111827]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Account
            </Link>
            <div className="inline-flex rounded-full border border-[#E5E7EB] bg-white p-0.5 text-[11px] font-bold">
              <span className="rounded-full bg-[#365CFF] px-3 py-1 text-white">Student</span>
              <Link href="/login" className="rounded-full px-3 py-1 text-[#6B7280]">
                Owner
              </Link>
            </div>
          </div>
        )}
        <div className="w-full max-w-md rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-8 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <Link
              href="/libraries"
              className="font-bold text-[#365CFF] hover:underline"
            >
              ← Find a Library
            </Link>
            <Link href="/login" className="font-semibold text-[#646A75] hover:text-[#171A23]">
              Owner / Staff Login
            </Link>
          </div>

          <div className="mt-6 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#E5E5E2] bg-[#F0F0EE] text-[#365CFF]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#171A23]">
                Student Portal Login
              </h1>
              <p className="text-xs text-[#646A75]">
                Private account — your pass, payments &amp; requests
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-2xl border border-[#F18B82] bg-[#F7F7F5] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#171A23]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#171A23]">
                Registered Mobile (+91) or Email
              </label>
              <input
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="9876543210 or student@email.com"
                className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#171A23]">Password</label>
              <div className="relative mt-1.5">
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 pr-10 text-sm text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-2.5 text-[#8A9099] hover:text-[#171A23]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {libraries.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-[#171A23]">
                  Select Your Library
                </label>
                <select
                  value={organizationSlug}
                  onChange={(e) => setOrganizationSlug(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23]"
                >
                  {libraries.map((l) => (
                    <option key={l.slug} value={l.slug}>
                      {l.name} ({l.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              disabled={loading}
              type="submit"
              className="w-full rounded-full bg-[#365CFF] py-3.5 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] transition disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In to My Account"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#646A75] border-t border-[#E5E5E2] pt-5">
            Not registered yet?{" "}
            <Link href="/libraries" className="font-bold text-[#365CFF] hover:underline">
              Browse nearby libraries &amp; register
            </Link>
          </p>
        </div>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
