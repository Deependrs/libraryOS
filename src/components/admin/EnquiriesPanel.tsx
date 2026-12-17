"use client";

import { useCallback, useEffect, useState } from "react";
import {
  PhoneCall,
  Search,
  UserPlus,
  Archive,
  XCircle,
  ExternalLink,
  CreditCard,
  AlertTriangle,
} from "lucide-react";

export interface EnquiryItem {
  id: string;
  branchId: string;
  branchName: string;
  fullName: string;
  mobileE164: string;
  preferredTiming: string;
  preferredShift: string;
  seatPreference: string;
  visitDate: string;
  visitTime: string;
  planName: string | null;
  status: "PENDING" | "JOINED" | "NOT_JOINED" | "ARCHIVED";
  notJoinedReason: string | null;
  joinedStudentId: string | null;
  createdAt: string;
}

interface DuplicateResolution {
  enquiry: EnquiryItem;
  existingStudent: {
    id: string;
    fullName: string;
    studentCode: string;
  };
}

interface Props {
  branches: Array<{ id: string; name: string; code: string }>;
  librarySlug?: string;
  onProceedToAdmission: (enquiry: EnquiryItem) => void;
  onOpenExistingStudentMembership?: (studentId: string, enquiry: EnquiryItem) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function EnquiriesPanel({
  branches,
  librarySlug,
  onProceedToAdmission,
  onOpenExistingStudentMembership,
  onNotice,
  onError,
}: Props) {
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [q, setQ] = useState("");
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [reasonTarget, setReasonTarget] = useState<EnquiryItem | null>(null);
  const [notJoinedReason, setNotJoinedReason] = useState("");
  const [duplicateResolution, setDuplicateResolution] = useState<DuplicateResolution | null>(null);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (branchFilter !== "ALL") params.set("branchId", branchFilter);
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (q.trim()) params.set("q", q.trim());

    const res = await fetch(`/api/enquiries?${params.toString()}`);
    const j = await res.json();
    if (j.success) setEnquiries(j.data.enquiries);
    setLoading(false);
  }, [branchFilter, q, statusFilter]);

  useEffect(() => {
    loadEnquiries();
  }, [loadEnquiries]);

  function buildJoinPageUrl(enq: EnquiryItem, includeMobile = true) {
    if (!librarySlug) return "#";
    const sp = new URLSearchParams({
      name: enq.fullName,
      branchId: enq.branchId,
      shift: enq.preferredShift || "FULL_TIME",
      seatType: enq.seatPreference === "RESERVED" ? "RESERVED" : "NON_RESERVED",
      enquiryId: enq.id,
    });
    if (includeMobile) {
      sp.set("mobile", enq.mobileE164.replace(/^\+91/, ""));
    }
    return `/libraries/${librarySlug}/join?${sp.toString()}`;
  }

  async function handleCheckJoined(enq: EnquiryItem) {
    onNotice("");
    onError("");
    setDuplicateResolution(null);
    const res = await fetch(`/api/enquiries/${enq.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CHECK_JOIN" }),
    });
    const j = await res.json();
    if (!j.success) {
      onError(j.error?.message || "Failed to verify enquiry");
      return;
    }
    if (j.data.alreadyRegistered) {
      onError(
        `Student Already Registered (${j.data.existingStudent?.fullName} • ${j.data.existingStudent?.studentCode}). Duplicate admission prevented.`
      );
      setDuplicateResolution({
        enquiry: enq,
        existingStudent: j.data.existingStudent,
      });
      return;
    }
    onProceedToAdmission(enq);
  }

  async function handleConfirmNotJoined(e: React.FormEvent) {
    e.preventDefault();
    if (!reasonTarget) return;
    onNotice("");
    onError("");
    const res = await fetch(`/api/enquiries/${reasonTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "MARK_NOT_JOINED", reason: notJoinedReason }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to update enquiry");
    setReasonTarget(null);
    setNotJoinedReason("");
    onNotice("Enquiry marked NOT JOINED and preserved in history records.");
    loadEnquiries();
  }

  async function handleArchive(enq: EnquiryItem) {
    onNotice("");
    onError("");
    const res = await fetch(`/api/enquiries/${enq.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "MARK_ARCHIVED" }),
    });
    const j = await res.json();
    if (!j.success) return onError(j.error?.message || "Failed to archive enquiry");
    onNotice("Enquiry moved to Archived history.");
    loadEnquiries();
  }

  return (
    <div className="mt-6 space-y-5">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-4 airbnb-card-shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-extrabold text-[#142B49]">
              Student Enquiry Management
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click JOINED after convincing a visitor to open Admin Registration or share the pre-filled
              Self-Register link; NOT JOINED enquiries stay preserved in history.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 focus-within:border-[#16A6A1] focus-within:bg-white">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or mobile..."
              className="text-sm outline-none bg-transparent"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter Enquiries by Branch"
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142B49]"
          >
            <option value="ALL">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          {[
            { id: "ALL", label: "All Enquiries" },
            { id: "PENDING", label: "Pending" },
            { id: "JOINED", label: "Joined" },
            { id: "NOT_JOINED", label: "Not Joined" },
            { id: "ARCHIVED", label: "Archived" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                statusFilter === f.id
                  ? "bg-[#142B49] text-white shadow-2xs"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {duplicateResolution && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Mobile {duplicateResolution.enquiry.mobileE164}</strong> is already registered under{" "}
              <strong>
                {duplicateResolution.existingStudent.fullName} ({duplicateResolution.existingStudent.studentCode})
              </strong>
              . Choose how to proceed for <strong>{duplicateResolution.enquiry.fullName}</strong>:
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenExistingStudentMembership && (
              <button
                type="button"
                onClick={() =>
                  onOpenExistingStudentMembership(
                    duplicateResolution.existingStudent.id,
                    duplicateResolution.enquiry
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#142B49] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1b3a61]"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Assign Membership to {duplicateResolution.existingStudent.studentCode}
              </button>
            )}
            {librarySlug && (
              <a
                href={buildJoinPageUrl(duplicateResolution.enquiry, false)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#16A6A1] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#13918d]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Student Register Page (New Mobile)
              </a>
            )}
          </div>
        </div>
      )}

      {reasonTarget && (
        <form
          onSubmit={handleConfirmNotJoined}
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center gap-3"
        >
          <span className="text-xs font-bold text-amber-950">
            Mark {reasonTarget.fullName} as NOT JOINED:
          </span>
          <input
            value={notJoinedReason}
            onChange={(e) => setNotJoinedReason(e.target.value)}
            placeholder="Optional reason (e.g., fee budget, timing mismatch)..."
            className="w-full sm:flex-1 sm:min-w-56 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="rounded-full bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-800"
          >
            Confirm Not Joined
          </button>
          <button
            type="button"
            onClick={() => setReasonTarget(null)}
            className="text-xs font-semibold text-slate-600"
          >
            Cancel
          </button>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200/90 bg-white overflow-x-auto airbnb-card-shadow">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50/90 text-xs uppercase text-slate-500 font-bold">
            <tr>
              <th className="px-4 py-3.5">Student Name</th>
              <th className="px-4 py-3.5">Mobile Number</th>
              <th className="px-4 py-3.5">Preferred Timing</th>
              <th className="px-4 py-3.5">Branch</th>
              <th className="px-4 py-3.5">Enquiry Date</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-xs text-slate-500">
                  Loading enquiries...
                </td>
              </tr>
            ) : enquiries.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-xs text-slate-500">
                  No enquiries match the selected filter.
                </td>
              </tr>
            ) : (
              enquiries.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/60 transition">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-[#142B49]">{e.fullName}</div>
                    {e.planName && <div className="text-[11px] text-slate-500">Plan: {e.planName}</div>}
                    {e.notJoinedReason && (
                      <div className="text-[11px] text-amber-800">Reason: {e.notJoinedReason}</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div className="flex items-center gap-2 font-mono-code">
                      <span>{e.mobileE164}</span>
                      <a
                        href={`tel:${e.mobileE164}`}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-sans font-bold text-emerald-700 hover:bg-emerald-100"
                      >
                        <PhoneCall className="h-3 w-3" /> Call
                      </a>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">{e.preferredTiming}</td>
                  <td className="px-4 py-3.5 text-xs">{e.branchName}</td>
                  <td className="px-4 py-3.5 text-xs tabular-nums">
                    <div>{e.visitDate}</div>
                    <div className="text-slate-500">{e.visitTime}</div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-bold ${
                        e.status === "JOINED"
                          ? "bg-emerald-100 text-emerald-800"
                          : e.status === "PENDING"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {e.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {e.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCheckJoined(e)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#142B49] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#1b3a61] shadow-2xs"
                          >
                            <UserPlus className="h-3 w-3" /> JOINED
                          </button>
                          {librarySlug && (
                            <a
                              href={buildJoinPageUrl(e, true)}
                              target="_blank"
                              rel="noreferrer"
                              title="Open Student Registration Page for this enquiry"
                              className="inline-flex items-center gap-1 rounded-full border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-[#142B49] hover:bg-teal-100"
                            >
                              <ExternalLink className="h-3 w-3 text-[#16A6A1]" /> Register Page
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setReasonTarget(e)}
                            className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                          >
                            <XCircle className="h-3 w-3" /> NOT JOINED
                          </button>
                        </>
                      )}
                      {e.status !== "ARCHIVED" && (
                        <button
                          type="button"
                          onClick={() => handleArchive(e)}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Archive className="h-3 w-3" /> Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
