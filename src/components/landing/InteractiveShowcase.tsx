"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  QrCode,
  Search,
  Sparkles,
  Users,
} from "lucide-react";

const SAMPLE_TRANSACTIONS = [
  { id: "TX-4091", member: "Aarav S.", action: "Seat R-14 · Full-Time Reserved", time: "Sample Entry", status: "Assigned" },
  { id: "TX-4090", member: "Meera K.", action: "UPI Monthly Fee · PDF Receipt", time: "Sample Entry", status: "Recorded" },
  { id: "TX-4089", member: "Rohan V.", action: "Morning Shift · Walk-In Enquiry", time: "Sample Entry", status: "Enquiry" },
];

const SAMPLE_SEAT_SLOTS = [
  { shift: "Morning / Full-Time", title: "Seat R-01 · Quiet Cabin", meta: "Reserved Floor · Dedicated Locker", status: "Available", category: "Reserved" },
  { shift: "Evening Shift", title: "Seat R-08 · Window Desk", meta: "Reserved Floor · Power Outlet", status: "Available", category: "Reserved" },
  { shift: "Morning / Night", title: "Desk NR-12 · Reading Hall", meta: "Shared Access · Shift Slot", status: "Open Slot", category: "Non-Reserved" },
  { shift: "Full-Time", title: "Seat R-21 · Silent Zone", meta: "Study Partition · Desk Lamp", status: "Occupied", category: "Reserved" },
  { shift: "Flexible Shift", title: "Desk NR-04 · Open Hall", meta: "Open Seating · Flexible Hours", status: "Open Slot", category: "Non-Reserved" },
];

const SHOWCASE_VIEWS = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "catalog", label: "Seats & Shifts", icon: BookOpen },
  { id: "circulation", label: "Payments & Dues", icon: ArrowLeftRight },
  { id: "members", label: "Students & Enquiries", icon: Users },
  { id: "analytics", label: "Shift Breakdown", icon: BarChart3 },
] as const;

