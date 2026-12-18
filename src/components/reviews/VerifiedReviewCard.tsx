"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Star } from "lucide-react";

export function VerifiedReviewCard({
  role,
  contextLabel,
  theme = "light",
  onSubmitted,
}: {
  role: "STUDENT" | "OWNER";
  contextLabel: string;
  theme?: "light" | "pearl" | "dark" | "sculptural";
  onSubmitted?: () => void;
}) {
  const isPearl = theme === "pearl" || theme === "dark";
  const isSculptural = theme === "sculptural";
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [checkedExisting, setCheckedExisting] = useState(false);
  const [hasExisting, setHasExisting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/reviews?role=${role}`)
      .then((r) => r.json())
      .then((j) => {
        if (!active) return;
        if (j.success && j.data.existingReview) {
          setRating(Number(j.data.existingReview.rating || 5));
          setComment(String(j.data.existingReview.comment || ""));
          setHasExisting(true);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setCheckedExisting(true);
      });
    return () => {
      active = false;
    };
  }, [role]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          rating,
          comment: comment.trim(),
        }),
      });
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to save review");
      }
      setHasExisting(true);
      setStatusMsg("Your verified review has been published.");
      onSubmitted?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save review");
    } finally {
      setSaving(false);
    }
  }

  if (!checkedExisting || hasExisting) {
    return null;
  }

  return (
    <section
      className={
        isPearl
          ? "lw-data-panel p-5 sm:p-6"
          : isSculptural
            ? "rounded-[2rem] border border-[#E5E5E2] bg-[#FFFFFF] p-5 sm:p-7 shadow-[0_14px_36px_-24px_rgba(23,26,35,0.12)]"
            : "rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 airbnb-card-shadow"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            className={`text-base font-extrabold ${
              isPearl ? "text-[#34445D]" : isSculptural ? "text-[#171A23]" : "text-[#142B49]"
            }`}
          >
            {role === "STUDENT" ? "Rate Your Library Experience" : "Share Library Owner Feedback"}
          </h2>
          <p
            className={`text-xs ${
              isPearl ? "text-[#69778A]" : isSculptural ? "text-[#646A75]" : "text-slate-500"
            }`}
          >
            Verified review for{" "}
            <span
              className={`font-semibold ${
                isPearl ? "text-[#315CDB]" : isSculptural ? "text-[#365CFF]" : "text-slate-700"
              }`}
            >
              {contextLabel}
            </span>
          </p>
        </div>
        {hasExisting && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              isPearl
                ? "bg-[#258B69]/12 border-[#258B69]/30 text-[#258B69]"
                : isSculptural
                  ? "bg-[#C9EA45]/30 border-[#C9EA45]/70 text-[#171A23]"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
            }`}
          >
            <CheckCircle2 className="h-3 w-3" /> Published
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setRating(s)}
              aria-label={`Rate ${s} stars`}
              className="transition hover:scale-110"
            >
              <Star
                className={`h-6 w-6 ${
                  s <= rating
                    ? isPearl
                      ? "fill-[#D7AE78] text-[#D7AE78]"
                      : isSculptural
                        ? "fill-[#365CFF] text-[#365CFF]"
                        : "fill-amber-400 text-amber-400"
                    : isPearl
                      ? "text-[#929BA8]"
                      : isSculptural
                        ? "text-[#E8E8E6]"
                        : "text-slate-300"
                }`}
              />
            </button>
          ))}
          <span
            className={`ml-2 text-xs font-bold ${
              isPearl ? "text-[#69778A]" : isSculptural ? "text-[#646A75]" : "text-slate-600"
            }`}
          >
            {rating} / 5 Stars
          </span>
        </div>

        <textarea
          required
          minLength={5}
          maxLength={500}
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={
            role === "STUDENT"
              ? "Share how the study environment, seat allocation, and renewal experience feel..."
              : "Share how managing seats, collections, and branches with ChapterAtoZ Libraries helps your library..."
          }
          className={`w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none ${
            isPearl
              ? "border-[#34445D]/15 bg-[#FFFEFA] text-[#34445D] placeholder:text-[#929BA8] focus:border-[#315CDB]"
              : isSculptural
                ? "border-[#E5E5E2] bg-[#F7F7F5] text-[#171A23] placeholder:text-[#8A9099] focus:border-[#365CFF] focus:bg-[#FFFFFF]"
                : "border-slate-200 focus:border-[#142B49]"
          }`}
        />

        {errorMsg && (
          <p className={`text-xs font-semibold ${isPearl ? "text-[#D75A68]" : "text-rose-600"}`}>
            {errorMsg}
          </p>
        )}
        {statusMsg && (
          <p
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              isPearl ? "text-[#258B69]" : isSculptural ? "text-[#365CFF]" : "text-emerald-700"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> {statusMsg}
          </p>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            className={`rounded-full px-5 py-2.5 text-xs font-bold disabled:opacity-50 transition ${
              isPearl
                ? "bg-[#315CDB] text-[#FFFEFA] hover:bg-[#264BB8]"
                : isSculptural
                  ? "bg-[#365CFF] text-white hover:bg-[#2a4de0]"
                  : "bg-[#142B49] text-white hover:bg-[#1c3b63]"
            }`}
          >
            {saving
              ? "Saving..."
              : hasExisting
                ? "Update Verified Review"
                : "Publish Verified Review"}
          </button>
        </div>
      </form>
    </section>
  );
}
