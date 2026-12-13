import path from "node:path";
import crypto from "node:crypto";
import { AppError } from "@/lib/api-response";
import {
  deleteStorageObject,
  readStorageObjectBuffer,
  saveStorageObject,
} from "@/server/storage/blob-driver";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMG_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function saveBranchPhoto(params: {
  organizationId: string;
  branchId: string;
  file: File;
}): Promise<string> {
  if (params.file.size <= 0 || params.file.size > MAX_PHOTO_BYTES) {
    throw new AppError("VALIDATION_ERROR", "Photo must be between 1 byte and 5 MB", 400);
  }
  const ext = ALLOWED_IMG_EXT[params.file.type];
  if (!ext) {
    throw new AppError("VALIDATION_ERROR", "Photo must be JPG, PNG, or WebP", 400);
  }

  const objectKey = `orgs/${params.organizationId}/branches/${params.branchId}/photos/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await params.file.arrayBuffer());
  return saveStorageObject({
    objectKey,
    buffer,
    contentType: params.file.type || "image/jpeg",
  });
}

export async function readBranchPhoto(objectKey: string): Promise<{ buffer: Buffer; contentType: string }> {
  const { buffer, contentType: storedType } = await readStorageObjectBuffer(objectKey);
  const ext = path.extname(objectKey).toLowerCase();
  const contentType =
    storedType ||
    (ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg");
  return { buffer, contentType };
}

export async function deleteBranchPhotoFile(objectKey: string): Promise<void> {
  await deleteStorageObject(objectKey);
}
