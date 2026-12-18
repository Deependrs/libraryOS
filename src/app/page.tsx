import { listPublishedReviews } from "@/server/reviews/service";
import { LandingExperience } from "@/components/landing/LandingExperience";
import { MobileAppHome } from "@/components/mobile/MobileAppHome";
import { isNativeAppRequest } from "@/lib/mobile-app-server";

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

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const nativeApp = await isNativeAppRequest(sp);

  if (nativeApp) {
    return <MobileAppHome />;
  }

  const { reviews: initialReviews, stats: initialStats } = await getInitialReviews();

  return <LandingExperience initialReviews={initialReviews} initialStats={initialStats} />;
}
