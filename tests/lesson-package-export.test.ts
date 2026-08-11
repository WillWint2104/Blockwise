import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  createLessonHtmlExport,
} from "../app/lesson-html-export";
import {
  createLessonWebPackage,
  createStoredZip,
  LESSON_WEB_PACKAGE_FORMAT,
  LESSON_WEB_PACKAGE_MANIFEST_FILE,
  LESSON_WEB_PACKAGE_VERSION,
  lessonWebPackageDownloadName,
} from "../app/lesson-package-export";
import {
  starterLessonDocument,
  type LessonDocument,
} from "../app/lesson-document";

const decoder = new TextDecoder();

function unzipStoredEntries(bytes: Uint8Array): Map<string, Uint8Array> {
  const entries = new Map<string, Uint8Array>();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  while (offset + 4 <= bytes.byteLength && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const size = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    assert.equal(method, 0);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;
    const path = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    entries.set(path, bytes.slice(dataStart, dataStart + size));
    offset = dataStart + size;
  }
  assert.equal(view.getUint32(offset, true), 0x02014b50);
  return entries;
}

function lessonWithCalculator(): LessonDocument {
  return structuredClone(starterLessonDocument);
}

function publishableLessonWithCalculator(): LessonDocument {
  const document = lessonWithCalculator();
  for (const asset of document.assets) {
    asset.status = "ready";
    if (asset.kind === "image") {
      asset.url = "https://media.example.edu/gradient.png";
    } else {
      asset.url = "https://media.example.edu/gradient.mp4";
      asset.transcript = "The teacher calculates rise over run and confirms that the gradient is two.";
    }
  }
  return document;
}

