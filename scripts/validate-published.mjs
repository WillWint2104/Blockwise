import { lstat, readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import process from "node:process";

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_BYTES = 500 * 1024 * 1024;
const LESSON_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PACKAGE_MANIFEST = "blockwise-package.json";
const PACKAGE_FORMAT = "blockwise-web-lesson";
const PACKAGE_VERSION = 1;
const ALLOWED_TOP_LEVEL_ENTRIES = new Set(["index.html", "landing.css", "lessons"]);
const ALLOWED_EXTENSIONS = new Set([
  ".avif",
  ".css",
  ".gif",
  ".html",
  ".ico",
  ".jpeg",
  ".jpg",
  ".js",
  ".json",
  ".m4a",
  ".mjs",
  ".mp3",
  ".mp4",
  ".ogg",
  ".otf",
  ".pdf",
  ".png",
  ".svg",
  ".ttf",
  ".txt",
  ".wav",
  ".webm",
  ".webmanifest",
  ".webp",
  ".woff",
  ".woff2",
  ".xml",
]);
const FORBIDDEN_FILENAMES = [
  /^\.env(?:\.|$)/i,
  /^id_(?:rsa|dsa|ecdsa|ed25519)(?:\.|$)/i,
  /\.(?:key|p12|pfx|pem)$/i,
];

function readArguments(argv) {
  let root = "published";
  let requireLesson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--require-lesson") {
      requireLesson = true;
      continue;
    }
    if (argument === "--root") {
      root = argv[index + 1] ?? "";
      index += 1;
      if (!root) throw new Error("--root requires a directory path.");
      continue;
    }
    throw new Error(`Unknown option: ${argument}`);
  }
  return { root: path.resolve(root), requireLesson };
}

function relativeName(root, value) {
  return path.relative(root, value).split(path.sep).join("/") || ".";
}

async function collectFiles(root, current, errors, files) {
  const entries = await readdir(current, { withFileTypes: true });
  for (const entry of entries) {
    const entryPath = path.join(current, entry.name);
    const displayPath = relativeName(root, entryPath);
    const stats = await lstat(entryPath);

    if (stats.isSymbolicLink()) {
      errors.push(`${displayPath}: symbolic links cannot be published.`);
      continue;
    }
    if (stats.isDirectory()) {
      if (entry.name.startsWith(".")) {
        errors.push(`${displayPath}: hidden directories cannot be published.`);
        continue;
      }
      await collectFiles(root, entryPath, errors, files);
      continue;
    }
    if (!stats.isFile()) {
      errors.push(`${displayPath}: only regular files and directories are allowed.`);
      continue;
    }

    if (/\.blockwise\.json$/i.test(entry.name)) {
      errors.push(`${displayPath}: editable Blockwise authoring copies cannot be published.`);
    }
    if (entry.name.startsWith(".") || FORBIDDEN_FILENAMES.some((pattern) => pattern.test(entry.name))) {
      errors.push(`${displayPath}: hidden files, credentials, and private keys cannot be published.`);
    }
    if (!ALLOWED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      errors.push(`${displayPath}: file type is not in the learner-bundle allowlist.`);
    }
    if (stats.size > MAX_FILE_BYTES) {
      errors.push(`${displayPath}: file is larger than the 50 MB repository publishing limit.`);
    }
    files.push({ path: entryPath, displayPath, size: stats.size });
  }
}

function safePayloadPath(value) {
  return typeof value === "string"
    && value.length > 0
    && !value.startsWith("/")
    && !value.includes("\\")
    && !value.includes("\0")
    && !value.includes(":")
    && value.split("/").every((segment) => segment && segment !== "." && segment !== "..");
}

function sameStringList(first, second) {
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

function inlineSha256(value) {
  return `'sha256-${createHash("sha256").update(value).digest("base64")}'`;
}

function isSpecificHttpsOrigin(value) {
  if (typeof value !== "string" || value.includes("*")) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && !url.username
      && !url.password
      && value === url.origin;
  } catch {
    return false;
  }
}

function dynamicSourcesMatch(values, allowedSpecialSources = new Set()) {
  if (!Array.isArray(values) || values.length === 0) return false;
  if (values.length === 1 && values[0] === "'none'") return true;
  if (values.includes("'none'") || new Set(values).size !== values.length) return false;
  return values.every((value) => allowedSpecialSources.has(value) || isSpecificHttpsOrigin(value));
}

