import type { LessonDocument } from "./lesson-document";
import { createLessonPublishReadiness } from "./lesson-publish-readiness";
import {
  createLessonHtmlExport,
  getLessonExportableWidgets,
  lessonHtmlDownloadName,
  widgetCompanionPackagePath,
} from "./lesson-html-export";

export const LESSON_WEB_PACKAGE_MIME_TYPE = "application/zip" as const;
export const LESSON_WEB_PACKAGE_MANIFEST_FILE = "blockwise-package.json" as const;
export const LESSON_WEB_PACKAGE_FORMAT = "blockwise-web-lesson" as const;
export const LESSON_WEB_PACKAGE_VERSION = 1 as const;

export type LessonWebPackagePublicationStatus = "draft" | "ready";

export type LessonWebPackageManifest = {
  format: typeof LESSON_WEB_PACKAGE_FORMAT;
  version: typeof LESSON_WEB_PACKAGE_VERSION;
  status: LessonWebPackagePublicationStatus;
  entryPoint: "index.html";
  payloadFiles: readonly string[];
};

export type LessonCompanionFileContents = string | ArrayBuffer | Uint8Array;

export type LessonCompanionFileLoader = (
  source: string,
  packagePath: string,
) => Promise<LessonCompanionFileContents>;

export type LessonWebPackageExportOptions = {
  loadCompanionFile?: LessonCompanionFileLoader;
  publicationStatus?: LessonWebPackagePublicationStatus;
};

export type LessonWebPackageExport = {
  filename: string;
  bytes: Uint8Array;
  mimeType: typeof LESSON_WEB_PACKAGE_MIME_TYPE;
  publicationStatus: LessonWebPackagePublicationStatus;
  warnings: string[];
  files: readonly string[];
};

type ZipEntry = {
  path: string;
  bytes: Uint8Array;
};

const textEncoder = new TextEncoder();

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let value = 0; value < table.length; value += 1) {
    let checksum = value;
    for (let bit = 0; bit < 8; bit += 1) {
      checksum = (checksum & 1) === 1
        ? 0xedb88320 ^ (checksum >>> 1)
        : checksum >>> 1;
    }
    table[value] = checksum >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let checksum = 0xffffffff;
  for (const byte of bytes) {
    checksum = CRC32_TABLE[(checksum ^ byte) & 0xff] ^ (checksum >>> 8);
  }
  return (checksum ^ 0xffffffff) >>> 0;
}

function safeZipPath(path: string): boolean {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("\0") || path.includes(":")) {
    return false;
  }
  return path.split("/").every((segment) => Boolean(segment) && segment !== "." && segment !== "..");
}

function uint8(contents: LessonCompanionFileContents): Uint8Array {
  if (typeof contents === "string") return textEncoder.encode(contents);
  if (contents instanceof Uint8Array) return contents;
  return new Uint8Array(contents);
}

function concatenate(chunks: readonly Uint8Array[], totalLength: number): Uint8Array {
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export function createStoredZip(entries: readonly ZipEntry[]): Uint8Array {
  if (!entries.length) throw new Error("A web lesson package requires at least one file.");
  if (entries.length > 0xffff) throw new Error("The web lesson package contains too many files.");

  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  const seenPaths = new Set<string>();
  let localOffset = 0;
  let centralSize = 0;

  for (const entry of entries) {
    if (!safeZipPath(entry.path)) throw new Error(`Unsafe web lesson package path: ${entry.path}`);
    if (seenPaths.has(entry.path)) throw new Error(`Duplicate web lesson package path: ${entry.path}`);
    seenPaths.add(entry.path);

    const name = textEncoder.encode(entry.path);
    const size = entry.bytes.byteLength;
    if (name.byteLength > 0xffff || size > 0xffffffff) {
      throw new Error(`Web lesson package file is too large: ${entry.path}`);
    }

    const checksum = crc32(entry.bytes);
    const localHeader = new Uint8Array(30 + name.byteLength);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 33, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, size, true);
    localView.setUint32(22, size, true);
    localView.setUint16(26, name.byteLength, true);
    localView.setUint16(28, 0, true);
    localHeader.set(name, 30);
    localChunks.push(localHeader, entry.bytes);

    const centralHeader = new Uint8Array(46 + name.byteLength);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 33, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, size, true);
    centralView.setUint32(24, size, true);
    centralView.setUint16(28, name.byteLength, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, localOffset, true);
    centralHeader.set(name, 46);
    centralChunks.push(centralHeader);

    localOffset += localHeader.byteLength + size;
    centralSize += centralHeader.byteLength;
    if (localOffset > 0xffffffff || centralSize > 0xffffffff) {
      throw new Error("The web lesson package is too large for a browser download.");
    }
  }

  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, localOffset, true);
  endView.setUint16(20, 0, true);

  return concatenate([...localChunks, ...centralChunks, end], localOffset + centralSize + end.byteLength);
}

