"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Armchair, CalendarClock, QrCode, ShieldCheck, User } from "lucide-react";
import { formatShiftLabel } from "@/lib/shifts";
import { StudentProfile3DCanvas } from "@/components/student/StudentProfile3DCanvas";

interface StudentProfile3DHeroProps {
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    mobileE164: string;
    email: string | null;
    status: string;
    joiningDate?: string;
    aadhaarLast4: string | null;
    hasPhoto: boolean;
    hasAadhaarDoc: boolean;
    termsAcceptedAt: string | null;
  };
  library: { name: string };
  branch: { name: string; addressLine: string; city: string };
  activeSeat: { seatNumber: string; floorZone: string | null; assignmentType: string } | null;
  primaryMembership?: {
    planNameSnapshot: string;
    selectedShift?: string;
    startDate: string;
    endDate: string;
    graceUntil: string | null;
    paymentStatus: string;
    status: string;
  };
}

export function StudentProfile3DHero({
  student,
  library,
  branch,
  activeSeat,
  primaryMembership,
}: StudentProfile3DHeroProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const webglPointerRef = useRef({ x: 0, y: 0 });
  const [isFinePointer, setIsFinePointer] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsFinePointer(window.matchMedia("(pointer: fine)").matches);
  }, []);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const smoothX = useSpring(rawX, { stiffness: 180, damping: 22 });
  const smoothY = useSpring(rawY, { stiffness: 180, damping: 22 });

  const rotateX = useTransform(smoothY, [-1, 1], [3.5, -3.5]);
  const rotateY = useTransform(smoothX, [-1, 1], [-4.5, 4.5]);
  const glareX = useTransform(smoothX, [-1, 1], [15, 85]);
  const glareY = useTransform(smoothY, [-1, 1], [15, 85]);
  const studioSheen = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(54, 92, 255, 0.08), rgba(117, 81, 232, 0.04) 42%, transparent 72%)`;

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "touch") return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    rawX.set(Math.max(-1, Math.min(1, nx)));
    rawY.set(Math.max(-1, Math.min(1, ny)));
    webglPointerRef.current = { x: nx, y: ny };
  }

  function handlePointerLeave() {
    rawX.set(0);
    rawY.set(0);
    webglPointerRef.current = { x: 0, y: 0 };
  }

  const initials = student.fullName
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const statusText = primaryMembership?.status || student.status;
  const isActive = statusText === "ACTIVE";

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="perspective-stage"
    >
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        style={
          isFinePointer
            ? { rotateX, rotateY, transformStyle: "preserve-3d" }
            : undefined
        }
        className="relative rounded-[2.25rem] border border-white/85 bg-[#FFFFFF]/74 backdrop-blur-xl p-5 sm:p-8 text-[#171A23] shadow-[0_28px_70px_-28px_rgba(32,43,80,0.16)] space-y-6"
      >
        {/* Lightweight Subtle 3D Geometric Backdrop (never obscures pass details) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2.25rem] z-0 opacity-75">
          <StudentProfile3DCanvas pointerRef={webglPointerRef} isActiveMember={isActive} />
          <motion.div
            aria-hidden="true"
            style={{ background: studioSheen }}
            className="absolute inset-0"
          />
        </div>

        {/* Sculptural Digital Library Pass Header */}
        <div
          style={isFinePointer ? { transform: "translateZ(18px)" } : undefined}
          className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-[#E5E5E2]"
        >
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
              className="relative shrink-0"
            >
              <div
                aria-hidden="true"
                className="absolute -inset-1.5 rounded-full bg-gradient-to-tr from-[#365CFF] via-[#7551E8] to-[#C9EA45] opacity-35 blur-xs"
              />
              <div className="relative h-22 w-22 sm:h-24 sm:w-24 rounded-full border-2 border-[#FFFFFF] bg-[#F0F0EE] overflow-hidden shadow-md flex items-center justify-center">
                {student.hasPhoto ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={`/api/students/${student.id}/documents?type=photo`}
                    alt={student.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-[#365CFF]">
                    <User className="h-7 w-7" />
                    <span className="text-base font-extrabold mt-0.5">{initials}</span>
                  </div>
                )}
              </div>
            </motion.div>

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[11px] font-bold text-[#365CFF]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Digital Library Pass
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase ${
                    isActive
                      ? "border-[#C9EA45]/70 bg-[#C9EA45]/30 text-[#171A23]"
                      : "border-[#F18B82]/50 bg-[#F18B82]/15 text-[#171A23]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-[#365CFF]" : "bg-[#F18B82]"}`}
                  />
                  {statusText}
                </span>
                {activeSeat && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[11px] font-bold text-[#171A23]">
                    <Armchair className="h-3.5 w-3.5 text-[#365CFF]" /> Seat #{activeSeat.seatNumber}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171A23]">
                {student.fullName}
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[#646A75]">
                {library.name} • {branch.name} ({branch.city})
              </p>
            </div>
          </div>

          {/* Member Pass Identifier Pill */}
          <div className="self-center sm:self-auto shrink-0 rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-3 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E5E2] bg-[#FFFFFF] text-[#365CFF]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#646A75]">
                Member Pass ID
              </div>
              <div className="font-mono text-sm font-extrabold text-[#171A23]">
                {student.studentCode}
              </div>
            </div>
          </div>
        </div>

        {/* Opaque Readable Student Info Panels */}
        <div
          style={isFinePointer ? { transform: "translateZ(10px)" } : undefined}
          className="relative z-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs"
        >
          <div className="rounded-2xl border border-[#E5E5E2] bg-[#FFFFFF] p-4 sm:p-5 space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between pb-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                Private Profile &amp; KYC
              </span>
              <span className="h-2 w-2 rounded-full bg-[#365CFF]" aria-hidden="true" />
            </div>
            <div className="font-mono font-bold text-sm text-[#171A23]">
              ID: {student.studentCode}
            </div>
            <div className="text-[#171A23] font-medium">Mobile: {student.mobileE164}</div>
            {student.email && <div className="text-[#646A75] break-all">Email: {student.email}</div>}
            {student.joiningDate && (
              <div className="text-[#646A75]">Joined On: {student.joiningDate}</div>
            )}
            {student.aadhaarLast4 && (
              <div className="text-[#646A75] font-mono">
                Aadhaar: XXXX-XXXX-{student.aadhaarLast4}
              </div>
            )}
            <div className="pt-1.5 flex flex-wrap gap-3 text-[11px]">
              {student.hasPhoto && (
                <a
                  href={`/api/students/${student.id}/documents?type=photo`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#365CFF] hover:underline"
                >
                  View Photo ↗
                </a>
              )}
              {student.hasAadhaarDoc && (
                <a
                  href={`/api/students/${student.id}/documents?type=aadhaar`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#365CFF] hover:underline"
                >
                  View Aadhaar Doc ↗
                </a>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E5E2] bg-[#FFFFFF] p-4 sm:p-5 space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between pb-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#7551E8]">
                Branch, Seat &amp; Shift
              </span>
              <span className="h-2 w-2 rounded-full bg-[#7551E8]" aria-hidden="true" />
            </div>
            <div className="font-extrabold text-sm text-[#171A23]">{branch.name}</div>
            <div className="text-[#171A23] font-medium">
              Shift: {formatShiftLabel(primaryMembership?.selectedShift)}
            </div>
            <div className="text-[#646A75]">
              Seat:{" "}
              <strong className="text-[#171A23]">
                {activeSeat
                  ? `#${activeSeat.seatNumber} (${activeSeat.assignmentType.replace(/_/g, " ")})`
                  : "Shift / Non-Reserved Pool"}
              </strong>
            </div>
            <div className="text-[#646A75]">
              Address: {branch.addressLine}, {branch.city}
            </div>
            {student.termsAcceptedAt && (
              <div className="text-[#365CFF] font-semibold text-[11px] pt-0.5">
                Terms Accepted: {new Date(student.termsAcceptedAt).toLocaleDateString("en-IN")}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E5E5E2] bg-[#FFFFFF] p-4 sm:p-5 space-y-1.5 sm:col-span-2 lg:col-span-1 shadow-2xs">
            <div className="flex items-center justify-between pb-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#171A23] flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-[#365CFF]" /> Current Membership
              </span>
              <span className="h-2 w-2 rounded-full bg-[#C9EA45]" aria-hidden="true" />
            </div>
            <div className="font-extrabold text-sm text-[#171A23]">
              {primaryMembership ? primaryMembership.planNameSnapshot : "No Active Plan"}
            </div>
            {primaryMembership && (
              <>
                <div className="text-[#171A23] font-medium tabular-nums">
                  {primaryMembership.startDate} → <strong>{primaryMembership.endDate}</strong>
                </div>
                {primaryMembership.graceUntil && (
                  <div className="text-[#646A75] text-[11px]">
                    Grace Until: {primaryMembership.graceUntil}
                  </div>
                )}
                <div className="pt-1">
                  <span className="inline-flex rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#365CFF]">
                    Payment Status: {primaryMembership.paymentStatus}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </motion.section>
    </div>
  );
}
