"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Lock, ShieldCheck, ArrowLeft } from "lucide-react";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

const SculpturalAccentCanvas = dynamic(
  () =>
    import("@/components/sculptural/SculpturalAccent3D").then(
      (m) => m.SculpturalAccentCanvas
    ),
  { ssr: false }
);

export default function LoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const isNativeApp = useIsNativeApp();

  const [authMode, setAuthMode] = useState<"PASSWORD" | "OTP">("PASSWORD");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpProof, setOtpProof] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [orgChoices, setOrgChoices] = useState<
    Array<{ id: string; slug: string; name: string }>
  >([]);
  const [organizationSlug, setOrganizationSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function completeLoginRedirect() {
    if (typeof window !== "undefined") {
      const nextParam = new URLSearchParams(window.location.search).get("next");
      if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
        router.push(nextParam);
        return;
      }
    }
    router.push("/app");
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          portal: "tenant",
          ...(organizationSlug ? { organizationSlug } : {}),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Sign in failed");

      if (json.data.requiresOrgSelection) {
        setOrgChoices(json.data.organizations);
        setOrganizationSlug(json.data.organizations[0]?.slug || "");
        return;
      }

      await completeLoginRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  }

  async function sendEmailLoginOtp() {
    setError(null);
    setLoading(true);
    try {
      const targetEmail = otpEmail.trim().toLowerCase();
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "EMAIL_LOGIN", target: targetEmail }),
      });
      const json = await res.json();
      if (!json.success) {
        const retry = Number(json.error?.details?.retryAfterSeconds || 0);
        if (retry > 0) setResendCooldown(retry);
        throw new Error(json.error?.message || "Failed to send OTP");
      }
      if (json.data.devOtp) setDevOtpHint(json.data.devOtp);
      setResendCooldown(Number(json.data.cooldownSeconds || 45));
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendEmailOtp(e: React.FormEvent) {
    e.preventDefault();
    await sendEmailLoginOtp();
  }

  async function handleVerifyEmailOtpLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const targetEmail = otpEmail.trim().toLowerCase();
      let proof = otpProof;
      if (!proof) {
        const vRes = await fetch("/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            purpose: "EMAIL_LOGIN",
            target: targetEmail,
            code: otpCode.trim(),
          }),
        });
        const vJson = await vRes.json();
        if (!vJson.success) throw new Error(vJson.error?.message || "Invalid OTP");
        proof = vJson.data.verificationProof;
        setOtpProof(proof);
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: targetEmail,
          otpProof: proof,
          portal: "tenant",
          ...(organizationSlug ? { organizationSlug } : {}),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Sign in failed");

      if (json.data.requiresOrgSelection) {
        setOrgChoices(json.data.organizations);
        setOrganizationSlug(json.data.organizations[0]?.slug || "");
        return;
      }

      await completeLoginRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP login failed");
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
      {/* Left Sculptural White Composition Panel (Desktop/Web only) */}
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
            <Link href="/" className="inline-flex items-center gap-2.5 text-sm font-extrabold text-[#202B50]">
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
                <span className="text-xs font-bold tracking-wider text-[#646A75]">LIBRARIES</span>
              </span>
            </Link>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#FFFFFF]/90 px-3.5 py-1.5 text-xs font-semibold text-[#646A75] hover:text-[#171A23] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </Link>
          </div>

          <div className="max-w-md rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/88 backdrop-blur-xl p-7 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)] space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
              <span className="h-2 w-2 rounded-full bg-[#C9EA45] ring-1 ring-[#171A23]/15" />
              Owner &amp; Staff Portal
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-[#202B50] leading-tight">
              Welcome Back to ChapterAtoZ Libraries.
            </h2>
            <p className="text-sm text-[#646A75] leading-relaxed">
              Manage seats, student enquiries, cash &amp; UPI fee ledgers, bilingual PDF receipts,
              and branch renewals in one calm workspace.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold text-[#646A75]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[#171A23]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#365CFF]" />
                Branch &amp; Role Isolation
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[#171A23]">
                <Lock className="h-3.5 w-3.5 text-[#7551E8]" />
                Email OTP Supported
              </span>
            </div>
          </div>

          <div className="font-mono text-[11px] uppercase tracking-wider text-[#8A9099]">
            ChapterAtoZ · LEARN • PRACTICE • GROW
          </div>
        </div>
      </div>
      )}

      {/* Right Column: Dominant Clean Authentication Form */}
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
              <Link href="/student/login" className="rounded-full px-3 py-1 text-[#6B7280]">
                Student
              </Link>
              <span className="rounded-full bg-[#365CFF] px-3 py-1 text-white">Owner</span>
            </div>
          </div>
        )}
        <div className="w-full max-w-md rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-6 sm:p-8 shadow-[0_24px_60px_-32px_rgba(23,26,35,0.16)]">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-extrabold text-[#202B50]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/chapteratoz/icon-only.svg"
                alt="ChapterAtoZ logo"
                width={32}
                height={32}
                className="h-8 w-8 rounded-xl"
              />
              <span>
                Chapter<span className="text-[#365CFF]">AtoZ</span>{" "}
                <span className="text-xs font-bold text-[#646A75]">Libraries</span>
              </span>
            </Link>
            <Link
              href="/libraries"
              className="text-xs font-semibold text-[#646A75] hover:text-[#365CFF] transition"
            >
              Find Libraries →
            </Link>
          </div>

          <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-[#202B50]">
            Welcome Back to ChapterAtoZ.
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#646A75]">
            {t("loginTitle")} · Owner &amp; Staff Sign-In
          </p>

          <div className="mt-5 grid grid-cols-2 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setAuthMode("PASSWORD");
                setError(null);
              }}
              className={`rounded-full py-2 transition ${
                authMode === "PASSWORD"
                  ? "bg-[#FFFFFF] text-[#171A23] shadow-xs"
                  : "text-[#646A75] hover:text-[#171A23]"
              }`}
            >
              Password Login
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("OTP");
                setError(null);
              }}
              className={`rounded-full py-2 transition ${
                authMode === "OTP"
                  ? "bg-[#FFFFFF] text-[#171A23] shadow-xs"
                  : "text-[#646A75] hover:text-[#171A23]"
              }`}
            >
              Email OTP Login
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-2xl border border-[#F18B82] bg-[#F7F7F5] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#171A23]">
              {error}
            </div>
          )}

          {authMode === "PASSWORD" ? (
            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#171A23]">
                  Email or Mobile (+91)
                </label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="owner@library.in or 9876543210"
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

              {orgChoices.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#171A23]">Select Library</label>
                  <select
                    value={organizationSlug}
                    onChange={(e) => setOrganizationSlug(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23]"
                  >
                    {orgChoices.map((o) => (
                      <option key={o.id} value={o.slug}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                disabled={loading}
                type="submit"
                className="w-full rounded-full bg-[#365CFF] py-3 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] transition disabled:opacity-60"
              >
                {loading ? "Signing in..." : t("signIn")}
              </button>
            </form>
          ) : !otpSent ? (
            <form onSubmit={handleSendEmailOtp} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#171A23]">
                  Staff / Owner Email
                </label>
                <input
                  required
                  type="email"
                  value={otpEmail}
                  onChange={(e) => setOtpEmail(e.target.value)}
                  placeholder="owner@library.in"
                  className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none transition"
                />
              </div>
              <button
                disabled={loading}
                type="submit"
                className="w-full rounded-full bg-[#365CFF] py-3 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] transition disabled:opacity-60"
              >
                {loading ? "Sending OTP..." : "Send Email OTP"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyEmailOtpLogin} className="mt-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-[#646A75]">
                <span>
                  OTP sent to <strong className="text-[#171A23]">{otpEmail.trim().toLowerCase()}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode("");
                    setOtpProof("");
                    setDevOtpHint(null);
                  }}
                  className="font-bold text-[#365CFF] hover:underline"
                >
                  Change email
                </button>
              </div>
              {devOtpHint && (
                <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-xs text-[#171A23]">
                  Dev Mode OTP: <strong className="text-sm tracking-wider">{devOtpHint}</strong>
                  <button
                    type="button"
                    onClick={() => setOtpCode(devOtpHint)}
                    className="ml-3 rounded-full bg-[#FFFFFF] border border-[#E5E5E2] px-2.5 py-0.5 font-bold text-[#365CFF] hover:bg-[#E8E8E6]"
                  >
                    Auto-fill
                  </button>
                </div>
              )}
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-[#171A23]">6-Digit OTP</label>
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={sendEmailLoginOtp}
                    className="text-xs font-bold text-[#365CFF] hover:underline disabled:text-[#8A9099] disabled:no-underline"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
                  </button>
                </div>
                <input
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-center text-lg font-extrabold tracking-[0.4em] text-[#171A23] focus:border-[#365CFF] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>
              {orgChoices.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#171A23]">Select Library</label>
                  <select
                    value={organizationSlug}
                    onChange={(e) => setOrganizationSlug(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#171A23]"
                  >
                    {orgChoices.map((o) => (
                      <option key={o.id} value={o.slug}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                disabled={loading}
                type="submit"
                className="w-full rounded-full bg-[#365CFF] py-3 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.45)] hover:bg-[#2a4de0] transition disabled:opacity-60"
              >
                {loading ? "Verifying..." : "Verify OTP & Sign In"}
              </button>
            </form>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-[#E5E5E2] pt-5 text-xs text-[#646A75]">
            <Link href="/register" className="font-bold text-[#365CFF] hover:underline">
              New Library? Start Trial
            </Link>
            <Link href="/admin/login" className="hover:text-[#171A23] hover:underline">
              Super Admin Portal
            </Link>
          </div>
        </div>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
