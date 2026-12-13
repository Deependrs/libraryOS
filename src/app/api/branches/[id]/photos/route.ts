import { NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branchPhotos, branches } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { deleteBranchPhotoFile, saveBranchPhoto } from "@/server/storage/branch-photos";

const VALID_CATEGORIES = new Set(["EXTERIOR", "READING_HALL", "STUDY_ROOM", "LUNCH_SPACE", "OTHER"]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: branchId } = await context.params;
    const ctx = await requireTenantContext({ permission: "branches:read", branchId });

    const rows = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select()
        .from(branchPhotos)
        .where(and(eq(branchPhotos.organizationId, ctx.organizationId), eq(branchPhotos.branchId, branchId)))
        .orderBy(asc(branchPhotos.sortOrder), asc(branchPhotos.createdAt))
    );

    return ok({
      photos: rows.map((r) => ({
        ...r,
        url: `/api/public/libraries/photos/${r.id}`,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: branchId } = await context.params;
    const ctx = await requireTenantContext({ permission: "branches:write", branchId });
    const form = await req.formData();

    const category = String(form.get("category") || "OTHER").toUpperCase();
    const caption = String(form.get("caption") || "").trim();
    const file = form.get("file");

    if (!VALID_CATEGORIES.has(category)) {
      throw new AppError("VALIDATION_ERROR", "Invalid photo category", 422);
    }
    if (caption.length < 2 || caption.length > 140) {
      throw new AppError("VALIDATION_ERROR", "Caption must be between 2 and 140 characters", 422);
    }
    if (!(file instanceof File) || file.size === 0) {
      throw new AppError("VALIDATION_ERROR", "Image file is required", 422);
    }

    const created = await withTenant(ctx.organizationId, async (tx) => {
      const [branch] = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, ctx.organizationId)))
        .limit(1);
      if (!branch) throw new AppError("NOT_FOUND", "Branch not found", 404);

      const objectKey = await saveBranchPhoto({
        organizationId: ctx.organizationId,
        branchId,
        file,
      });

      const [ins] = await tx
        .insert(branchPhotos)
        .values({
          organizationId: ctx.organizationId,
          branchId,
          category,
          caption,
          objectKey,
        })
        .returning();

      return ins;
    });

    return ok(
      {
        photo: {
          ...created,
          url: `/api/public/libraries/photos/${created.id}`,
        },
      },
      undefined,
      201
    );
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: branchId } = await context.params;
    const photoId = req.nextUrl.searchParams.get("photoId");
    if (!photoId) throw new AppError("VALIDATION_ERROR", "photoId is required", 400);

    const ctx = await requireTenantContext({ permission: "branches:write", branchId });

    const deleted = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .delete(branchPhotos)
        .where(
          and(
            eq(branchPhotos.id, photoId),
            eq(branchPhotos.branchId, branchId),
            eq(branchPhotos.organizationId, ctx.organizationId)
          )
        )
        .returning();
      if (!row) throw new AppError("NOT_FOUND", "Photo not found", 404);
      return row;
    });

    await deleteBranchPhotoFile(deleted.objectKey);
    return ok({ deleted: true, photoId });
  } catch (error) {
    return fail(error);
  }
}
