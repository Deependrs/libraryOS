"use client";

import { useState } from "react";
import { ShieldCheck, Star } from "lucide-react";

export interface PlatformReviewItem {
  id: string;
  reviewerType: string;
  reviewerName: string;
  libraryName: string | null;
  city: string | null;
  rating: number;
  title: string | null;
  comment: string;
  isVerified: boolean;
  createdAt: string;
}

export interface ReviewStats {
  totalCount: number;
  averageRating: number;
  studentCount: number;
  ownerCount: number;
}

interface ReviewsShowcaseProps {
  initialReviews: PlatformReviewItem[];
  initialStats: ReviewStats;
}

type ReviewCategoryFilter = "ALL" | "OWNER" | "STUDENT";

function formatReviewDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function ReviewsShowcase({ initialReviews, initialStats }: ReviewsShowcaseProps) {
  const [category, setCategory] = useState<ReviewCategoryFilter>("ALL");

  const genuineReviews = initialReviews.filter((r) => r.isVerified);
  const visibleReviews =
    category === "ALL"
      ? genuineReviews
      : genuineReviews.filter((r) => r.reviewerType === category);

  const count = visibleReviews.length;
  const ownerCount =
    genuineReviews.filter((r) => r.reviewerType === "OWNER").length || initialStats.ownerCount;
  const studentCount =
    genuineReviews.filter((r) => r.reviewerType === "STUDENT").length || initialStats.studentCount;

  return (
    <section
      id="reviews"
      aria-labelledby="reviews-heading"
      className="relative z-10 border-t border-[#E5E5E2] bg-[#FFFFFF]/88 backdrop-blur-md py-14 sm:py-18"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-8 space-y-7">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#365CFF]">
              Community Feedback
            </p>
            <h2
              id="reviews-heading"
              className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171A23]"
            >
              Real Experiences. Real People.
            </h2>
            <p className="text-sm text-[#646A75] leading-relaxed">
              Verified reviews shared by registered library owners and students across ChapterAtoZ Libraries.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter verified reviews by reviewer category"
            className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] p-1 text-xs font-semibold shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={category === "ALL"}
              onClick={() => setCategory("ALL")}
              className={`min-h-[36px] rounded-full px-3.5 transition ${
                category === "ALL"
                  ? "bg-[#171A23] text-white shadow-2xs"
                  : "text-[#646A75] hover:text-[#171A23]"
              }`}
            >
              All Reviews ({genuineReviews.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={category === "OWNER"}
              onClick={() => setCategory("OWNER")}
              className={`min-h-[36px] rounded-full px-3.5 transition ${
                category === "OWNER"
                  ? "bg-[#365CFF] text-white shadow-2xs"
                  : "text-[#646A75] hover:text-[#171A23]"
              }`}
            >
              Owner Reviews ({ownerCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={category === "STUDENT"}
              onClick={() => setCategory("STUDENT")}
              className={`min-h-[36px] rounded-full px-3.5 transition ${
                category === "STUDENT"
                  ? "bg-[#7551E8] text-white shadow-2xs"
                  : "text-[#646A75] hover:text-[#171A23]"
              }`}
            >
              Student Reviews ({studentCount})
            </button>
          </div>
        </div>

        {count === 0 ? (
          <div className="max-w-2xl rounded-3xl border border-[#FFFFFF] bg-[#F7F7F5] p-6 sm:p-7 shadow-[0_18px_36px_-18px_rgba(23,26,35,0.16),0_1px_0_#FFFFFF_inset] space-y-2 lg:[transform:perspective(1100px)_rotateX(2deg)_rotateY(-2deg)]">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-3 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#365CFF]">
              {category === "OWNER"
                ? "Verified Owner Reviews"
                : category === "STUDENT"
                  ? "Verified Student Reviews"
                  : "Verified Feedback Channel"}
            </div>
            <p className="text-sm text-[#171A23] font-bold leading-relaxed">
              {category === "OWNER"
                ? "No verified library owner reviews have been published in this category yet."
                : category === "STUDENT"
                  ? "No verified student reviews have been published in this category yet."
                  : "Verified reviews from registered owners and joined students appear here automatically."}
            </p>
            <p className="text-xs text-[#646A75]">
              Only authentic reviews submitted through authenticated member and owner portals are shown — zero synthetic testimonials.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleReviews.slice(0, 6).map((rev, idx) => {
              const roleLabel = rev.reviewerType === "OWNER" ? "Library Owner" : "Student";
              const attribution = [roleLabel, rev.libraryName, rev.city].filter(Boolean).join(" · ");
              const accentColor =
                rev.reviewerType === "OWNER"
                  ? "bg-[#365CFF]"
                  : idx % 2 === 0
                    ? "bg-[#7551E8]"
                    : "bg-[#C9EA45]";
              const dateLabel = formatReviewDate(rev.createdAt);
              const tiltStyle =
                idx % 2 === 0
                  ? "lg:[transform:perspective(1000px)_rotateX(2deg)_rotateY(2deg)] hover:[transform:perspective(1000px)_rotateX(0deg)_rotateY(0deg)_translateY(-4px)]"
                  : "lg:[transform:perspective(1000px)_rotateX(2deg)_rotateY(-2deg)] hover:[transform:perspective(1000px)_rotateX(0deg)_rotateY(0deg)_translateY(-4px)]";

              return (
                <article
                  key={rev.id}
                  className={`rounded-3xl border border-[#FFFFFF] bg-[#F7F7F5]/95 p-5 shadow-[0_18px_36px_-18px_rgba(23,26,35,0.16),0_1px_0_#FFFFFF_inset] flex flex-col justify-between gap-4 transition-all duration-300 ${tiltStyle}`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-0.5"
                        aria-label={`Rated ${rev.rating} out of 5`}
                      >
                        {Array.from({ length: 5 }).map((_, starIdx) => (
                          <Star
                            key={starIdx}
                            className={`h-3.5 w-3.5 ${
                              starIdx < Math.max(0, Math.min(5, rev.rating))
                                ? "fill-[#365CFF] text-[#365CFF]"
                                : "text-[#E8E8E6]"
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {rev.isVerified && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-semibold text-[#171A23]">
                            <ShieldCheck className="h-3 w-3 text-[#365CFF]" aria-hidden="true" />
                            Verified
                          </span>
                        )}
                        <span className={`h-2 w-2 rounded-full ${accentColor}`} aria-hidden="true" />
                      </div>
                    </div>

                    {rev.title && (
                      <h3 className="text-sm font-extrabold text-[#171A23] line-clamp-1">{rev.title}</h3>
                    )}

                    <p className="text-xs sm:text-sm text-[#171A23] leading-relaxed line-clamp-4">
                      {rev.comment}
                    </p>
                  </div>

                  <div className="flex items-end justify-between gap-2 border-t border-[#E5E5E2] pt-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#171A23] truncate">
                        {rev.reviewerName}
                      </div>
                      <div className="text-[11px] font-medium text-[#646A75] truncate">
                        {attribution}
                      </div>
                    </div>
                    {dateLabel && (
                      <span className="shrink-0 font-mono text-[10px] text-[#8A9099]">
                        {dateLabel}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
