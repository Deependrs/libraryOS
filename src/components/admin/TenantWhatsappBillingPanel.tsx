"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface TenantWhatsappUsagePayload {
  periodKey: string;
  planCode: string;
  subStatus: string;
  usagePct: number;
  alertLevel: string;
  wallet: {
    id: string;
    monthlyAllowanceCredits: number;
    bonusCredits: number;
    usedCredits: number;
    remainingCredits: number;
    marketingUsedCount: number;
    temporaryExtensionCredits: number;
    temporaryExtensionUntil: string | null;
    isPaused: boolean;
    pauseReason: string | null;
    cycleStartedAt: string;
    cycleExpiresAt: string;
  };
  entitlement: {
    dailyMessageLimit: number | null;
    monthlyMessageLimit: number | null;
    marketingEnabled: boolean;
    maxMarketingMessages: number | null;
    maxConnectedNumbers: number;
    maxBranchesUsingWa: number;
    overagePolicy: string;
    creditWeightsJson: Record<string, number>;
  };
  accounts: Array<{
    id: string;
    branchId: string | null;
    mode: string;
    providerType: string;
    wabaId: string | null;
    phoneNumberId: string;
    displayPhone: string;
    verifiedName: string | null;
    onboardingStatus: string;
    platformBillingEligible: boolean;
    status: string;
  }>;
  platformControls: { globalPaused: boolean; pauseReason: string | null };
  categoryStats: Array<{
    category: string;
    deliveryStatus: string;
    count: number;
    credits: number;
  }>;
  monthlyUsage: Array<{
    category: string;
    deliveredCount: number;
    creditsDebited: number;
  }>;
  recentMessages: Array<{
    id: string;
    studentName: string;
    studentCode: string;
    recipientE164: string;
    templateKey: string;
    category: string;
    deliveryStatus: string;
    creditsCharged: number;
    billingStatus: string;
    errorMessage: string | null;
    createdAt: string;
  }>;
  consentsSummary: Array<{
    studentId: string;
    fullName: string;
    studentCode: string;
    mobileE164: string;
    utilityOptIn: boolean;
    marketingOptIn: boolean;
    optedOutAt: string | null;
    optOutReason: string | null;
  }>;
  ledger: Array<{
    id: string;
    entryType: string;
    creditsDelta: number;
    balanceAfter: number;
    note: string | null;
    createdAt: string;
  }>;
  providerEnvStatus: {
    metaCloudConfigured: boolean;
    metaEmbeddedSignupConfigured: boolean;
    bspConfigured: boolean;
  };
}

