"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StudentPortalNav } from "@/components/student/StudentPortalNav";
import { StudyTimerWorkspace } from "@/components/student/StudyTimerWorkspace";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import { useIsNativeApp } from "@/lib/mobile-app-mode";

export default function StudentTimerPage() {
  const isNativeApp = useIsNativeApp();
  const [actor, setActor] = useState<{
    libraryName?: string;
    branchName?: string;
    studentName?: string;
    studentCode?: string;
    signedIn: boolean;
  }>({ signedIn: false });

  useEffect(() => {
    fetch("/api/student/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success && j.data) {
          setActor({
            libraryName: j.data.library?.name,
            branchName: j.data.branch?.name,
            studentName: j.data.student?.fullName,
            studentCode: j.data.student?.studentCode,
            signedIn: true,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  return (
    <div
      className={`relative min-h-screen overflow-x-clip ${
        isNativeApp
          ? "bg-[#F5F7FB] text-[#111827] pb-[calc(96px+env(safe-area-inset-bottom))]"
          : "bg-[#F7F7F5] text-[#171A23] pb-14"
      }`}
    >
      {!isNativeApp && <SculpturalWhiteBackdrop mode="rich" />}

      <div className="relative z-10">
        <StudentPortalNav
          activePath="/student/timer"
          libraryName={actor.libraryName}
          branchName={actor.branchName}
          studentName={actor.studentName}
          studentCode={actor.studentCode}
        />

        <main className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#365CFF]">
                Deep Focus Workspace
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#202B50]">
                Interactive 3D Study Timer
              </h1>
              <p className="text-xs sm:text-sm text-[#646A75]">
                Timestamp-accurate study &amp; break sessions designed to stay exact across tab
                switches.
              </p>
            </div>
            {!actor.signedIn && (
              <Link
                href="/student/login"
                className="rounded-full border border-[#E8E8E6] bg-white px-4 py-2 text-xs font-bold text-[#365CFF] hover:border-[#365CFF]"
              >
                Student Portal Sign-In
              </Link>
            )}
          </div>

          <StudyTimerWorkspace />
        </main>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
