import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { branches, branchPhotos, organizations } from "@/db/schema";
import { AppError, fail } from "@/lib/api-response";
import { readBranchPhoto } from "@/server/storage/branch-photos";

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ photoId: string }> }
) {
  try {
    const { photoId } = await context.params;
    if (!UUID_REGEX.test(photoId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid photo identifier", 400);
    }
    const db = getAdminDb();

    const [row] = await db
      .select({
        objectKey: branchPhotos.objectKey,
      })
      .from(branchPhotos)
      .innerJoin(branches, eq(branchPhotos.branchId, branches.id))
      .innerJoin(organizations, eq(branchPhotos.organizationId, organizations.id))
      .where(
        and(
          eq(branchPhotos.id, photoId),
          eq(branches.status, "ACTIVE"),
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
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    return fail(error);
  }
}
