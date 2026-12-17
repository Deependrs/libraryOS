"use client";

export interface ImageCompressOptions {
  maxDimension?: number;
  maxBytes?: number;
  quality?: number;
}

/**
 * Downscales & compresses large raster photos (such as 5–12 MB Android camera captures)
 * on the client before multipart upload while leaving small images and PDFs untouched.
 */
export async function compressImageFileForUpload(
  file: File,
  options: ImageCompressOptions = {}
): Promise<File> {
  const maxDimension = options.maxDimension ?? 1600;
  const maxBytes = options.maxBytes ?? 900 * 1024;
  const initialQuality = options.quality ?? 0.84;

  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.size <= maxBytes) {
    return file;
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = objectUrl!;
    });

    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    if (!naturalWidth || !naturalHeight) {
      return file;
    }

    const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const renderBlob = (q: number) =>
      new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", q);
      });

    let blob = await renderBlob(initialQuality);
    if (blob && blob.size > 2 * 1024 * 1024) {
      const tighter = await renderBlob(0.7);
      if (tighter && tighter.size < blob.size) {
        blob = tighter;
      }
    }

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "upload";
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