function validateExportCsp(html, slug, errors) {
  const cspTag = html.match(/<meta\b[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i)?.[0];
  const encodedPolicy = cspTag?.match(/\bcontent=(["'])([\s\S]*?)\1/i)?.[2];
  if (!encodedPolicy) {
    errors.push(`lessons/${slug}/index.html: exported Content Security Policy is missing.`);
    return;
  }

  const policy = encodedPolicy
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, "&");
  const directives = new Map();
  let duplicateDirective = false;
  policy.split(";").map((part) => part.trim()).filter(Boolean).forEach((part) => {
    const [name, ...sources] = part.split(/\s+/);
    if (directives.has(name)) duplicateDirective = true;
    directives.set(name, sources);
  });

  const style = html.match(/<style>([\s\S]*?)<\/style>/i)?.[1];
  const script = html.match(/<script>([\s\S]*?)<\/script>/i)?.[1];
  const exactDirectives = new Map([
    ["default-src", ["'none'"]],
    ["base-uri", ["'none'"]],
    ["object-src", ["'none'"]],
    ["script-src-attr", ["'none'"]],
    ["style-src-attr", ["'none'"]],
    ["connect-src", ["'none'"]],
    ["font-src", ["'none'"]],
    ["form-action", ["'none'"]],
  ]);
  const exactDirectivesMatch = [...exactDirectives].every(([name, expected]) =>
    sameStringList(directives.get(name) ?? [], expected));
  const inlineHashesMatch = typeof style === "string"
    && typeof script === "string"
    && sameStringList(directives.get("style-src") ?? [], [inlineSha256(style)])
    && sameStringList(directives.get("script-src") ?? [], [inlineSha256(script)]);
  const dynamicDirectivesMatch = dynamicSourcesMatch(directives.get("img-src"), new Set(["data:"]))
    && dynamicSourcesMatch(directives.get("media-src"))
    && dynamicSourcesMatch(directives.get("frame-src"), new Set(["'self'"]));
  const expectedDirectiveNames = new Set([
    ...exactDirectives.keys(),
    "script-src",
    "style-src",
    "img-src",
    "media-src",
    "frame-src",
  ]);
  const directiveNamesMatch = directives.size === expectedDirectiveNames.size
    && [...directives.keys()].every((name) => expectedDirectiveNames.has(name));

  if (duplicateDirective || !directiveNamesMatch || !exactDirectivesMatch || !inlineHashesMatch || !dynamicDirectivesMatch) {
    errors.push(`lessons/${slug}/index.html: exported Content Security Policy is incomplete, relaxed, or does not match its inline code.`);
  }
}

async function validatePackageManifest(lessonDirectory, files, errors) {
  const slug = path.basename(lessonDirectory);
  const manifestPath = path.join(lessonDirectory, PACKAGE_MANIFEST);
  let manifestStats;
  try {
    manifestStats = await lstat(manifestPath);
  } catch {
    errors.push(`lessons/${slug}: missing ${PACKAGE_MANIFEST}. Export a complete Blockwise web package.`);
    return;
  }
  if (!manifestStats.isFile() || manifestStats.isSymbolicLink()) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: must be a regular file.`);
    return;
  }

  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: must contain valid JSON.`);
    return;
  }
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: must contain a JSON object.`);
    return;
  }

  const expectedKeys = ["entryPoint", "format", "payloadFiles", "status", "version"];
  const actualKeys = Object.keys(manifest).sort();
  if (!sameStringList(actualKeys, expectedKeys)) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: manifest fields must be exactly ${expectedKeys.join(", ")}.`);
  }
  if (manifest.format !== PACKAGE_FORMAT) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: unsupported package format.`);
  }
  if (manifest.version !== PACKAGE_VERSION) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: unsupported package version.`);
  }
  if (manifest.status !== "ready") {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: publication status must be ready; draft packages cannot be published.`);
  }
  if (manifest.entryPoint !== "index.html") {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: entryPoint must be index.html.`);
  }

  const payloadFiles = Array.isArray(manifest.payloadFiles) ? manifest.payloadFiles : null;
  if (!payloadFiles) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: payloadFiles must be an array.`);
    return;
  }
  if (payloadFiles.some((value) => !safePayloadPath(value))) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: payloadFiles contains an unsafe or invalid path.`);
    return;
  }
  if (new Set(payloadFiles).size !== payloadFiles.length) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: payloadFiles cannot contain duplicates.`);
  }
  if (!payloadFiles.includes(manifest.entryPoint)) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: entryPoint must be listed in payloadFiles.`);
  }
  if (payloadFiles.includes(PACKAGE_MANIFEST)) {
    errors.push(`lessons/${slug}/${PACKAGE_MANIFEST}: payloadFiles must exclude the manifest itself.`);
  }

  const lessonPrefix = `${path.resolve(lessonDirectory)}${path.sep}`;
  const actualPayloadFiles = files
    .filter((file) => path.resolve(file.path).startsWith(lessonPrefix))
    .map((file) => relativeName(lessonDirectory, file.path))
    .filter((file) => file !== PACKAGE_MANIFEST)
    .sort();
  const declaredPayloadFiles = [...payloadFiles].sort();
  if (!sameStringList(declaredPayloadFiles, actualPayloadFiles)) {
    errors.push(
      `lessons/${slug}/${PACKAGE_MANIFEST}: payloadFiles must exactly match the packaged lesson files `
      + `(expected ${actualPayloadFiles.join(", ") || "none"}; found ${declaredPayloadFiles.join(", ") || "none"}).`,
    );
  }
}

