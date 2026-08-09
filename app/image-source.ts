export const EMBEDDED_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type EmbeddedImageMimeType = typeof EMBEDDED_IMAGE_MIME_TYPES[number];

// Per-image and lesson-wide limits keep localStorage recovery plus the current
// 5 MB portable JSON import viable. The lesson limit counts encoded source
// characters because that is what JSON and localStorage actually retain.
export const MAX_EMBEDDED_IMAGE_BYTES = 2_000_000;
export const MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS = 3_750_000;

export type OptionalImageSourceResult =
  | { ok: true; url?: string }
  | { ok: false; error: string };

const DATA_IMAGE_PATTERN = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

function isCredentialFreeHttpsUrl(value: string): string | undefined {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function decodedBase64ByteLength(payload: string): number | undefined {
  if (!payload || payload.length % 4 !== 0) return undefined;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  const byteLength = (payload.length / 4) * 3 - padding;
  return Number.isSafeInteger(byteLength) && byteLength > 0 ? byteLength : undefined;
}

function decodeBase64Prefix(payload: string, byteCount = 16): Uint8Array | undefined {
  try {
    const prefixLength = Math.min(payload.length, Math.ceil(byteCount / 3) * 4);
    const decoded = atob(payload.slice(0, prefixLength));
    return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  } catch {
    return undefined;
  }
}

function bytesMatch(bytes: Uint8Array, expected: readonly number[], offset = 0): boolean {
  return expected.every((value, index) => bytes[offset + index] === value);
}

function hasExpectedImageSignature(mimeType: EmbeddedImageMimeType, payload: string): boolean {
  const bytes = decodeBase64Prefix(payload);
  if (!bytes) return false;
  if (mimeType === "image/png") {
    return bytesMatch(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  if (mimeType === "image/jpeg") {
    return bytesMatch(bytes, [0xff, 0xd8, 0xff]);
  }
  return bytesMatch(bytes, [0x52, 0x49, 0x46, 0x46])
    && bytesMatch(bytes, [0x57, 0x45, 0x42, 0x50], 8);
}

export function embeddedImageSourceByteLength(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const match = DATA_IMAGE_PATTERN.exec(value);
  return match ? decodedBase64ByteLength(match[2]) : undefined;
}

export function isEmbeddedImageSource(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = DATA_IMAGE_PATTERN.exec(value);
  if (!match) return false;
  const mimeType = match[1] as EmbeddedImageMimeType;
  const payload = match[2];
  const byteLength = decodedBase64ByteLength(payload);
  return byteLength !== undefined
    && byteLength <= MAX_EMBEDDED_IMAGE_BYTES
    && hasExpectedImageSignature(mimeType, payload);
}

export function isSafeImageSource(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  const source = value.trim();
  return isEmbeddedImageSource(source) || Boolean(isCredentialFreeHttpsUrl(source));
}

export function normalizeOptionalImageSource(raw: string): OptionalImageSourceResult {
  const value = raw.trim();
  if (!value) return { ok: true };

  if (value.startsWith("data:")) {
    return isEmbeddedImageSource(value)
      ? { ok: true, url: value }
      : { ok: false, error: "Use a valid PNG, JPEG, or WebP image within the embedded image size limit." };
  }

  const httpsUrl = isCredentialFreeHttpsUrl(value);
  return httpsUrl
    ? { ok: true, url: httpsUrl }
    : { ok: false, error: "Use a complete HTTPS image URL without embedded credentials, or upload a PNG, JPEG, or WebP image." };
}
