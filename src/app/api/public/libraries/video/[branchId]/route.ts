import fs from "node:fs";
import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { getAdminDb } from "@/db/client";
import { branches, organizations } from "@/db/schema";
import { resolveBranchVideoFile } from "@/server/storage/branch-video";
import {
  SESSION_COOKIE_NAME,
  STUDENT_SESSION_COOKIE_NAME,
  resolveStudentSessionFromToken,
  resolveTenantSessionFromToken,
} from "@/server/auth/session";

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ branchId: string }> }
) {
  try {
    const { branchId } = await context.params;
    if (!UUID_REGEX.test(branchId)) {
      return new Response("Video not found", { status: 404 });
    }
    const db = getAdminDb();

    const [row] = await db
      .select({
        walkthroughVideoKey: branches.walkthroughVideoKey,
        branchId: branches.id,
        orgId: organizations.id,
        orgStatus: organizations.status,
        isPublicListed: organizations.isPublicListed,
      })
      .from(branches)
      .innerJoin(organizations, eq(branches.organizationId, organizations.id))
      .where(and(eq(branches.id, branchId), eq(branches.status, "ACTIVE")))
      .limit(1);

    if (!row || !row.walkthroughVideoKey) {
      return new Response("Video not found", { status: 404 });
    }

    const isPubliclyAccessible =
      row.isPublicListed && ["ACTIVE", "TRIALING"].includes(row.orgStatus);

    if (!isPubliclyAccessible) {
      const cookieStore = await cookies();
      const tenantToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      const tenantCtx = tenantToken ? await resolveTenantSessionFromToken(tenantToken) : null;
      const tenantAllowed =
        Boolean(tenantCtx && tenantCtx.organizationId === row.orgId) &&
        (tenantCtx!.isOrgOwner || tenantCtx!.allowedBranchIds.includes(row.branchId));

      let studentAllowed = false;
      if (!tenantAllowed) {
        const stuToken = cookieStore.get(STUDENT_SESSION_COOKIE_NAME)?.value;
        const stuCtx = stuToken ? await resolveStudentSessionFromToken(stuToken) : null;
        studentAllowed = Boolean(stuCtx && stuCtx.organizationId === row.orgId);
      }

      if (!tenantAllowed && !studentAllowed) {
        return new Response("Video not available", { status: 404 });
      }
    }

    const cacheControl = isPubliclyAccessible ? "public, max-age=3600" : "private, no-store";

    const { fullPath, stream: blobStream, size, contentType } = await resolveBranchVideoFile(
      row.walkthroughVideoKey
    );
    if (!fullPath && blobStream) {
      return new Response(blobStream, {
        status: 200,
        headers: {
          "Content-Length": String(size),
          "Content-Type": contentType,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": cacheControl,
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
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": cacheControl,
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
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": cacheControl,
      },
    });
  } catch {
    return new Response("Video not found", { status: 404 });
  }
}
