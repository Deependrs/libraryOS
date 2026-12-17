import { listPublishedReviews } from "@/server/reviews/service";
import { LandingExperience } from "@/components/landing/LandingExperience";

export const dynamic = "force-dynamic";

async function getInitialReviews() {
  try {
    return await listPublishedReviews({ limit: 12 });
  } catch {
    return {
      reviews: [],
      stats: { totalCount: 0, averageRating: 0, studentCount: 0, ownerCount: 0 },
    };
  }
}

export default async function HomePage() {
  const { reviews: initialReviews, stats: initialStats } = await getInitialReviews();

  return <LandingExperience initialReviews={initialReviews} initialStats={initialStats} />;
}
