import fs from "node:fs";
import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { branches, organizations } from "@/db/schema";
import { resolveBranchVideoFile } from "@/server/storage/branch-video";
import { SESSION_COOKIE_NAME, resolveTenantSessionFromToken } from "@/server/auth/session";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ branchId: string }> }
) {
  try {
    const { branchId } = await context.params;
    const db = getAdminDb();

    const [row] = await db
      .select({
        walkthroughVideoKey: branches.walkthroughVideoKey,
        orgId: organizations.id,
        orgStatus: organizations.status,
        isPublicListed: organizations.isPublicListed,
      })
      .from(branches)
      .innerJoin(organizations, eq(branches.organizationId, organizations.id))
      .where(eq(branches.id, branchId))
      .limit(1);

    if (!row || !row.walkthroughVideoKey) {
      return new Response("Video not found", { status: 404 });
    }

    const isPubliclyAccessible =
      row.isPublicListed && ["ACTIVE", "TRIALING"].includes(row.orgStatus);

    if (!isPubliclyAccessible) {
      const cookieStore = await cookies();
      const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      const tenantCtx = rawToken ? await resolveTenantSessionFromToken(rawToken) : null;
      if (!tenantCtx || tenantCtx.organizationId !== row.orgId) {
        return new Response("Video not available", { status: 404 });
      }
    }

    const { fullPath, stream: blobStream, size, contentType } = await resolveBranchVideoFile(
      row.walkthroughVideoKey
    );
    if (!fullPath && blobStream) {
      return new Response(blobStream, {
        status: 200,
        headers: {
          "Content-Length": String(size),
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=3600",
        },
      });
    }
    if (!fullPath) {
      return new Response("Video not found", { status: 404 });
    }
    const rangeHeader = req.headers.get("range");

    if (rangeHeader) {
      const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
      const start = match?.[1] ? Number(match[1]) : 0;
      const end = match?.[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
      if (start >= size || start > end || Number.isNaN(start) || Number.isNaN(end)) {
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${size}` },
        });
      }

      const chunkSize = end - start + 1;
      const stream = fs.createReadStream(fullPath, { start, end });
      return new Response(stream as unknown as ReadableStream, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    const stream = fs.createReadStream(fullPath);
    return new Response(stream as unknown as ReadableStream, {
      status: 200,
      headers: {
        "Content-Length": String(size),
        "Accept-Ranges": "bytes",
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return new Response("Video not found", { status: 404 });
  }
}
