"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();

  const [authMode, setAuthMode] = useState<"PASSWORD" | "OTP">("PASSWORD");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [otpMobile, setOtpMobile] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpProof, setOtpProof] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [orgChoices, setOrgChoices] = useState<Array<{ id: string; slug: string; name: string }>>([]);
  const [organizationSlug, setOrganizationSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function completeLoginRedirect() {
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

  async function handleSendMobileOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "MOBILE_LOGIN", target: otpMobile.trim() }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to send OTP");
      if (json.data.devOtp) setDevOtpHint(json.data.devOtp);
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyMobileOtpLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      let proof = otpProof;
      if (!proof) {
        const vRes = await fetch("/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            purpose: "MOBILE_LOGIN",
            target: otpMobile.trim(),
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
          identifier: otpMobile.trim(),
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
    <div className="min-h-screen bg-slate-50 grid md:grid-cols-12">
      <div className="hidden md:flex md:col-span-6 relative overflow-hidden bg-[#142B49]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/libraries/hero-study-hall.jpg"
          alt="Modern reading room hall"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#142B49] via-[#142B49]/40 to-transparent p-12 flex flex-col justify-between text-white">
          <div className="inline-flex items-center gap-2 text-sm font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#16A6A1] text-white font-heading">
              L
            </span>
            LibraryOS India
          </div>
          <div className="max-w-md space-y-3">
            <span className="inline-block rounded-full bg-white/15 backdrop-blur px-3 py-1 text-[11px] font-bold text-[#9EE5E1]">
              Multi-Branch Study Hall Command Center
            </span>
            <h2 className="font-heading text-3xl font-extrabold leading-tight">
              Manage seats, enquiries, cash drop boxes &amp; renewals in one calm workspace.
            </h2>
            <p className="text-sm text-slate-200">
              Built with PostgreSQL Row-Level Security, paise-exact financial ledgers, and one-tap overdue WhatsApp &amp; Call follow-ups.
            </p>
          </div>
        </div>
      </div>

      <div className="md:col-span-6 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white p-8 airbnb-shadow">
          <div className="flex items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-[#142B49]">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#142B49] text-xs font-heading text-white">
                L
              </span>
              LibraryOS India
            </Link>
          </div>
          <h1 className="mt-5 font-heading text-2xl font-extrabold text-[#142B49]">{t("loginTitle")}</h1>
          <p className="mt-1 text-sm text-slate-500">Owner &amp; Staff Workspace Sign-In</p>

        <div className="mt-5 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setAuthMode("PASSWORD");
              setError(null);
            }}
            className={`rounded-lg py-2 transition ${
              authMode === "PASSWORD" ? "bg-white text-[#142B49] shadow-2xs" : "text-slate-600"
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
            className={`rounded-lg py-2 transition ${
              authMode === "OTP" ? "bg-white text-[#142B49] shadow-2xs" : "text-slate-600"
            }`}
          >
            Mobile OTP Login
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        {authMode === "PASSWORD" ? (
        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Email or Mobile (+91)</label>
            <input
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="owner@library.in or 9876543210"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Password</label>
            <div className="relative mt-1">
              <input
                required
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {orgChoices.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Select Library</label>
              <select
                value={organizationSlug}
                onChange={(e) => setOrganizationSlug(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
            className="w-full rounded-xl bg-[#142B49] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1c3b63] transition disabled:opacity-60"
          >
            {loading ? "Signing in..." : t("signIn")}
          </button>
        </form>
        ) : !otpSent ? (
        <form onSubmit={handleSendMobileOtp} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Staff / Owner Mobile (+91)</label>
            <input
              required
              value={otpMobile}
              onChange={(e) => setOtpMobile(e.target.value)}
              placeholder="9876543210"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <button
            disabled={loading}
            type="submit"
            className="w-full rounded-xl bg-[#142B49] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1c3b63] transition disabled:opacity-60"
          >
            {loading ? "Sending OTP..." : "Send Login OTP"}
          </button>
        </form>
        ) : (
        <form onSubmit={handleVerifyMobileOtpLogin} className="mt-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>OTP sent to <strong>{otpMobile}</strong></span>
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtpCode("");
                setOtpProof("");
                setDevOtpHint(null);
              }}
              className="font-semibold text-[#16A6A1] hover:underline"
            >
              Change number
            </button>
          </div>
          {devOtpHint && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Dev Mode OTP: <strong className="text-sm tracking-wider">{devOtpHint}</strong>
              <button
                type="button"
                onClick={() => setOtpCode(devOtpHint)}
                className="ml-3 rounded bg-amber-200 px-2 py-0.5 font-semibold text-amber-950 hover:bg-amber-300"
              >
                Auto-fill
              </button>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700">6-Digit OTP</label>
            <input
              required
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="123456"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.4em] focus:border-blue-600 focus:outline-none"
            />
          </div>
          {orgChoices.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Select Library</label>
              <select
                value={organizationSlug}
                onChange={(e) => setOrganizationSlug(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
            className="w-full rounded-xl bg-[#142B49] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1c3b63] transition disabled:opacity-60"
          >
            {loading ? "Verifying..." : "Verify OTP & Sign In"}
          </button>
        </form>
        )}

        <div className="mt-6 flex items-center justify-between text-xs text-slate-500">
          <Link href="/register" className="font-semibold text-[#16A6A1] hover:underline">
            New Library? Start Trial
          </Link>
          <Link href="/admin/login" className="hover:underline">
            Super Admin Portal
          </Link>
        </div>
      </div>
      </div>
    </div>
  );
}
