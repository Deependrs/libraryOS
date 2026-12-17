import { NextRequest } from "next/server";
import { AppError, fail, ok } from "@/lib/api-response";
import { listPublishedReviews } from "@/server/reviews/service";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const roleParam = (sp.get("role") || "ALL").toUpperCase();
    const role = roleParam === "STUDENT" || roleParam === "OWNER" ? roleParam : "ALL";
    const limit = Math.min(24, Math.max(1, Number(sp.get("limit") || 12)));

    const data = await listPublishedReviews({ role, limit });
    return ok(data);
  } catch (error) {
    return fail(error);
  }
}

export async function POST() {
  return fail(
    new AppError(
      "UNAUTHORIZED",
      "Only signed-in Students (after joining a library) or Library Owners can submit reviews via /api/reviews.",
      401
    )
  );
}