async function validateLessonDirectory(root, lessonDirectory, files, errors) {
  const slug = path.basename(lessonDirectory);
  if (!LESSON_SLUG.test(slug)) {
    errors.push(`lessons/${slug}: lesson folder names must be lowercase URL slugs such as linear-equations.`);
  }

  const entryPath = path.join(lessonDirectory, "index.html");
  let entryStats;
  try {
    entryStats = await lstat(entryPath);
  } catch {
    errors.push(`lessons/${slug}: missing index.html.`);
  }
  if (entryStats && (!entryStats.isFile() || entryStats.isSymbolicLink())) {
    errors.push(`lessons/${slug}/index.html: must be a regular file.`);
  }

  if (entryStats?.isFile() && !entryStats.isSymbolicLink()) {
    const html = await readFile(entryPath, "utf8");
    if (!/^\s*<!doctype html>/i.test(html)) {
      errors.push(`lessons/${slug}/index.html: missing an HTML doctype.`);
    }
    if (!/<meta\s+name=["']generator["']\s+content=["']Blockwise\s+[^"']+["']/i.test(html)) {
      errors.push(`lessons/${slug}/index.html: this is not a recognised Blockwise learner export.`);
    }
    validateExportCsp(html, slug, errors);
    if (/(?:href|src)\s*=\s*["']\/(?!\/)/i.test(html)) {
      errors.push(`lessons/${slug}/index.html: root-relative links break on project GitHub Pages; use relative or HTTPS links.`);
    }

    const relative = relativeName(root, entryPath);
    if (Buffer.byteLength(html, "utf8") !== entryStats.size) {
      errors.push(`${relative}: could not be read consistently.`);
    }
  }

  await validatePackageManifest(lessonDirectory, files, errors);
}

async function validate() {
  const { root, requireLesson } = readArguments(process.argv.slice(2));
  const errors = [];
  let rootStats;
  try {
    rootStats = await lstat(root);
  } catch {
    throw new Error(`Publishing directory does not exist: ${root}`);
  }
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) {
    throw new Error(`Publishing path must be a regular directory: ${root}`);
  }

  const rootEntries = await readdir(root, { withFileTypes: true });
  for (const entry of rootEntries) {
    if (!ALLOWED_TOP_LEVEL_ENTRIES.has(entry.name)) {
      errors.push(`${entry.name}: unexpected top-level published path.`);
    }
  }

  const rootIndex = path.join(root, "index.html");
  try {
    const indexStats = await lstat(rootIndex);
    if (!indexStats.isFile() || indexStats.isSymbolicLink()) errors.push("index.html: must be a regular file.");
  } catch {
    errors.push("index.html: a learner-site landing page is required.");
  }

  const lessonsRoot = path.join(root, "lessons");
  let lessonDirectories = [];
  try {
    const lessonsStats = await lstat(lessonsRoot);
    if (!lessonsStats.isDirectory() || lessonsStats.isSymbolicLink()) {
      errors.push("lessons: must be a regular directory.");
    } else {
      const entries = await readdir(lessonsRoot, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) {
          errors.push(`lessons/${entry.name}: only lesson directories are allowed directly inside lessons/.`);
          continue;
        }
        lessonDirectories.push(path.join(lessonsRoot, entry.name));
      }
    }
  } catch {
    // The directory is created with the first manually approved learner export.
  }

  if (requireLesson && lessonDirectories.length === 0) {
    errors.push("lessons: at least one exported lesson is required.");
  }

  const files = [];
  await collectFiles(root, root, errors, files);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    errors.push("published: total learner bundle is larger than the 500 MB repository publishing limit.");
  }

  await Promise.all(lessonDirectories.map((directory) => validateLessonDirectory(root, directory, files, errors)));

  if (errors.length) {
    console.error("Published learner bundle is not ready:\n");
    errors.forEach((error) => console.error(`- ${error}`));
    process.exitCode = 1;
    return;
  }

  const lessonWord = lessonDirectories.length === 1 ? "lesson" : "lessons";
  console.log(`Published learner bundle is valid: ${lessonDirectories.length} ${lessonWord}, ${files.length} files.`);
}

validate().catch((error) => {
  console.error(`Published learner bundle validation failed: ${error.message}`);
  process.exitCode = 1;
});