test("packages index.html with only the referenced registered widget companion", async () => {
  const document = lessonWithCalculator();
  document.widgets.push({
    id: "widget-calculator-second-launcher",
    registryKey: "calculator",
    launchLabel: "Check a calculation",
  });
  const calls: Array<[string, string]> = [];
  const calculator = new Uint8Array(await readFile(new URL("../public/widgets/calculator.html", import.meta.url)));

  const lessonPackage = await createLessonWebPackage(document, {
    loadCompanionFile: async (source, packagePath) => {
      calls.push([source, packagePath]);
      return calculator;
    },
  });
  const entries = unzipStoredEntries(lessonPackage.bytes);
  const index = decoder.decode(entries.get("index.html"));

  assert.equal(lessonPackage.filename, "gradient-and-change.zip");
  assert.equal(lessonWebPackageDownloadName(document), lessonPackage.filename);
  assert.equal(lessonPackage.mimeType, "application/zip");
  assert.equal(lessonPackage.publicationStatus, "draft");
  assert.deepEqual(lessonPackage.files, [
    "index.html",
    "widgets/calculator.html",
    LESSON_WEB_PACKAGE_MANIFEST_FILE,
  ]);
  assert.deepEqual([...entries.keys()], lessonPackage.files);
  assert.deepEqual(calls, [["./widgets/calculator.html", "widgets/calculator.html"]]);
  assert.deepEqual(entries.get("widgets/calculator.html"), calculator);
  assert.match(decoder.decode(entries.get("widgets/calculator.html")), /<title>Calculator<\/title>/);
  assert.match(decoder.decode(entries.get("widgets/calculator.html")), /blockwise:close-widget/);
  assert.match(index, /class="widget-chip-tray"/);
  assert.match(index, /data-widget-launch/g);
  assert.match(index, /Check a calculation/);
  assert.match(index, /src="\.\/widgets\/calculator\.html"/);
  assert.match(index, /sandbox="allow-scripts"/);
  assert.match(index, /frame-src &#39;self&#39;/);
  assert.match(index, /ResizeObserver/);
  assert.match(index, /requestAnimationFrame/);
  assert.match(index, /blockwise:close-widget/);
  assert.match(index, /Shift\+Esc closes/);
  const exportedStyle = index.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
  const exportedScript = index.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
  assert.ok(index.includes(`sha256-${createHash("sha256").update(exportedStyle).digest("base64")}`));
  assert.ok(index.includes(`sha256-${createHash("sha256").update(exportedScript).digest("base64")}`));
  assert.equal(lessonPackage.warnings.some((warning) => warning.includes("Widget companion")), false);
  assert.deepEqual(JSON.parse(decoder.decode(entries.get(LESSON_WEB_PACKAGE_MANIFEST_FILE))), {
    format: LESSON_WEB_PACKAGE_FORMAT,
    version: LESSON_WEB_PACKAGE_VERSION,
    status: "draft",
    entryPoint: "index.html",
    payloadFiles: ["index.html", "widgets/calculator.html"],
  });
});

test("marks a package ready only when publication status is requested explicitly", async () => {
  const lessonPackage = await createLessonWebPackage(publishableLessonWithCalculator(), {
    loadCompanionFile: async () => "calculator",
    publicationStatus: "ready",
  });
  const entries = unzipStoredEntries(lessonPackage.bytes);
  const manifest = JSON.parse(decoder.decode(entries.get(LESSON_WEB_PACKAGE_MANIFEST_FILE)));

  assert.equal(manifest.status, "ready");
  assert.equal(lessonPackage.publicationStatus, "ready");
  assert.deepEqual(manifest.payloadFiles, ["index.html", "widgets/calculator.html"]);
});

test("refuses to stamp an unfinished lesson package ready", async () => {
  await assert.rejects(
    createLessonWebPackage(lessonWithCalculator(), {
      loadCompanionFile: async () => "calculator",
      publicationStatus: "ready",
    }),
    /cannot be marked ready while 1 publishing issue remains/,
  );
});

test("creates deterministic ZIP bytes and keeps the single-file companion warning explicit", async () => {
  const document = lessonWithCalculator();
  const loader = async () => new TextEncoder().encode("calculator");
  const first = await createLessonWebPackage(document, { loadCompanionFile: loader });
  const second = await createLessonWebPackage(document, { loadCompanionFile: loader });
  const singleFile = createLessonHtmlExport(document);

  assert.deepEqual(first.bytes, second.bytes);
  assert.ok(singleFile.warnings.some((warning) => warning.includes("Widget companion")));
  assert.doesNotMatch(singleFile.html, /<aside class="learner-widget-layer"/);
  assert.doesNotMatch(singleFile.html, /<iframe src="\.\/widgets\/calculator\.html"/);
  assert.doesNotMatch(singleFile.html, /ResizeObserver/);
  assert.doesNotMatch(singleFile.html, /frame-src &#39;self&#39;/);
  assert.equal(first.warnings.some((warning) => warning.includes("Widget companion")), false);
});

test("omits unknown widgets safely while preserving a publish warning", async () => {
  const document = lessonWithCalculator();
  document.widgets = [{ id: "unknown-widget", registryKey: "not-installed", launchLabel: "Mystery" }];
  let loaderCalled = false;
  const lessonPackage = await createLessonWebPackage(document, {
    loadCompanionFile: async () => {
      loaderCalled = true;
      return "unreachable";
    },
  });
  const entries = unzipStoredEntries(lessonPackage.bytes);
  const index = decoder.decode(entries.get("index.html"));

  assert.equal(loaderCalled, false);
  assert.deepEqual(lessonPackage.files, ["index.html", LESSON_WEB_PACKAGE_MANIFEST_FILE]);
  assert.doesNotMatch(index, /<aside class="learner-widget-layer"/);
  assert.doesNotMatch(index, /frame-src &#39;self&#39;/);
  assert.ok(lessonPackage.warnings.some((warning) => warning.includes("not registered")));
});

test("treats inherited object property names as unknown widget keys", async () => {
  for (const registryKey of ["constructor", "toString", "__proto__"]) {
    const document = lessonWithCalculator();
    document.widgets = [{ id: `unsafe-${registryKey}`, registryKey, launchLabel: "Unknown tool" }];
    const lessonPackage = await createLessonWebPackage(document, {
      loadCompanionFile: async () => { throw new Error("unknown widgets must not load"); },
    });

    assert.equal(lessonPackage.publicationStatus, "draft");
    assert.ok(lessonPackage.warnings.some((warning) => warning.includes("not registered")));
  }
});

test("fails closed when a required companion cannot be loaded", async () => {
  await assert.rejects(
    createLessonWebPackage(lessonWithCalculator(), {
      loadCompanionFile: async (_source, packagePath) => {
        throw new Error(`Missing ${packagePath}`);
      },
    }),
    /Missing widgets\/calculator\.html/,
  );
});

test("fails closed when a required companion is empty", async () => {
  await assert.rejects(
    createLessonWebPackage(lessonWithCalculator(), {
      loadCompanionFile: async () => new Uint8Array(),
    }),
    /Required companion file is empty: widgets\/calculator\.html/,
  );
});

test("rejects unsafe or duplicate ZIP entry paths", () => {
  const bytes = new Uint8Array([1, 2, 3]);
  assert.throws(() => createStoredZip([{ path: "../index.html", bytes }]), /Unsafe/);
  assert.throws(() => createStoredZip([
    { path: "index.html", bytes },
    { path: "index.html", bytes },
  ]), /Duplicate/);
});

test("writes standards-compatible CRC-32 metadata", () => {
  const zip = createStoredZip([{
    path: "check.txt",
    bytes: new TextEncoder().encode("123456789"),
  }]);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  assert.equal(view.getUint32(14, true), 0xcbf43926);
  assert.equal(decoder.decode(unzipStoredEntries(zip).get("check.txt")), "123456789");
});
