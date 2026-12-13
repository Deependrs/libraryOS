import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { branches } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { deleteBranchVideoFile, saveBranchVideo } from "@/server/storage/branch-video";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: branchId } = await context.params;
    const ctx = await requireTenantContext({ permission: "seats:write", branchId });
    const form = await req.formData();
    const file = form.get("file");

    if (!(file instanceof File) || file.size === 0) {
      throw new AppError("VALIDATION_ERROR", "Video file is required", 422);
    }

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const [branch] = await tx
        .select({ id: branches.id, walkthroughVideoKey: branches.walkthroughVideoKey })
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, ctx.organizationId)))
        .limit(1);

      if (!branch) throw new AppError("NOT_FOUND", "Branch not found", 404);

      const newKey = await saveBranchVideo({
        organizationId: ctx.organizationId,
        branchId,
        file,
      });

      await tx
        .update(branches)
        .set({ walkthroughVideoKey: newKey, updatedAt: new Date() })
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, ctx.organizationId)));

      return { previousKey: branch.walkthroughVideoKey, newKey };
    });

    if (result.previousKey) {
      await deleteBranchVideoFile(result.previousKey);
    }

    return ok(
      {
        videoUrl: `/api/public/libraries/video/${branchId}?v=${Date.now()}`,
      },
      undefined,
      201
    );
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: branchId } = await context.params;
    const ctx = await requireTenantContext({ permission: "seats:write", branchId });

    const prevKey = await withTenant(ctx.organizationId, async (tx) => {
      const [branch] = await tx
        .select({ id: branches.id, walkthroughVideoKey: branches.walkthroughVideoKey })
        .from(branches)
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, ctx.organizationId)))
        .limit(1);

      if (!branch) throw new AppError("NOT_FOUND", "Branch not found", 404);

      await tx
        .update(branches)
        .set({ walkthroughVideoKey: null, updatedAt: new Date() })
        .where(and(eq(branches.id, branchId), eq(branches.organizationId, ctx.organizationId)));

      return branch.walkthroughVideoKey;
    });

    if (prevKey) {
      await deleteBranchVideoFile(prevKey);
    }

    return ok({ deleted: true });
  } catch (error) {
    return fail(error);
  }
}