async function loadCompanionFile(source: string, packagePath: string): Promise<Uint8Array> {
  if (typeof fetch !== "function") {
    throw new Error(`Cannot load ${packagePath} outside a browser without a companion file loader.`);
  }
  const response = await fetch(source, { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) throw new Error(`Could not load ${packagePath} (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

export function lessonWebPackageDownloadName(document: LessonDocument): string {
  return lessonHtmlDownloadName(document).replace(/\.html$/, ".zip");
}

export async function createLessonWebPackage(
  document: LessonDocument,
  options: LessonWebPackageExportOptions = {},
): Promise<LessonWebPackageExport> {
  const loader = options.loadCompanionFile ?? loadCompanionFile;
  const widgets = getLessonExportableWidgets(document);
  const companions = new Map<string, { source: string; registryKeys: Set<string> }>();

  for (const widget of widgets) {
    const packagePath = widgetCompanionPackagePath(widget.definition.source);
    if (!packagePath) continue;
    const existing = companions.get(packagePath);
    if (existing) {
      existing.registryKeys.add(widget.registryKey);
    } else {
      companions.set(packagePath, {
        source: widget.definition.source,
        registryKeys: new Set([widget.registryKey]),
      });
    }
  }

  const companionEntries = await Promise.all([...companions.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(async ([packagePath, companion]) => {
      const bytes = uint8(await loader(companion.source, packagePath));
      if (!bytes.byteLength) throw new Error(`Required companion file is empty: ${packagePath}`);
      return {
        path: packagePath,
        bytes,
        registryKeys: [...companion.registryKeys],
      };
    }));
  const bundledWidgetRegistryKeys = companionEntries.flatMap((entry) => entry.registryKeys);
  const lessonExport = createLessonHtmlExport(document, { bundledWidgetRegistryKeys });
  const publicationStatus = options.publicationStatus ?? "draft";
  if (publicationStatus === "ready") {
    const readiness = createLessonPublishReadiness(document, lessonExport.warnings);
    if (!readiness.canPublish) {
      throw new Error(`A web lesson package cannot be marked ready while ${readiness.blockingCount} publishing issue${readiness.blockingCount === 1 ? " remains" : "s remain"}.`);
    }
  }
  const payloadEntries: ZipEntry[] = [
    { path: "index.html", bytes: textEncoder.encode(lessonExport.html) },
    ...companionEntries.map(({ path, bytes }) => ({ path, bytes })),
  ];
  const manifest: LessonWebPackageManifest = {
    format: LESSON_WEB_PACKAGE_FORMAT,
    version: LESSON_WEB_PACKAGE_VERSION,
    status: publicationStatus,
    entryPoint: "index.html",
    payloadFiles: payloadEntries.map((entry) => entry.path),
  };
  const entries: ZipEntry[] = [
    ...payloadEntries,
    {
      path: LESSON_WEB_PACKAGE_MANIFEST_FILE,
      bytes: textEncoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
    },
  ];

  return {
    filename: lessonWebPackageDownloadName(document),
    bytes: createStoredZip(entries),
    mimeType: LESSON_WEB_PACKAGE_MIME_TYPE,
    publicationStatus,
    warnings: lessonExport.warnings,
    files: entries.map((entry) => entry.path),
  };
}
