"use client";

import { useCallback, useEffect, useState } from "react";

interface OverviewData {
  month: string;
  totals: {
    connectedTenants: number;
    activeWhatsappAccounts: number;
    sentCount: number;
    deliveredCount: number;
    failedCount: number;
    platformEstimatedSpendMicros: number;
    actualInvoiceTotalMicros: number;
    platformBudgetMicros: number;
    budgetConsumptionPct: number;
    webhookFailuresCount: number;
    reconciliationDiscrepancies: number;
  };
  tenants: Array<{
    organizationId: string;
    orgName: string;
    planCode: string | null;
    monthlyAllowanceCredits: number | null;
    bonusCredits: number | null;
    usedCredits: number | null;
    remainingCredits: number | null;
    usagePct: number;
    isPaused: boolean | null;
    estimatedCostMicros: number;
    actualCostMicros: number;
  }>;
  highUsageTenants: Array<{ organizationId: string; orgName: string; usagePct: number }>;
  planWiseUsage: Array<{ planCode: string | null; tenants: number; usedCredits: number }>;
  webhookFailures: Array<{
    id: string;
    providerType: string;
    providerEventId: string;
    eventStatus: string;
    processingError: string | null;
    createdAt: string;
  }>;
  invoices: Array<{
    id: string;
    providerType: string;
    periodKey: string;
    invoiceReference: string;
    currency: string;
    providerReportedBillableCount: number;
    internalDeliveredCount: number;
    discrepancyCount: number;
    providerTotalMicros: number;
    internalEstimatedMicros: number;
    discrepancyMicros: number;
    reconciliationStatus: string;
  }>;
  controls: {
    globalPaused: boolean;
    pauseReason: string | null;
    monthlyPlatformBudgetMicros: number;
  } | null;
}

interface EntitlementRow {
  planCode: "FREE" | "STARTER" | "PROFESSIONAL" | "BUSINESS" | "ENTERPRISE";
  monthlyCredits: number;
  trialCredits: number;
  dailyMessageLimit: number | null;
  monthlyMessageLimit: number | null;
  marketingEnabled: boolean;
  maxMarketingMessages: number | null;
  maxConnectedNumbers: number;
  maxBranchesUsingWa: number;
}

interface RateCardRow {
  id: string;
  providerType: string;
  recipientCountry: string;
  currency: string;
  messageCategory: string;
  rateMicros: number;
  providerMarkupBps: number;
  taxTreatment: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceReference: string;
}

