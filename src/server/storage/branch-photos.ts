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
  const validMagic =
    (ext === "jpg" && buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    (ext === "png" && buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) ||
    (ext === "webp" && buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP");
  if (!validMagic) {
    throw new AppError("VALIDATION_ERROR", "Uploaded photo file bytes do not match declared image format", 400);
  }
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
