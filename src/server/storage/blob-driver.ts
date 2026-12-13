import fs from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { AppError } from "@/lib/api-response";

const STORAGE_ROOT = path.resolve(process.cwd(), "storage-local");

export function isVercelBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function assertSafeStorageKey(key: string): string {
  const normalized = path.normalize(key).replace(/\\/g, "/");
  if (normalized.startsWith("..") || path.isAbsolute(normalized) || !normalized.startsWith("orgs/")) {
    throw new AppError("FORBIDDEN_ROLE", "Invalid storage object key", 403);
  }
  return normalized;
}

export async function saveStorageObject(params: {
  objectKey: string;
  buffer: Buffer;
  contentType: string;
}): Promise<string> {
  const safeKey = assertSafeStorageKey(params.objectKey);
  if (isVercelBlobConfigured()) {
    await put(safeKey, params.buffer, {
      access: "private",
      contentType: params.contentType,
      addRandomSuffix: false,
    });
    return safeKey;
  }

  const fullPath = path.resolve(STORAGE_ROOT, safeKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);
  return safeKey;
}

export async function readStorageObjectBuffer(objectKey: string): Promise<{
  buffer: Buffer;
  contentType?: string;
}> {
  const safeKey = assertSafeStorageKey(objectKey);
  if (isVercelBlobConfigured()) {
    const res = await get(safeKey, { access: "private" });
    if (!res || res.statusCode !== 200 || !res.stream) {
      throw new AppError("NOT_FOUND", "Stored file not found", 404);
    }
    const arrayBuf = await new Response(res.stream).arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      contentType: res.blob?.contentType,
    };
  }

  const fullPath = path.resolve(STORAGE_ROOT, safeKey);
  const buffer = await fs.readFile(fullPath);
  return { buffer };
}

export async function readStorageObjectStream(objectKey: string): Promise<{
  stream: ReadableStream<Uint8Array>;
  size: number;
  contentType?: string;
} | null> {
  const safeKey = assertSafeStorageKey(objectKey);
  if (!isVercelBlobConfigured()) return null;

  const res = await get(safeKey, { access: "private" });
  if (!res || res.statusCode !== 200 || !res.stream) {
    throw new AppError("NOT_FOUND", "Stored file not found", 404);
  }
  return {
    stream: res.stream as unknown as ReadableStream<Uint8Array>,
    size: res.blob.size,
    contentType: res.blob.contentType,
  };
}

export async function deleteStorageObject(objectKey: string): Promise<void> {
  let safeKey: string;
  try {
    safeKey = assertSafeStorageKey(objectKey);
  } catch {
    return;
  }

  if (isVercelBlobConfigured()) {
    await del(safeKey).catch(() => undefined);
    return;
  }

  const fullPath = path.resolve(STORAGE_ROOT, safeKey);
  await fs.unlink(fullPath).catch(() => undefined);
}
