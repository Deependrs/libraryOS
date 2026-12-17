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

function matchesMagicBytes(buf: Buffer, ext: string): boolean {
  if (ext === "jpg") return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (ext === "png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (ext === "webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (ext === "pdf") {
    return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  return false;
}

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
  if (!ext || (params.kind === "photo" && ext === "pdf")) {
    throw new AppError(
      "VALIDATION_ERROR",
      params.kind === "photo"
        ? "photo must be JPG, PNG, or WebP"
        : `aadhaar must be JPG, PNG, WebP, or PDF (got ${params.file.type || "unknown"})`,
      400
    );
  }

  const objectKey = `orgs/${params.organizationId}/students/${params.studentId}/${params.kind}_${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await params.file.arrayBuffer());
  if (!matchesMagicBytes(buffer, ext)) {
    throw new AppError("VALIDATION_ERROR", `Uploaded ${params.kind} file content does not match declared ${ext} format`, 400);
  }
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
