"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PlatformWhatsappBillingPanel } from "@/components/superadmin/PlatformWhatsappBillingPanel";

export default function SuperAdminDashboardPage() {
  const router = useRouter();
  const [metrics, setMetrics] = useState<{
    totalOrganizations: number;
    activeOrganizations: number;
    trialOrganizations: number;
    paidOrganizations: number;
    mrrPaise: number;
    arrPaise: number;
    trialConversionPct: number;
    openSupportTickets: number;
  } | null>(null);
  const [orgs, setOrgs] = useState<Array<{
    id: string;
    name: string;
    city: string;
    status: string;
    planCode: string | null;
    usage: { branches: number; seats: number; activeStudents: number };
  }>>([]);
  const [plans, setPlans] = useState<Array<{
    id: string;
    code: string;
    version: number;
    displayName: string;
    monthlyPricePaise: number;
    annualPricePaise: number;
    isActiveForNew: boolean;
  }>>([]);

  const loadAll = useCallback(async () => {
    const [aRes, oRes, pRes] = await Promise.all([
      fetch("/api/admin/analytics"),
      fetch("/api/admin/organizations"),
      fetch("/api/admin/plans"),
    ]);
    if (aRes.status === 401) {
      router.push("/admin/login");
      return;
    }
    const [aJ, oJ, pJ] = await Promise.all([aRes.json(), oRes.json(), pRes.json()]);
    if (aJ.success) setMetrics(aJ.data.metrics);
    if (oJ.success) setOrgs(oJ.data.organizations);
    if (pJ.success) setPlans(pJ.data.plans);
  }, [router]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function toggleOrgStatus(id: string, currentStatus: string) {
    const nextStatus = currentStatus === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    await fetch(`/api/admin/organizations/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    loadAll();
  }

  const fmtInr = (paise: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
      paise / 100
    );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <header className="mx-auto max-w-7xl flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-bold text-white">LibraryOS India — Super Admin</h1>
          <p className="text-xs text-slate-400">Central SaaS Governance, Plans, &amp; Platform Metrics</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            router.push("/admin/login");
          }}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
        >
          Sign Out
        </button>
      </header>

      <main className="mx-auto max-w-7xl mt-6 space-y-8">
        {metrics && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="text-xs text-slate-400">Organizations</div>
              <div className="mt-1 text-2xl font-bold">{metrics.totalOrganizations}</div>
              <div className="mt-1 text-xs text-slate-400">
                Trial: {metrics.trialOrganizations} • Paid: {metrics.paidOrganizations}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="text-xs text-slate-400">Monthly Recurring Revenue</div>
              <div className="mt-1 text-2xl font-bold text-emerald-400">{fmtInr(metrics.mrrPaise)}</div>
              <div className="mt-1 text-xs text-slate-400">ARR: {fmtInr(metrics.arrPaise)}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="text-xs text-slate-400">Trial Conversion</div>
              <div className="mt-1 text-2xl font-bold">{metrics.trialConversionPct}%</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <div className="text-xs text-slate-400">Open Support Tickets</div>
              <div className="mt-1 text-2xl font-bold">{metrics.openSupportTickets}</div>
            </div>
          </div>
        )}

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-base font-semibold">Registered Organizations</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Library</th>
                  <th className="py-2 pr-4">City</th>
                  <th className="py-2 pr-4">Plan</th>
                  <th className="py-2 pr-4">Usage (B/S/Stu)</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {orgs.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-4 font-medium">{o.name}</td>
                    <td className="py-2.5 pr-4">{o.city}</td>
                    <td className="py-2.5 pr-4">{o.planCode || "—"}</td>
                    <td className="py-2.5 pr-4 text-xs text-slate-300">
                      {o.usage.branches} / {o.usage.seats} / {o.usage.activeStudents}
                    </td>
                    <td className="py-2.5 pr-4">{o.status}</td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleOrgStatus(o.id, o.status)}
                        className="rounded bg-slate-800 px-2.5 py-1 text-xs font-semibold hover:bg-slate-700"
                      >
                        {o.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-base font-semibold">Versioned Subscription Plans</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {plans
              .filter((p) => p.isActiveForNew)
              .map((p) => (
                <div key={p.id} className="rounded-lg border border-slate-800 bg-slate-950 p-4">
                  <div className="text-xs text-blue-400">
                    {p.code} (v{p.version})
                  </div>
                  <div className="mt-1 font-bold">{p.displayName}</div>
                  <div className="mt-2 text-xs text-slate-300">
                    Monthly: {fmtInr(p.monthlyPricePaise)}
                  </div>
                  <div className="text-xs text-slate-300">Annual: {fmtInr(p.annualPricePaise)}</div>
                </div>
              ))}
          </div>
        </section>

        <PlatformWhatsappBillingPanel />
      </main>
    </div>
  );
}
