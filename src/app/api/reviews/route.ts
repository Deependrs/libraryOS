import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { enforceRateLimit, getClientIp } from "@/server/security/rate-limit";
import { getCurrentActorReview, submitVerifiedReview } from "@/server/reviews/service";

const postBodySchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5, "Please share at least 5 characters").max(500),
  role: z.enum(["STUDENT", "OWNER"]).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const roleParam = req.nextUrl.searchParams.get("role")?.toUpperCase();
    const preferredRole =
      roleParam === "STUDENT" || roleParam === "OWNER" ? roleParam : undefined;
    const status = await getCurrentActorReview(preferredRole);
    return ok(status);
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    await enforceRateLimit({
      key: `verified_review:ip:${clientIp}`,
      maxHits: 10,
      windowSeconds: 3600,
      message: "Too many review updates. Please try again later.",
    });

    const body = postBodySchema.parse(await req.json());
    const review = await submitVerifiedReview({
      rating: body.rating,
      comment: body.comment,
      preferredRole: body.role,
    });

    return ok({ review }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
