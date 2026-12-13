import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { branchPhotos, organizations } from "@/db/schema";
import { AppError, fail } from "@/lib/api-response";
import { readBranchPhoto } from "@/server/storage/branch-photos";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  try {
    const { photoId } = await context.params;
    const db = getAdminDb();

    const [row] = await db
      .select({
        objectKey: branchPhotos.objectKey,
      })
      .from(branchPhotos)
      .innerJoin(organizations, eq(branchPhotos.organizationId, organizations.id))
      .where(
        and(
          eq(branchPhotos.id, photoId),
          eq(organizations.isPublicListed, true),
          inArray(organizations.status, ["ACTIVE", "TRIALING"])
        )
      )
      .limit(1);

    if (!row) throw new AppError("NOT_FOUND", "Library photo not found", 404);

    const { buffer, contentType } = await readBranchPhoto(row.objectKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    return fail(error);
  }
}
