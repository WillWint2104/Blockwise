import type { AssetIntent } from "./lesson-document";
import {
  EMBEDDED_IMAGE_MIME_TYPES,
  MAX_EMBEDDED_IMAGE_BYTES,
  embeddedImageSourceByteLength,
  isEmbeddedImageSource,
  normalizeOptionalImageSource,
  type EmbeddedImageMimeType,
} from "./image-source";

export const SUPPORTED_IMAGE_UPLOAD_TYPES = EMBEDDED_IMAGE_MIME_TYPES;
export const MAX_IMAGE_UPLOAD_BYTES = 12_000_000;
const MAX_IMAGE_EDGE = 2_200;
const MAX_DECODED_IMAGE_PIXELS = 50_000_000;

export type PreparedImageUpload = {
  url: string;
  fileName: string;
  mimeType: EmbeddedImageMimeType;
  byteLength: number;
};

export type ImageUploadValidationResult =
  | { ok: true; mimeType: EmbeddedImageMimeType }
  | { ok: false; error: string };

export type PreparedImageUploadResult =
  | { ok: true; upload: PreparedImageUpload }
  | { ok: false; error: string };

export type OptionalHttpsUrlResult =
  | { ok: true; url?: string }
  | { ok: false; error: string };

export function normalizeOptionalHttpsUrl(raw: string): OptionalHttpsUrlResult {
  const value = raw.trim();
  if (!value) return { ok: true };

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
      return { ok: false, error: "Use a complete HTTPS URL without embedded credentials." };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: "Use a complete HTTPS URL." };
  }
}

export function applyAssetSource(
  asset: AssetIntent,
  raw: string,
): { ok: true; asset: AssetIntent } | { ok: false; error: string } {
  const result = normalizeOptionalHttpsUrl(raw);
  if (!result.ok) return result;

  return {
    ok: true,
    asset: {
      ...asset,
      status: result.url ? "ready" : "placeholder",
      url: result.url,
      fileName: undefined,
    },
  };
}

export function validateImageUploadCandidate(
  file: Pick<File, "name" | "size" | "type">,
): ImageUploadValidationResult {
  const mimeType = file.type.toLowerCase();
  if (!SUPPORTED_IMAGE_UPLOAD_TYPES.includes(mimeType as EmbeddedImageMimeType)) {
    return { ok: false, error: "Choose a PNG, JPEG, or WebP image." };
  }
  if (!file.name.trim()) {
    return { ok: false, error: "The selected image needs a file name." };
  }
  if (file.size <= 0) {
    return { ok: false, error: "The selected image is empty." };
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, error: "Choose an image smaller than 12 MB." };
  }
  return { ok: true, mimeType: mimeType as EmbeddedImageMimeType };
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, Math.min(index + chunkSize, bytes.length));
    chunks.push(String.fromCharCode(...chunk));
  }
  return btoa(chunks.join(""));
}

async function blobToPreparedUpload(
  blob: Blob,
  fileName: string,
  mimeType: EmbeddedImageMimeType,
): Promise<PreparedImageUploadResult> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > MAX_EMBEDDED_IMAGE_BYTES) {
    return { ok: false, error: "The prepared image is larger than the 2 MB embedded image limit." };
  }
  const url = `data:${mimeType};base64,${bytesToBase64(bytes)}`;
  const normalized = normalizeOptionalImageSource(url);
  if (!normalized.ok || !normalized.url || !isEmbeddedImageSource(normalized.url)) {
    return { ok: false, error: "The file contents do not match a supported PNG, JPEG, or WebP image." };
  }
  return {
    ok: true,
    upload: {
      url: normalized.url,
      fileName: fileName.trim(),
      mimeType,
      byteLength: bytes.byteLength,
    },
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | undefined> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob?.type === "image/webp" ? blob : undefined), "image/webp", quality);
  });
}

async function reencodeImage(file: File): Promise<{ blob?: Blob; error?: string }> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return {};

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return {};
  }

  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > MAX_DECODED_IMAGE_PIXELS) {
      return { error: "Choose an image with fewer than 50 million pixels." };
    }

    const initialScale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    let width = Math.max(1, Math.round(bitmap.width * initialScale));
    let height = Math.max(1, Math.round(bitmap.height * initialScale));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return {};

    for (let resizeAttempt = 0; resizeAttempt < 4; resizeAttempt += 1) {
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      for (const quality of [0.86, 0.78, 0.7, 0.62]) {
        const blob = await canvasToBlob(canvas, quality);
        if (blob && blob.size <= MAX_EMBEDDED_IMAGE_BYTES) return { blob };
      }
      width = Math.max(1, Math.round(width * 0.82));
      height = Math.max(1, Math.round(height * 0.82));
    }
    return { error: "Blockwise could not reduce this image below the 2 MB embedded image limit." };
  } finally {
    bitmap.close();
  }
}

export async function prepareImageUpload(file: File): Promise<PreparedImageUploadResult> {
  const validation = validateImageUploadCandidate(file);
  if (!validation.ok) return validation;

  try {
    const encoded = await reencodeImage(file);
    if (encoded.error) return { ok: false, error: encoded.error };
    if (encoded.blob) {
      return blobToPreparedUpload(encoded.blob, file.name, "image/webp");
    }
    if (file.size <= MAX_EMBEDDED_IMAGE_BYTES) {
      return blobToPreparedUpload(file, file.name, validation.mimeType);
    }
    return { ok: false, error: "This browser could not prepare the image. Try a PNG, JPEG, or WebP smaller than 2 MB." };
  } catch {
    return { ok: false, error: "The selected image could not be read." };
  }
}

export function applyImageUpload(
  asset: AssetIntent,
  upload: PreparedImageUpload,
): { ok: true; asset: AssetIntent } | { ok: false; error: string } {
  if (asset.kind !== "image") {
    return { ok: false, error: "Only image assets can receive an image upload." };
  }
  if (
    !SUPPORTED_IMAGE_UPLOAD_TYPES.includes(upload.mimeType)
    || !upload.url.startsWith(`data:${upload.mimeType};base64,`)
    || !isEmbeddedImageSource(upload.url)
    || !upload.fileName.trim()
    || embeddedImageSourceByteLength(upload.url) !== upload.byteLength
    || upload.byteLength <= 0
    || upload.byteLength > MAX_EMBEDDED_IMAGE_BYTES
  ) {
    return { ok: false, error: "The prepared image upload is invalid." };
  }
  return {
    ok: true,
    asset: {
      ...asset,
      status: "ready",
      url: upload.url,
      fileName: upload.fileName.trim(),
    },
  };
}