interface Props {
  branches: Array<{ id: string; name: string; code: string }>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function TenantWhatsappBillingPanel({ branches, onNotice, onError }: Props) {
  const [data, setData] = useState<TenantWhatsappUsagePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<"USAGE" | "ONBOARDING" | "CONSENTS" | "LEDGER">("USAGE");

  const [mode, setMode] = useState<"PLATFORM_MANAGED" | "BYO_WABA">("PLATFORM_MANAGED");
  const [providerType, setProviderType] = useState<"META_CLOUD" | "APPROVED_BSP">("META_CLOUD");
  const [branchId, setBranchId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [displayPhone, setDisplayPhone] = useState("");
  const [verifiedName, setVerifiedName] = useState("");
  const [embeddedUrlInfo, setEmbeddedUrlInfo] = useState<string | null>(null);

  const loadUsage = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/whatsapp/usage");
    const j = await res.json();
    if (j.success) setData(j.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadUsage();
  }, [loadUsage]);

  async function handleStartEmbeddedSignup() {
    onError("");
    const res = await fetch("/api/whatsapp/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "START_EMBEDDED_SIGNUP" }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to initiate onboarding");
    if (j.data.embeddedSignup?.configured && j.data.embeddedSignup?.url) {
      setEmbeddedUrlInfo(j.data.embeddedSignup.url);
      onNotice("Embedded Signup OAuth URL generated.");
    } else {
      setEmbeddedUrlInfo(
        j.data.embeddedSignup?.reason ||
          "Meta Embedded Signup requires META_APP_ID & META_EMBEDDED_SIGNUP_CONFIG_ID."
      );
      onNotice("Meta Embedded Signup is not configured in environment yet.");
    }
  }

  async function handleConnectAccount(e: React.FormEvent) {
    e.preventDefault();
    onError("");
    const res = await fetch("/api/whatsapp/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "COMPLETE_CONNECTION",
        mode,
        providerType,
        branchId: branchId || null,
        wabaId,
        phoneNumberId,
        displayPhone,
        verifiedName: verifiedName || undefined,
      }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to connect WABA account");
    onNotice(
      j.data.providerConfigured
        ? "Tenant WhatsApp Business Account connected & active."
        : "Tenant WABA registered. Note: Platform Meta/BSP API token is not yet configured in environment."
    );
    loadUsage();
  }

  async function handleSyncTemplates(accountId?: string) {
    onError("");
    const res = await fetch("/api/whatsapp/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SYNC_TEMPLATES", accountId }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Template sync failed");
    onNotice(`Synchronized ${j.data.templates?.length ?? 0} approved Utility/Marketing templates.`);
    loadUsage();
  }

  async function handleToggleKillSwitch(pause: boolean) {
    onError("");
    const res = await fetch("/api/whatsapp/kill-switch", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paused: pause,
        reason: pause ? "Paused from Library Admin Console" : "Resumed by Library Admin",
      }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to toggle WhatsApp messaging");
    onNotice(pause ? "Outbound WhatsApp messaging paused." : "Outbound WhatsApp messaging resumed.");
    loadUsage();
  }

  async function handleToggleConsent(studentId: string, utilityOptIn: boolean, marketingOptIn: boolean) {
    onError("");
    const res = await fetch("/api/whatsapp/consents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, utilityOptIn, marketingOptIn }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to update consent");
    onNotice("Student WhatsApp consent updated.");
    loadUsage();
  }

  if (loading || !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
        Loading WhatsApp platform billing wallet &amp; usage...
      </div>
    );
  }

