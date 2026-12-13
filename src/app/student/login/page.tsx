"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, GraduationCap } from "lucide-react";

export default function StudentLoginPage() {
  const router = useRouter();
  const [mobile, setMobile] = useState("");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const m = new URLSearchParams(window.location.search).get("mobile");
    if (m) setMobile(m);
  }, []);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [libraries, setLibraries] = useState<Array<{ slug: string; name: string; city: string }>>([]);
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

      router.push("/student");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 grid md:grid-cols-12">
      <div className="hidden md:flex md:col-span-6 relative overflow-hidden bg-[#142B49]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/libraries/study-cabins.jpg"
          alt="Private quiet study cabins"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#142B49] via-[#142B49]/45 to-transparent p-12 flex flex-col justify-between text-white">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#16A6A1] text-white font-heading">
              L
            </span>
            LibraryOS Student Portal
          </Link>
          <div className="max-w-md space-y-3">
            <span className="inline-block rounded-full bg-white/15 backdrop-blur px-3 py-1 text-[11px] font-bold text-[#9EE5E1]">
              Zero Peer Visibility • Private Access
            </span>
            <h2 className="font-heading text-3xl font-extrabold leading-tight">
              Your membership, manual monthly renewals &amp; bilingual PDF receipts in one calm place.
            </h2>
            <p className="text-sm text-slate-200">
              No automatic recurring deductions — renew manually via UPI, Card, or Cash Drop Box only when you choose.
            </p>
          </div>
        </div>
      </div>

      <div className="md:col-span-6 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white p-8 airbnb-shadow">
          <div className="flex items-center justify-between">
            <Link href="/libraries" className="text-xs font-semibold text-[#16A6A1] hover:underline">
              ← Find a Library
            </Link>
            <Link href="/login" className="text-xs text-slate-500 hover:underline">
              Owner / Staff Login
            </Link>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal-50 text-[#16A6A1]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-heading text-xl font-extrabold text-[#142B49]">Student Portal Login</h1>
              <p className="text-xs text-slate-500">Private account — only your membership &amp; requests</p>
            </div>
          </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">Registered Mobile (+91)</label>
            <input
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="9876543210"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-2.5 text-slate-400"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {libraries.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700">Select Your Library</label>
              <select
                value={organizationSlug}
                onChange={(e) => setOrganizationSlug(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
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
            className="w-full rounded-xl bg-[#142B49] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1c3b63] transition"
          >
            {loading ? "Signing in..." : "Sign In to My Account"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500">
          Not registered yet?{" "}
          <Link href="/libraries" className="font-semibold text-[#16A6A1] hover:underline">
            Browse nearby libraries &amp; register
          </Link>
        </p>
      </div>
      </div>
    </div>
  );
}
