import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { AppError } from "@/lib/api-response";
import {
  assertSafeStorageKey,
  deleteStorageObject,
  isVercelBlobConfigured,
  readStorageObjectStream,
  saveStorageObject,
} from "@/server/storage/blob-driver";

const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ALLOWED_VIDEO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/ogg": "ogv",
};

const STORAGE_ROOT = path.resolve(process.cwd(), "storage-local");

export async function saveBranchVideo(params: {
  organizationId: string;
  branchId: string;
  file: File;
}): Promise<string> {
  if (params.file.size <= 0 || params.file.size > MAX_VIDEO_BYTES) {
    throw new AppError("VALIDATION_ERROR", "Video must be between 1 byte and 50 MB", 400);
  }
  const baseMime = (params.file.type || "").split(";")[0].trim().toLowerCase();
  const ext = ALLOWED_VIDEO_EXT[baseMime];
  if (!ext) {
    throw new AppError("VALIDATION_ERROR", "Video must be MP4, WebM, MOV, or OGG", 400);
  }

  const objectKey = `orgs/${params.organizationId}/branches/${params.branchId}/videos/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await params.file.arrayBuffer());
  return saveStorageObject({
    objectKey,
    buffer,
    contentType: baseMime || "video/mp4",
  });
}

export async function resolveBranchVideoFile(objectKey: string): Promise<{
  fullPath: string | null;
  stream?: ReadableStream<Uint8Array>;
  size: number;
  contentType: string;
}> {
  const safeKey = assertSafeStorageKey(objectKey);
  const ext = path.extname(safeKey).toLowerCase();
  const fallbackContentType =
    ext === ".webm"
      ? "video/webm"
      : ext === ".mov"
        ? "video/quicktime"
        : ext === ".ogv"
          ? "video/ogg"
          : "video/mp4";

  if (isVercelBlobConfigured()) {
    const blob = await readStorageObjectStream(safeKey);
    if (!blob) throw new AppError("NOT_FOUND", "Video not found", 404);
    return {
      fullPath: null,
      stream: blob.stream,
      size: blob.size,
      contentType: blob.contentType || fallbackContentType,
    };
  }

  const fullPath = path.resolve(STORAGE_ROOT, safeKey);
  const stat = await fs.stat(fullPath);
  return { fullPath, size: stat.size, contentType: fallbackContentType };
}

export async function deleteBranchVideoFile(objectKey: string): Promise<void> {
  await deleteStorageObject(objectKey);
}
