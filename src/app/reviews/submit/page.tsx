"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Building2, GraduationCap, ShieldCheck } from "lucide-react";
import { SculpturalHeader } from "@/components/sculptural/SculpturalHeader";
import { SculpturalWhiteBackdrop } from "@/components/sculptural/SculpturalWhiteBackdrop";
import { VerifiedReviewCard } from "@/components/reviews/VerifiedReviewCard";

function ReviewSubmitInner() {
  const searchParams = useSearchParams();
  const rawRole = searchParams.get("role")?.toUpperCase();
  const [role, setRole] = useState<"STUDENT" | "OWNER">(
    rawRole === "STUDENT" ? "STUDENT" : "OWNER"
  );
  const [checking, setChecking] = useState(true);
  const [eligible, setEligible] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  useEffect(() => {
    if (rawRole === "STUDENT" || rawRole === "OWNER") {
      setRole(rawRole);
    }
  }, [rawRole]);

  useEffect(() => {
    setChecking(true);
    fetch(`/api/reviews?role=${role}`)
      .then((r) => r.json())
      .then((j) => {
        if (j?.success && j.data?.eligible && j.data?.reviewerType === role) {
          setEligible(true);
          setAlreadySubmitted(Boolean(j.data?.existingReview));
        } else {
          setEligible(false);
          setAlreadySubmitted(false);
        }
      })
      .catch(() => {
        setEligible(false);
        setAlreadySubmitted(false);
      })
      .finally(() => setChecking(false));
  }, [role]);

  const returnUrl = `/reviews/submit?role=${role}`;
  const loginHref =
    role === "STUDENT"
      ? `/student/login?next=${encodeURIComponent(returnUrl)}`
      : `/login?next=${encodeURIComponent(returnUrl)}`;

  return (
    <main className="mx-auto max-w-2xl px-4 sm:px-6 py-10 sm:py-14 space-y-6">
      <div className="space-y-2 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-white px-3.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#365CFF]">
          <ShieldCheck className="h-3.5 w-3.5" /> Verified ChapterAtoZ Review
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#202B50]">
          {role === "STUDENT" ? "Write a Student Review" : "Share Library Owner Feedback"}
        </h1>
        <p className="text-xs sm:text-sm text-[#646A75]">
          Only verified accounts belonging to active members or library owners can publish reviews.
        </p>
      </div>

      {/* Role Switcher */}
      <div className="flex justify-center">
        <div className="inline-flex rounded-full border border-[#E5E5E2] bg-white p-1 text-xs font-bold shadow-2xs">
          <button
            type="button"
            onClick={() => setRole("STUDENT")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 transition ${
              role === "STUDENT"
                ? "bg-[#7551E8] text-white"
                : "text-[#646A75] hover:text-[#171A23]"
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" /> Student Review
          </button>
          <button
            type="button"
            onClick={() => setRole("OWNER")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 transition ${
              role === "OWNER"
                ? "bg-[#365CFF] text-white"
                : "text-[#646A75] hover:text-[#171A23]"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" /> Owner Feedback
          </button>
        </div>
      </div>

      {checking ? (
        <div className="rounded-[2rem] border border-white/90 bg-white/80 backdrop-blur-xl p-8 text-center text-xs font-semibold text-[#646A75]">
          Verifying your session eligibility...
        </div>
      ) : alreadySubmitted ? (
        <div className="rounded-[2rem] border border-[#E5E5E2] bg-white p-7 sm:p-8 text-center space-y-4 shadow-[0_18px_40px_-24px_rgba(32,43,80,0.12)]">
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-[#171A23]">
              Thank You — Your Verified Review Is Published
            </h2>
            <p className="text-xs sm:text-sm text-[#646A75] max-w-md mx-auto">
              You have already submitted your review for this account.
            </p>
          </div>
          <div>
            <Link
              href={role === "STUDENT" ? "/student" : "/app"}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#365CFF] px-6 text-xs font-bold text-white hover:bg-[#2a4de0] transition"
            >
              Return to Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : eligible ? (
        <VerifiedReviewCard
          role={role}
          contextLabel={role === "STUDENT" ? "Your Joined Study Library" : "Your Library Workspace"}
          theme="sculptural"
          onSubmitted={() => setAlreadySubmitted(true)}
        />
      ) : (
        <div className="rounded-[2rem] border border-[#E5E5E2] bg-white p-7 sm:p-8 text-center space-y-5 shadow-[0_18px_40px_-24px_rgba(32,43,80,0.12)]">
          <div className="space-y-2">
            <h2 className="text-lg font-extrabold text-[#171A23]">
              {role === "STUDENT"
                ? "Sign in with your Student account"
                : "Sign in with your Library Owner account"}
            </h2>
            <p className="text-xs sm:text-sm text-[#646A75] max-w-md mx-auto leading-relaxed">
              After signing in, you will return directly to this verified review form so your
              review is linked to your genuine {role === "STUDENT" ? "student membership" : "library"}.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href={loginHref}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#365CFF] px-6 text-xs font-bold text-white hover:bg-[#2a4de0] transition shadow-[0_10px_22px_-8px_rgba(54,92,255,0.45)]"
            >
              Continue to {role === "STUDENT" ? "Student Sign-In" : "Owner Sign-In"}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/#reviews"
              className="inline-flex min-h-[44px] items-center rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-5 text-xs font-bold text-[#171A23] hover:border-[#365CFF] transition"
            >
              Back to Reviews
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}

export default function ReviewSubmitPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F7F7F5] text-[#171A23]">
      <SculpturalWhiteBackdrop mode="subtle" />
      <div className="relative z-10">
        <SculpturalHeader
          backHref="/#reviews"
          backLabel="Back to Reviews"
          rightPrimaryHref="/libraries"
          rightPrimaryLabel="Find Libraries"
          rightSecondaryHref="/help"
          rightSecondaryLabel="Help Center"
        />
        <Suspense
          fallback={
            <div className="mx-auto max-w-2xl px-4 py-12 text-center text-xs text-[#646A75]">
              Loading verified review form...
            </div>
          }
        >
          <ReviewSubmitInner />
        </Suspense>
      </div>
    </div>
  );
}
