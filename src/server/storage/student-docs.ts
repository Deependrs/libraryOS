import path from "node:path";
import crypto from "node:crypto";
import { AppError } from "@/lib/api-response";
import { readStorageObjectBuffer, saveStorageObject } from "@/server/storage/blob-driver";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function saveStudentDocument(params: {
  organizationId: string;
  studentId: string;
  kind: "photo" | "aadhaar";
  file: File;
}): Promise<string> {
  if (params.file.size <= 0 || params.file.size > MAX_FILE_BYTES) {
    throw new AppError("VALIDATION_ERROR", `${params.kind} file must be between 1 byte and 5 MB`, 400);
  }

  const ext = ALLOWED_MIME_EXT[params.file.type];
  if (!ext) {
    throw new AppError(
      "VALIDATION_ERROR",
      `${params.kind} must be JPG, PNG, WebP, or PDF (got ${params.file.type || "unknown"})`,
      400
    );
  }

  const objectKey = `orgs/${params.organizationId}/students/${params.studentId}/${params.kind}_${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await params.file.arrayBuffer());
  return saveStorageObject({
    objectKey,
    buffer,
    contentType: params.file.type || "application/octet-stream",
  });
}

export async function readStudentDocument(objectKey: string): Promise<{ buffer: Buffer; contentType: string }> {
  const { buffer, contentType: storedType } = await readStorageObjectBuffer(objectKey);
  const ext = path.extname(objectKey).toLowerCase();
  const contentType =
    storedType ||
    (ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : ext === ".pdf"
          ? "application/pdf"
          : "image/jpeg");

  return { buffer, contentType };
}