  const deliveredTotal = data.categoryStats
    .filter((s) => s.deliveryStatus === "DELIVERED" || s.deliveryStatus === "READ")
    .reduce((sum, s) => sum + s.count, 0);
  const failedTotal = data.categoryStats
    .filter((s) => s.deliveryStatus === "FAILED")
    .reduce((sum, s) => sum + s.count, 0);
  const primaryAccount = data.accounts[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Platform Billing Mode & Live Provider Readiness Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          data.providerEnvStatus.metaCloudConfigured || data.providerEnvStatus.bspConfigured
            ? "border-emerald-200 bg-emerald-50/70"
            : "border-amber-200 bg-amber-50/80"
        }`}
      >
        <div className="flex items-start gap-2.5 text-xs">
          {data.providerEnvStatus.metaCloudConfigured || data.providerEnvStatus.bspConfigured ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-bold text-[#142B49]">
              Platform-Funded WhatsApp Model (ChapterAtoZ Pays Meta/BSP • Subscription Credits Tracked)
            </div>
            <div className="text-slate-600 mt-0.5">
              {data.providerEnvStatus.metaCloudConfigured || data.providerEnvStatus.bspConfigured
                ? "Platform WhatsApp provider transport is configured."
                : "Provider API credentials are not yet configured in environment (Meta System User Token / BSP Key missing). Live sends return PROVIDER_UNCONFIGURED rather than faking delivery."}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleToggleKillSwitch(!data.wallet.isPaused)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold ${
            data.wallet.isPaused
              ? "bg-emerald-700 text-white hover:bg-emerald-800"
              : "bg-rose-600 text-white hover:bg-rose-700"
          }`}
        >
          {data.wallet.isPaused ? (
            <>
              <PlayCircle className="h-3.5 w-3.5" /> Resume Messaging
            </>
          ) : (
            <>
              <PauseCircle className="h-3.5 w-3.5" /> Pause Messaging (Kill Switch)
            </>
          )}
        </button>
      </div>

      {(data.platformControls.globalPaused || data.wallet.isPaused || data.usagePct >= 80) && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>
            {data.platformControls.globalPaused
              ? `Platform global pause active: ${data.platformControls.pauseReason || "Maintenance"}`
              : data.wallet.isPaused
                ? `Messaging Paused: ${data.wallet.pauseReason || "Paused"}`
                : `High Usage Alert (${data.usagePct}% used). ${
                    data.usagePct >= 100
                      ? "100% credit cap reached — automated messages paused."
                      : "Upgrade plan or request temporary admin extension."
                  }`}
          </span>
        </div>
      )}

      {/* Wallet KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 airbnb-card-shadow">
          <div className="text-[11px] font-bold uppercase text-slate-500">Connected Number</div>
          <div className="mt-1.5 font-heading text-base font-extrabold text-[#142B49]">
            {primaryAccount ? primaryAccount.displayPhone : "Not Connected"}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {primaryAccount
              ? `${primaryAccount.providerType} • WABA: ${primaryAccount.wabaId || "—"}`
              : "Connect your library WABA in Onboarding"}
          </div>
        </div>

        <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 airbnb-card-shadow">
          <div className="text-[11px] font-bold uppercase text-[#142B49]">
            Credits Remaining ({data.periodKey})
          </div>
          <div className="mt-1 font-heading text-2xl font-extrabold text-[#142B49]">
            {data.wallet.remainingCredits}{" "}
            <span className="text-xs font-semibold text-slate-500">
              / {data.wallet.monthlyAllowanceCredits + data.wallet.bonusCredits}
            </span>
          </div>
          <div className="mt-2 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                data.usagePct >= 90 ? "bg-rose-600" : data.usagePct >= 80 ? "bg-amber-500" : "bg-[#16A6A1]"
              }`}
              style={{ width: `${Math.min(100, data.usagePct)}%` }}
            />
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            Used: <strong>{data.wallet.usedCredits}</strong> ({data.usagePct}%)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 airbnb-card-shadow">
          <div className="text-[11px] font-bold uppercase text-slate-500">Delivery &amp; Failure</div>
          <div className="mt-1 font-heading text-2xl font-extrabold text-emerald-700">
            {deliveredTotal}{" "}
            <span className="text-xs font-semibold text-rose-600">({failedTotal} failed)</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Failed messages are never charged credits
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 airbnb-card-shadow">
          <div className="text-[11px] font-bold uppercase text-slate-500">Plan Entitlement</div>
          <div className="mt-1 font-heading text-base font-extrabold text-[#142B49]">
            {data.planCode} ({data.subStatus})
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            Marketing: <strong>{data.entitlement.marketingEnabled ? "Enabled" : "Disabled"}</strong> •
            Weights: 1U / 1A / 1S / {data.entitlement.creditWeightsJson.MARKETING ?? 8}M
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "USAGE", label: "Usage & Categories" },
          { id: "ONBOARDING", label: "WABA Connection & Onboarding" },
          { id: "CONSENTS", label: "Student Consent & Opt-Outs" },
          { id: "LEDGER", label: "Credit Wallet Ledger & Statement" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              subTab === t.id
                ? "bg-[#142B49] text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "USAGE" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-heading text-sm font-extrabold text-[#142B49]">
              Monthly Category Breakdown ({data.periodKey})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {["UTILITY", "AUTHENTICATION", "SERVICE", "MARKETING"].map((cat) => {
                const row = data.monthlyUsage.find((m) => m.category === cat);
                return (
                  <div key={cat} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-[10px] font-bold text-slate-500">{cat}</div>
                    <div className="mt-1 text-base font-extrabold text-[#142B49]">
                      {row?.deliveredCount ?? 0}
                    </div>
                    <div className="text-[11px] text-[#16A6A1] font-semibold">
                      {row?.creditsDebited ?? 0} credits
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
            <h3 className="font-heading text-sm font-extrabold text-[#142B49]">
              Recent Dispatches &amp; Billing Status
            </h3>
            {data.recentMessages.length === 0 ? (
              <p className="text-xs text-slate-500">No WhatsApp dispatches recorded yet.</p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                {data.recentMessages.map((m) => (
                  <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#142B49]">
                        {m.studentName} • <span className="font-mono-code">{m.templateKey}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {m.category} • {m.recipientE164}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-800">
                        {m.deliveryStatus}
                      </span>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {m.billingStatus} ({m.creditsCharged} cr)
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "ONBOARDING" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-heading text-base font-extrabold text-[#142B49]">
                Connect Tenant WhatsApp Business Account (Isolated Per Library)
              </h3>
              <p className="text-xs text-slate-500">
                ChapterAtoZ Libraries never shares one sender number across unrelated libraries. Connect your own
                WABA &amp; business phone number via Meta Embedded Signup or Approved BSP.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleStartEmbeddedSignup}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#16A6A1] px-4 py-2 text-xs font-bold text-white hover:bg-[#13918d]"
              >
                <Sparkles className="h-3.5 w-3.5" /> Meta Embedded Signup
              </button>
              <button
                type="button"
                onClick={() => handleSyncTemplates(primaryAccount?.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3.5 py-2 text-xs font-bold text-[#142B49] hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Sync Templates
              </button>
            </div>
          </div>

          {embeddedUrlInfo && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              {embeddedUrlInfo}
            </div>
          )}

          <form onSubmit={handleConnectAccount} className="grid gap-3 sm:grid-cols-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700">Billing / Setup Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="PLATFORM_MANAGED">Platform-Funded (Credit Line / BSP)</option>
                <option value="BYO_WABA">BYO WABA</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Provider Adapter</label>
              <select
                value={providerType}
                onChange={(e) => setProviderType(e.target.value as typeof providerType)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="META_CLOUD">Direct Meta Cloud API</option>
                <option value="APPROVED_BSP">Approved BSP</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Branch (Optional)</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Org Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700">WABA ID</label>
              <input
                required
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="e.g. 104920394810"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Phone Number ID</label>
              <input
                required
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 3849201948"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700">Display Phone (+91...)</label>
              <input
                required
                value={displayPhone}
                onChange={(e) => setDisplayPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700">Verified Business Name</label>
              <input
                value={verifiedName}
                onChange={(e) => setVerifiedName(e.target.value)}
                placeholder="Optional display name"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-xl bg-[#142B49] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1b3a61]"
              >
                Save WABA Connection
              </button>
            </div>
          </form>
        </div>
      )}

      {subTab === "CONSENTS" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#16A6A1]" />
            <h3 className="font-heading text-sm font-extrabold text-[#142B49]">
              Student WhatsApp Consent &amp; Opt-Out Register
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Mobile</th>
                  <th className="px-3 py-2">Utility Opt-In</th>
                  <th className="px-3 py-2">Marketing Opt-In</th>
                  <th className="px-3 py-2">Opt-Out Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.consentsSummary.map((c) => (
                  <tr key={c.studentId}>
                    <td className="px-3 py-2 font-semibold text-[#142B49]">
                      {c.fullName} ({c.studentCode})
                    </td>
                    <td className="px-3 py-2 font-mono-code">{c.mobileE164}</td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={c.utilityOptIn}
                        onChange={(e) =>
                          handleToggleConsent(c.studentId, e.target.checked, c.marketingOptIn)
                        }
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={c.marketingOptIn}
                        onChange={(e) =>
                          handleToggleConsent(c.studentId, c.utilityOptIn, e.target.checked)
                        }
                      />
                    </td>
                    <td className="px-3 py-2">
                      {c.optedOutAt ? (
                        <span className="text-rose-600 font-bold">
                          Opted Out ({c.optOutReason || "STOP"})
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">Active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "LEDGER" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#16A6A1]" />
            <h3 className="font-heading text-sm font-extrabold text-[#142B49]">
              Immutable Credit Wallet Ledger ({data.periodKey})
            </h3>
          </div>
          {data.ledger.length === 0 ? (
            <p className="text-xs text-slate-500">No wallet ledger entries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Entry Type</th>
                    <th className="px-3 py-2">Credits Delta</th>
                    <th className="px-3 py-2">Balance After</th>
                    <th className="px-3 py-2">Details</th>
                    <th className="px-3 py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {data.ledger.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2 font-bold text-[#142B49]">{l.entryType}</td>
                      <td
                        className={`px-3 py-2 font-bold ${
                          l.creditsDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {l.creditsDelta >= 0 ? `+${l.creditsDelta}` : l.creditsDelta}
                      </td>
                      <td className="px-3 py-2 font-mono-code">{l.balanceAfter}</td>
                      <td className="px-3 py-2 text-slate-600">{l.note || "—"}</td>
                      <td className="px-3 py-2 text-slate-500">
                        {new Date(l.createdAt).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