export function PlatformWhatsappBillingPanel() {
  const [month, setMonth] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).slice(0, 7)
  );
  const [filterProvider, setFilterProvider] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [entitlements, setEntitlements] = useState<EntitlementRow[]>([]);
  const [rateCards, setRateCards] = useState<RateCardRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Forms
  const [selectedOrgId, setSelectedOrgId] = useState("");
  const [adjustCredits, setAdjustCredits] = useState("200");
  const [adjustReason, setAdjustReason] = useState("Promotional credit top-up");

  const [rcProvider, setRcProvider] = useState<"META_CLOUD" | "APPROVED_BSP">("META_CLOUD");
  const [rcCountry, setRcCountry] = useState("IN");
  const [rcCategory, setRcCategory] = useState<"UTILITY" | "AUTHENTICATION" | "SERVICE" | "MARKETING">("UTILITY");
  const [rcRateInr, setRcRateInr] = useState("0.115");
  const [rcSource, setRcSource] = useState("Meta India Rate Schedule");

  const [invRef, setInvRef] = useState("");
  const [invCount, setInvCount] = useState("0");
  const [invSubtotalInr, setInvSubtotalInr] = useState("0");
  const [invTaxInr, setInvTaxInr] = useState("0");

  const loadAll = useCallback(async () => {
    const qs = new URLSearchParams({ month });
    if (filterProvider) qs.set("providerType", filterProvider);
    if (filterCategory) qs.set("category", filterCategory);

    const [ovRes, entRes, rcRes] = await Promise.all([
      fetch(`/api/admin/whatsapp/overview?${qs.toString()}`),
      fetch("/api/admin/whatsapp/entitlements"),
      fetch("/api/admin/whatsapp/rate-cards"),
    ]);
    const [ovJ, entJ, rcJ] = await Promise.all([ovRes.json(), entRes.json(), rcRes.json()]);
    if (ovJ.success) setOverview(ovJ.data);
    if (entJ.success) setEntitlements(entJ.data.entitlements);
    if (rcJ.success) setRateCards(rcJ.data.rateCards);
  }, [filterCategory, filterProvider, month]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const fmtMicrosInr = (micros: number) =>
    `₹${(micros / 1_000_000).toFixed(2)}`;

  async function handleGlobalKillSwitch(paused: boolean) {
    const res = await fetch("/api/admin/whatsapp/providers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        globalPaused: paused,
        pauseReason: paused ? "Paused by Super Admin" : null,
      }),
    });
    const j = await res.json();
    if (j.success) {
      setNotice(paused ? "Platform global WhatsApp messaging paused." : "Platform global WhatsApp messaging resumed.");
      loadAll();
    }
  }

  async function handleAdjustTenant(
    action: "GRANT_CREDITS" | "TEMP_EXTENSION" | "PAUSE" | "RESUME"
  ) {
    if (!selectedOrgId) return;
    const res = await fetch(`/api/admin/whatsapp/tenants/${selectedOrgId}/adjust`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        creditsDelta: Number(adjustCredits || "0"),
        reason: adjustReason,
      }),
    });
    const j = await res.json();
    if (j.success) {
      setNotice(`Tenant wallet action (${action}) recorded cleanly.`);
      loadAll();
    }
  }

  async function handleUpdateEntitlement(row: EntitlementRow) {
    const res = await fetch("/api/admin/whatsapp/entitlements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(row),
    });
    const j = await res.json();
    if (j.success) {
      setNotice(`Saved ${row.planCode} WhatsApp entitlement.`);
      loadAll();
    }
  }

  async function handlePublishRateCard(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/whatsapp/rate-cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        providerType: rcProvider,
        recipientCountry: rcCountry,
        currency: "INR",
        messageCategory: rcCategory,
        rateMicros: Math.round(Number(rcRateInr) * 1_000_000),
        sourceReference: rcSource,
      }),
    });
    const j = await res.json();
    if (j.success) {
      setNotice("New versioned WhatsApp rate card published.");
      loadAll();
    }
  }

  async function handleReconcileInvoice(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/whatsapp/reconciliation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        providerType: rcProvider,
        periodKey: month,
        invoiceReference: invRef,
        currency: "INR",
        lineItems: [
          {
            category: "AGGREGATE",
            providerBillableCount: Number(invCount),
            actualSubtotalMicros: Math.round(Number(invSubtotalInr) * 1_000_000),
            taxMicros: Math.round(Number(invTaxInr) * 1_000_000),
          },
        ],
      }),
    });
    const j = await res.json();
    if (j.success) {
      setNotice(`Invoice reconciled (${j.data.invoice.reconciliationStatus}).`);
      setInvRef("");
      loadAll();
    }
  }

  if (!overview) return null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-white">
            Platform-Funded WhatsApp Billing, Wallets &amp; Reconciliation
          </h2>
          <p className="text-xs text-slate-400">
            Track Meta/BSP credit-line spend, plan allowances, tenant credits, rate cards, and invoices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200"
          />
          <select
            value={filterProvider}
            onChange={(e) => setFilterProvider(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200"
          >
            <option value="">All Providers</option>
            <option value="META_CLOUD">META_CLOUD</option>
            <option value="APPROVED_BSP">APPROVED_BSP</option>
          </select>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200"
          >
            <option value="">All Categories</option>
            <option value="UTILITY">UTILITY</option>
            <option value="AUTHENTICATION">AUTHENTICATION</option>
            <option value="SERVICE">SERVICE</option>
            <option value="MARKETING">MARKETING</option>
          </select>
          <button
            type="button"
            onClick={() => handleGlobalKillSwitch(!overview.controls?.globalPaused)}
            className={`rounded-lg px-3 py-1.5 font-bold ${
              overview.controls?.globalPaused
                ? "bg-emerald-600 text-white"
                : "bg-rose-600 text-white"
            }`}
          >
            {overview.controls?.globalPaused ? "Resume Global WhatsApp" : "Global Kill Switch"}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-700 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-slate-400">Connected Tenants / Accounts</div>
          <div className="mt-1 text-xl font-bold text-white">
            {overview.totals.connectedTenants} / {overview.totals.activeWhatsappAccounts}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-slate-400">Sent / Delivered / Failed</div>
          <div className="mt-1 text-xl font-bold text-emerald-400">
            {overview.totals.sentCount} / {overview.totals.deliveredCount} /{" "}
            <span className="text-rose-400">{overview.totals.failedCount}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-slate-400">Est. vs Actual Provider Cost</div>
          <div className="mt-1 text-base font-bold text-white">
            {fmtMicrosInr(overview.totals.platformEstimatedSpendMicros)} vs{" "}
            {fmtMicrosInr(overview.totals.actualInvoiceTotalMicros)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-slate-400">Monthly Budget Used</div>
          <div className="mt-1 text-xl font-bold text-amber-300">
            {overview.totals.budgetConsumptionPct}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-slate-400">Webhook Errors / Discrepancies</div>
          <div className="mt-1 text-xl font-bold text-rose-400">
            {overview.totals.webhookFailuresCount} / {overview.totals.reconciliationDiscrepancies}
          </div>
        </div>
      </div>

      {/* Tenant Wallets & Controls */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white">Tenant Wallets, High-Usage &amp; Adjustments</h3>
        <div className="flex flex-wrap gap-2 items-center text-xs bg-slate-950 p-3 rounded-xl border border-slate-800">
          <select
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
            className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
          >
            <option value="">Select tenant...</option>
            {overview.tenants.map((t) => (
              <option key={t.organizationId} value={t.organizationId}>
                {t.orgName} ({t.planCode || "—"}) — Rem: {t.remainingCredits ?? 0}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={adjustCredits}
            onChange={(e) => setAdjustCredits(e.target.value)}
            placeholder="Credits"
            className="w-24 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
          />
          <input
            value={adjustReason}
            onChange={(e) => setAdjustReason(e.target.value)}
            placeholder="Audit reason..."
            className="flex-1 min-w-44 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200"
          />
          <button
            type="button"
            onClick={() => handleAdjustTenant("GRANT_CREDITS")}
            className="rounded bg-emerald-600 px-3 py-1.5 font-bold text-white"
          >
            + Grant Credits
          </button>
          <button
            type="button"
            onClick={() => handleAdjustTenant("TEMP_EXTENSION")}
            className="rounded bg-blue-600 px-3 py-1.5 font-bold text-white"
          >
            Temp Extension
          </button>
          <button
            type="button"
            onClick={() => handleAdjustTenant("PAUSE")}
            className="rounded bg-rose-600 px-3 py-1.5 font-bold text-white"
          >
            Pause Tenant
          </button>
          <button
            type="button"
            onClick={() => handleAdjustTenant("RESUME")}
            className="rounded bg-slate-700 px-3 py-1.5 font-bold text-white"
          >
            Resume Tenant
          </button>
        </div>
      </div>

      {/* Editable Plan Entitlements */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white">Plan WhatsApp Entitlements (Editable)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Monthly Credits</th>
                <th className="py-2 pr-3">Trial Credits</th>
                <th className="py-2 pr-3">Marketing Enabled</th>
                <th className="py-2 pr-3">Max Numbers</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {entitlements.map((row) => (
                <tr key={row.planCode}>
                  <td className="py-2 pr-3 font-bold text-white">{row.planCode}</td>
                  <td className="py-2 pr-3">
                    <input
                      type="number"
                      value={row.monthlyCredits}
                      onChange={(e) =>
                        setEntitlements((prev) =>
                          prev.map((x) =>
                            x.planCode === row.planCode
                              ? { ...x, monthlyCredits: Number(e.target.value || 0) }
                              : x
                          )
                        )
                      }
                      className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      type="number"
                      value={row.trialCredits}
                      onChange={(e) =>
                        setEntitlements((prev) =>
                          prev.map((x) =>
                            x.planCode === row.planCode
                              ? { ...x, trialCredits: Number(e.target.value || 0) }
                              : x
                          )
                        )
                      }
                      className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-200"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      type="checkbox"
                      checked={row.marketingEnabled}
                      onChange={(e) =>
                        setEntitlements((prev) =>
                          prev.map((x) =>
                            x.planCode === row.planCode
                              ? { ...x, marketingEnabled: e.target.checked }
                              : x
                          )
                        )
                      }
                    />
                  </td>
                  <td className="py-2 pr-3">{row.maxConnectedNumbers}</td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateEntitlement(row)}
                      className="rounded bg-slate-800 px-2.5 py-1 font-semibold text-white hover:bg-slate-700"
                    >
                      Save
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Versioned Rate Cards & Monthly Invoice Reconciliation */}
      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={handlePublishRateCard} className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3 text-xs">
          <h3 className="font-bold text-white">Versioned Rate Cards ({rateCards.length} versions)</h3>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={rcProvider}
              onChange={(e) => setRcProvider(e.target.value as typeof rcProvider)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            >
              <option value="META_CLOUD">META_CLOUD</option>
              <option value="APPROVED_BSP">APPROVED_BSP</option>
            </select>
            <input
              value={rcCountry}
              onChange={(e) => setRcCountry(e.target.value.toUpperCase())}
              placeholder="Country (IN)"
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            />
            <select
              value={rcCategory}
              onChange={(e) => setRcCategory(e.target.value as typeof rcCategory)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            >
              <option value="UTILITY">UTILITY</option>
              <option value="AUTHENTICATION">AUTHENTICATION</option>
              <option value="SERVICE">SERVICE</option>
              <option value="MARKETING">MARKETING</option>
            </select>
            <input
              value={rcRateInr}
              onChange={(e) => setRcRateInr(e.target.value)}
              placeholder="Rate INR (e.g. 0.115)"
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            />
          </div>
          <input
            required
            value={rcSource}
            onChange={(e) => setRcSource(e.target.value)}
            placeholder="Source / Tariff Reference"
            className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
          />
          <button type="submit" className="rounded bg-blue-600 px-3 py-1.5 font-bold text-white">
            Publish New Rate Version
          </button>
        </form>

        <form onSubmit={handleReconcileInvoice} className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3 text-xs">
          <h3 className="font-bold text-white">Monthly Provider Invoice Reconciliation ({month})</h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={invRef}
              onChange={(e) => setInvRef(e.target.value)}
              placeholder="Provider Invoice Ref"
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            />
            <input
              type="number"
              value={invCount}
              onChange={(e) => setInvCount(e.target.value)}
              placeholder="Billable Count"
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            />
            <input
              value={invSubtotalInr}
              onChange={(e) => setInvSubtotalInr(e.target.value)}
              placeholder="Subtotal INR"
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            />
            <input
              value={invTaxInr}
              onChange={(e) => setInvTaxInr(e.target.value)}
              placeholder="Tax / GST INR"
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200"
            />
          </div>
          <button type="submit" className="rounded bg-emerald-600 px-3 py-1.5 font-bold text-white">
            Run Monthly Reconciliation
          </button>
          {overview.invoices.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-800">
              {overview.invoices.map((inv) => (
                <div key={inv.id} className="flex justify-between text-[11px] text-slate-300">
                  <span>{inv.invoiceReference}</span>
                  <span>
                    Δ {inv.discrepancyCount} msgs •{" "}
                    <strong className="text-amber-300">{inv.reconciliationStatus}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