export function HeroDashboardMockup() {
  return (
    <div className="relative py-3">
      <div
        className="pointer-events-none absolute -inset-5 rounded-3xl opacity-55 blur-3xl"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(54, 92, 255, 0.14), rgba(117, 81, 232, 0.08), transparent 72%)",
        }}
        aria-hidden="true"
      />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5]/95 p-4 sm:p-5 shadow-[0_18px_40px_-20px_rgba(23,26,35,0.12)] space-y-4"
      >
        <div className="flex items-center justify-between border-b border-[#E5E5E2] pb-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F18B82]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#C9EA45]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#E9A8C9]" />
            <span className="ml-2 font-mono text-[11px] text-[#646A75]">
              chapteratoz.in / libraries
            </span>
          </div>
          <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#365CFF]">
            Sample Workspace Preview
          </span>
        </div>

        {/* Highlight Modules */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: "Seating", val: "Reserved & Open", color: "text-[#171A23]" },
            { label: "Shifts", val: "4 Daily Slots", color: "text-[#365CFF]" },
            { label: "Payments", val: "Cash, UPI & Online", color: "text-[#7551E8]" },
            { label: "Receipts", val: "EN / HI PDF", color: "text-[#171A23]" },
          ].map((tile) => (
            <div
              key={tile.label}
              className="rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] p-3 space-y-1"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#646A75]">
                {tile.label}
              </div>
              <div className={`text-xs font-extrabold tracking-tight ${tile.color}`}>{tile.val}</div>
            </div>
          ))}
        </div>

        {/* Visual Breakdown + Desk Preview */}
        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5 rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#171A23]">Discovery &amp; Desk Flow</span>
              <span className="font-mono text-[#365CFF] font-medium">Sample UI</span>
            </div>
            <svg viewBox="0 0 180 68" className="w-full h-16 overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="heroCurveLight" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#365CFF" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#365CFF" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M 4 54 C 30 46, 48 22, 74 30 C 102 38, 124 14, 150 20 C 162 22, 172 10, 176 8 L 176 66 L 4 66 Z"
                fill="url(#heroCurveLight)"
              />
              <path
                d="M 4 54 C 30 46, 48 22, 74 30 C 102 38, 124 14, 150 20 C 162 22, 172 10, 176 8"
                fill="none"
                stroke="#365CFF"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <div className="flex items-center justify-between text-[10px] font-mono text-[#8A9099]">
              <span>Morning</span>
              <span>Evening</span>
              <span>Night</span>
              <span>Full</span>
            </div>
          </div>

          <div className="sm:col-span-7 rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#171A23]">Sample Desk Activity</span>
              <span className="font-mono text-[10px] text-[#8A9099]">Illustrative Only</span>
            </div>
            <div className="space-y-1.5">
              {SAMPLE_TRANSACTIONS.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-lg border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#171A23] truncate">{tx.action}</div>
                    <div className="text-[10px] text-[#646A75]">{tx.member}</div>
                  </div>
                  <span className="shrink-0 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[9px] font-semibold text-[#365CFF]">
                    {tx.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      <div className="mt-3 flex flex-wrap gap-2.5 xl:hidden">
        <div className="flex items-center gap-2 rounded-xl border border-[#E5E5E2] bg-white px-3 py-2 shadow-2xs">
          <QrCode className="h-4 w-4 text-[#365CFF] shrink-0" />
          <span className="text-[11px] font-bold text-[#171A23]">Visual Seat Management</span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[#E5E5E2] bg-white px-3 py-2 shadow-2xs">
          <Sparkles className="h-3.5 w-3.5 text-[#7551E8] shrink-0" />
          <span className="text-[11px] font-semibold text-[#171A23]">Multi-Branch &amp; Roles</span>
        </div>
      </div>

      <motion.div
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
        className="hidden xl:flex items-center gap-2.5 rounded-2xl border border-[#E5E5E2] bg-white px-3.5 py-2.5 shadow-[0_14px_30px_-10px_rgba(23,26,35,0.12)] absolute -left-5 -bottom-4"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#365CFF]/10 text-[#365CFF] border border-[#365CFF]/20">
          <QrCode className="h-4 w-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-[#171A23]">Visual Seat Management</div>
          <div className="font-mono text-[10px] text-[#365CFF]">Reserved &amp; Shift Slots</div>
        </div>
      </motion.div>

      <motion.div
        animate={{ y: [0, 6, 0] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
        className="hidden xl:flex items-center gap-2 rounded-2xl border border-[#E5E5E2] bg-white px-3.5 py-2 shadow-[0_14px_30px_-10px_rgba(23,26,35,0.12)] absolute -right-4 top-6"
      >
        <Sparkles className="h-3.5 w-3.5 text-[#7551E8]" />
        <span className="text-[11px] font-semibold text-[#171A23]">Multi-Branch &amp; Roles</span>
      </motion.div>
    </div>
  );
}

export function ProductWindowShowcase() {
  const [activeView, setActiveView] = useState<(typeof SHOWCASE_VIEWS)[number]["id"]>("overview");
  const [seatSearch, setSeatSearch] = useState("");

  const filteredSlots = SAMPLE_SEAT_SLOTS.filter(
    (b) =>
      b.title.toLowerCase().includes(seatSearch.toLowerCase()) ||
      b.meta.toLowerCase().includes(seatSearch.toLowerCase()) ||
      b.shift.toLowerCase().includes(seatSearch.toLowerCase())
  );

  return (
    <div className="rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF]/92 backdrop-blur-xl shadow-[0_28px_65px_-22px_rgba(23,26,35,0.14)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E2] bg-[#F7F7F5] px-4 sm:px-6 py-3.5">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-[#F18B82]" />
          <span className="h-3 w-3 rounded-full bg-[#C9EA45]" />
          <span className="h-3 w-3 rounded-full bg-[#E9A8C9]" />
          <span className="ml-3 rounded-lg border border-[#E5E5E2] bg-white px-3 py-1 font-mono text-[11px] text-[#646A75]">
            chapteratoz.in / libraries-app
          </span>
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#365CFF]">
          Interactive Workspace Preview · Sample Data
        </span>
      </div>

      <div className="grid md:grid-cols-12 min-h-[390px]">
        <aside className="md:col-span-3 border-b md:border-b-0 md:border-r border-[#E5E5E2] bg-[#F7F7F5]/80 p-3 sm:p-4 flex md:flex-col gap-1.5 overflow-x-auto">
          {SHOWCASE_VIEWS.map((view) => {
            const Icon = view.icon;
            const active = activeView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                onClick={() => setActiveView(view.id)}
                className={`min-h-[42px] shrink-0 md:w-full flex items-center gap-2.5 rounded-xl px-3.5 text-xs font-semibold transition text-left ${
                  active
                    ? "bg-[#365CFF] text-white shadow-xs"
                    : "text-[#646A75] hover:text-[#171A23] hover:bg-[#E8E8E6]/70"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-[#646A75]"}`} />
                <span>{view.label}</span>
              </button>
            );
          })}
        </aside>

        <div className="md:col-span-9 min-w-0 p-4 sm:p-7 bg-[#FFFFFF]">
          <AnimatePresence mode="wait">
            {activeView === "overview" && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-base sm:text-lg font-bold text-[#171A23]">
                      Branch Operations Overview
                    </h4>
                    <p className="text-xs text-[#646A75]">
                      Seats, shift occupancy, student enquiries and fee records in one workspace.
                    </p>
                  </div>
                  <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 font-mono text-[10px] font-semibold text-[#365CFF]">
                    Branch-Isolated Access
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { k: "Seat Layout", v: "Reserved & Open" },
                    { k: "Daily Shifts", v: "Morning to Night" },
                    { k: "Payment Modes", v: "Cash, UPI, Online" },
                    { k: "Receipt Language", v: "English & Hindi" },
                  ].map((st) => (
                    <div
                      key={st.k}
                      className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-3.5"
                    >
                      <div className="text-[11px] text-[#646A75]">{st.k}</div>
                      <div className="text-xs font-extrabold text-[#171A23] mt-1">{st.v}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-2.5">
                  <div className="text-xs font-bold text-[#171A23]">
                    Sample Desk Activity Format
                  </div>
                  {SAMPLE_TRANSACTIONS.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 border-t border-[#E5E5E2] pt-2.5 text-xs"
                    >
                      <span className="text-[#646A75]">
                        <strong className="text-[#171A23]">{tx.member}</strong> — {tx.action}
                      </span>
                      <span className="font-mono text-[10px] font-medium text-[#365CFF]">
                        {tx.status}
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {activeView === "catalog" && (
              <motion.div
                key="catalog"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-base sm:text-lg font-bold text-[#171A23]">
                    Seat &amp; Shift Configuration
                  </h4>
                  <div className="relative w-full sm:w-64">
                    <Search className="h-3.5 w-3.5 text-[#8A9099] absolute left-3 top-3" />
                    <input
                      value={seatSearch}
                      onChange={(e) => setSeatSearch(e.target.value)}
                      placeholder="Filter seat, shift or type..."
                      aria-label="Filter sample seats and shifts"
                      className="w-full rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] pl-8 pr-3 py-2 text-xs text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF] outline-none"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#E5E5E2]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F7F7F5] text-[10px] font-semibold uppercase tracking-wider text-[#646A75]">
                      <tr>
                        <th className="px-3.5 py-2.5">Seat &amp; Zone</th>
                        <th className="px-3.5 py-2.5">Shifts</th>
                        <th className="px-3.5 py-2.5">Category</th>
                        <th className="px-3.5 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E2] bg-[#FFFFFF]">
                      {filteredSlots.map((b) => (
                        <tr key={b.title} className="hover:bg-[#F7F7F5] transition">
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-[#171A23]">{b.title}</div>
                            <div className="text-[11px] text-[#646A75]">{b.meta}</div>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[#646A75]">{b.shift}</td>
                          <td className="px-3.5 py-2.5 font-mono text-[#171A23]">{b.category}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[#365CFF]">
                            {b.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {activeView === "circulation" && (
              <motion.div
                key="circulation"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <h4 className="text-base sm:text-lg font-bold text-[#171A23]">
                  UPI, Cash Payments &amp; Bilingual Receipts
                </h4>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#365CFF]">
                      <CheckCircle2 className="h-4 w-4" /> Clear Payment Ledger
                    </div>
                    <p className="text-xs text-[#646A75] leading-relaxed">
                      Record cash and UPI fees, manage supported online payments, and download
                      English or Hindi PDF receipts.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#7551E8]">
                      <AlertCircle className="h-4 w-4" /> Manual Renewal Control
                    </div>
                    <p className="text-xs text-[#646A75] leading-relaxed">
                      Send configurable WhatsApp reminders before and after due dates while keeping
                      all renewal decisions manual.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {activeView === "members" && (
              <motion.div
                key="members"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <h4 className="text-base sm:text-lg font-bold text-[#171A23]">
                  Student Enquiries &amp; Email OTP Onboarding
                </h4>
                <div className="space-y-2.5">
                  {[
                    { name: "Sample Student A", plan: "Full-Time Reserved · Seat R-14", state: "Email OTP Verified" },
                    { name: "Sample Student B", plan: "Evening Shift · Non-Reserved", state: "Active Member" },
                    { name: "Sample Visitor C", plan: "Walk-In Visitor · Morning Shift", state: "Follow-Up Enquiry" },
                  ].map((m) => (
                    <div
                      key={m.name}
                      className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#171A23]">{m.name}</div>
                        <div className="text-[#646A75]">{m.plan}</div>
                      </div>
                      <span className="rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#365CFF]">
                        {m.state}
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {activeView === "analytics" && (
              <motion.div
                key="analytics"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <h4 className="text-base sm:text-lg font-bold text-[#171A23]">
                  Sample Weekly Shift Utilization Chart
                </h4>
                <div className="grid grid-cols-7 gap-2 items-end h-36 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4">
                  {[42, 68, 54, 86, 74, 92, 65].map((pct, i) => (
                    <div key={i} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: 0.4, delay: i * 0.04 }}
                        style={{ height: `${pct}%`, transformOrigin: "bottom" }}
                        className="w-full rounded-t-md bg-[#365CFF]"
                      />
                      <span className="font-mono text-[10px] font-medium text-[#646A75]">
                        {["M", "T", "W", "T", "F", "S", "S"][i]}
                      </span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
