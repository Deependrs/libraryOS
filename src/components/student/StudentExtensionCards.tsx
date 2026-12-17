"use client";

import { useState } from "react";

interface MembershipOption {
  id: string;
  planNameSnapshot: string;
  endDate: string;
}

interface Props {
  memberships: MembershipOption[];
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onSubmitted: () => void;
}

const ALLOWED_EXTENSION_DAYS = [2, 3, 4] as const;

export function StudentExtensionCards({
  memberships,
  onNotice,
  onError,
  onSubmitted,
}: Props) {
  const defaultId = memberships[0]?.id || "";
  const [memId, setMemId] = useState(defaultId);
  const [memDays, setMemDays] = useState<2 | 3 | 4>(2);
  const [memReason, setMemReason] = useState("");
  const [renId, setRenId] = useState(defaultId);
  const [renDays, setRenDays] = useState<2 | 3 | 4>(2);
  const [renReason, setRenReason] = useState("");
  const [busyType, setBusyType] = useState<"MEMBERSHIP_EXTEND" | "RENEWAL_GRACE_EXTEND" | null>(
    null
  );

  async function submitExtension(
    e: React.FormEvent,
    requestType: "MEMBERSHIP_EXTEND" | "RENEWAL_GRACE_EXTEND"
  ) {
    e.preventDefault();
    onError("");
    onNotice("");
    setBusyType(requestType);
    try {
      const membershipId =
        (requestType === "MEMBERSHIP_EXTEND" ? memId : renId) || memberships[0]?.id || "";
      const requestedDays = requestType === "MEMBERSHIP_EXTEND" ? memDays : renDays;
      const reason = requestType === "MEMBERSHIP_EXTEND" ? memReason : renReason;

      const res = await fetch("/api/student/extension-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId, requestType, requestedDays, reason }),
      });
      const j = await res.json();
      if (!j.success) {
        onError(j.error?.message || "Could not submit request");
        return;
      }
      onNotice(
        requestType === "MEMBERSHIP_EXTEND"
          ? `Membership date extension (${requestedDays} days) request sent for approval.`
          : `Renewal grace extension (${requestedDays} days) request sent for approval.`
      );
      if (requestType === "MEMBERSHIP_EXTEND") setMemReason("");
      else setRenReason("");
      onSubmitted();
    } finally {
      setBusyType(null);
    }
  }

  return (
    <section className="grid gap-4 md:grid-cols-2">
      <form
        onSubmit={(e) => submitExtension(e, "MEMBERSHIP_EXTEND")}
        className="rounded-3xl border border-[#E5E5E2] bg-[#FFFFFF] p-5 space-y-3 shadow-[0_12px_32px_-22px_rgba(23,26,35,0.1)]"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#171A23]">
            1. Request Membership Date Extension
          </h2>
          <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-0.5 text-[10px] font-bold text-[#365CFF]">
            Limit: 2–4 Days
          </span>
        </div>
        <select
          value={memId || defaultId}
          onChange={(e) => setMemId(e.target.value)}
          className="w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-2 text-xs text-[#171A23]"
        >
          {memberships.map((m) => (
            <option key={m.id} value={m.id}>
              {m.planNameSnapshot} (Ends {m.endDate})
            </option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[#646A75]">Days:</span>
          {ALLOWED_EXTENSION_DAYS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setMemDays(d)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                memDays === d
                  ? "border-[#365CFF] bg-[#365CFF] text-white"
                  : "border-[#E5E5E2] bg-[#F7F7F5] text-[#646A75] hover:border-[#365CFF]"
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
        <input
          required
          minLength={5}
          value={memReason}
          onChange={(e) => setMemReason(e.target.value)}
          placeholder="Reason (e.g., exam / medical leave)..."
          className="w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-xs text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none"
        />
        <button
          type="submit"
          disabled={busyType !== null}
          className="w-full rounded-full bg-[#365CFF] py-2.5 text-xs font-bold text-white hover:bg-[#2a4de0] disabled:opacity-50 transition"
        >
          {busyType === "MEMBERSHIP_EXTEND" ? "Sending..." : "Request Membership Extension"}
        </button>
      </form>

      <form
        onSubmit={(e) => submitExtension(e, "RENEWAL_GRACE_EXTEND")}
        className="rounded-3xl border border-[#E5E5E2] bg-[#FFFFFF] p-5 space-y-3 shadow-[0_12px_32px_-22px_rgba(23,26,35,0.1)]"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#171A23]">
            2. Request Renewal Date Extension
          </h2>
          <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-0.5 text-[10px] font-bold text-[#7551E8]">
            Limit: 2–4 Days
          </span>
        </div>
        <select
          value={renId || defaultId}
          onChange={(e) => setRenId(e.target.value)}
          className="w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-2 text-xs text-[#171A23]"
        >
          {memberships.map((m) => (
            <option key={m.id} value={m.id}>
              {m.planNameSnapshot} (Due {m.endDate})
            </option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[#646A75]">Days:</span>
          {ALLOWED_EXTENSION_DAYS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setRenDays(d)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                renDays === d
                  ? "border-[#171A23] bg-[#171A23] text-white"
                  : "border-[#E5E5E2] bg-[#F7F7F5] text-[#646A75] hover:border-[#171A23]"
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
        <input
          required
          minLength={5}
          value={renReason}
          onChange={(e) => setRenReason(e.target.value)}
          placeholder="Reason (e.g., salary / scholarship date)..."
          className="w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 text-xs text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none"
        />
        <button
          type="submit"
          disabled={busyType !== null}
          className="w-full rounded-full bg-[#171A23] py-2.5 text-xs font-bold text-white hover:bg-[#365CFF] disabled:opacity-50 transition"
        >
          {busyType === "RENEWAL_GRACE_EXTEND" ? "Sending..." : "Request Renewal Extension"}
        </button>
      </form>
    </section>
  );
}
