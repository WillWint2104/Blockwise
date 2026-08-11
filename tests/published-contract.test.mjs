import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const repositoryRoot = path.resolve(import.meta.dirname, "..");
const validator = path.join(repositoryRoot, "scripts", "validate-published.mjs");

const fixtureStyle = "body{color:#123}";
const fixtureScript = 'document.documentElement.dataset.ready="true";';
const fixtureHash = (value) => createHash("sha256").update(value).digest("base64");
const fixtureCsp = `default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'sha256-${fixtureHash(fixtureScript)}'; script-src-attr 'none'; style-src 'sha256-${fixtureHash(fixtureStyle)}'; style-src-attr 'none'; img-src 'none'; media-src 'none'; frame-src 'none'; connect-src 'none'; font-src 'none'; form-action 'none'`;
const validLessonHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${fixtureCsp}">
<meta name="generator" content="Blockwise 1.1">
<title>Test lesson</title>
<style>${fixtureStyle}</style>
</head>
<body><main>Safe learner export</main><script>${fixtureScript}</script></body>
</html>`;

async function createFixture(html = validLessonHtml) {
  const root = await mkdtemp(path.join(os.tmpdir(), "blockwise-published-"));
  const published = path.join(root, "published");
  const lesson = path.join(published, "lessons", "test-lesson");
  await mkdir(lesson, { recursive: true });
  await writeFile(path.join(published, "index.html"), "<!doctype html><title>Lessons</title>");
  await writeFile(path.join(lesson, "index.html"), html);
  await writeFile(path.join(lesson, "blockwise-package.json"), `${JSON.stringify({
    format: "blockwise-web-lesson",
    version: 1,
    status: "ready",
    entryPoint: "index.html",
    payloadFiles: ["index.html"],
  }, null, 2)}\n`);
  return { root, published, lesson };
}

function runValidator(root, ...arguments_) {
  return spawnSync(process.execPath, [validator, "--root", root, ...arguments_], {
    cwd: repositoryRoot,
    encoding: "utf8",
  });
}

test("accepts a recognised Blockwise learner export", async () => {
  const fixture = await createFixture();
  try {
    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /1 lesson, 3 files/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("rejects an HTML file that is not a Blockwise learner export", async () => {
  const fixture = await createFixture("<!doctype html><title>Unknown page</title>");
  try {
    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not a recognised Blockwise learner export/);
    assert.match(result.stderr, /Content Security Policy is missing/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("rejects root-relative project Pages links", async () => {
  const fixture = await createFixture(validLessonHtml.replace("</body>", '<img src="/asset.png" alt="">\n</body>'));
  try {
    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /root-relative links break on project GitHub Pages/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("rejects a relaxed or mismatched Content Security Policy", async () => {
  const fixture = await createFixture(validLessonHtml.replace(fixtureCsp, "default-src *; script-src 'unsafe-inline'; style-src 'unsafe-inline'"));
  try {
    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Content Security Policy is incomplete, relaxed, or does not match its inline code/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("rejects broad or invalid dynamic Content Security Policy sources", async () => {
  const relaxedPolicies = [
    fixtureCsp.replace("img-src 'none'", "img-src *"),
    fixtureCsp.replace("media-src 'none'", "media-src https:"),
    fixtureCsp.replace("frame-src 'none'", "frame-src data:"),
    fixtureCsp.replace("frame-src 'none'", "frame-src https://*.example.com"),
    fixtureCsp.replace("img-src 'none'", "img-src 'none' data:"),
  ];

  for (const policy of relaxedPolicies) {
    const fixture = await createFixture(validLessonHtml.replace(fixtureCsp, policy));
    try {
      const result = runValidator(fixture.published, "--require-lesson");
      assert.equal(result.status, 1, `Unexpectedly accepted policy: ${policy}`);
      assert.match(result.stderr, /Content Security Policy is incomplete, relaxed, or does not match its inline code/);
    } finally {
      await rm(fixture.root, { recursive: true, force: true });
    }
  }
});

test("accepts only the dynamic source forms emitted by Blockwise", async () => {
  const strictDynamicCsp = fixtureCsp
    .replace("img-src 'none'", "img-src data: https://images.example.com")
    .replace("media-src 'none'", "media-src https://media.example.com:8443")
    .replace("frame-src 'none'", "frame-src 'self' https://activities.example.com");
  const fixture = await createFixture(validLessonHtml.replace(fixtureCsp, strictDynamicCsp));
  try {
    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 0, result.stderr);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("rejects a draft package even when its learner files are otherwise valid", async () => {
  const fixture = await createFixture();
  try {
    const manifestPath = path.join(fixture.lesson, "blockwise-package.json");
    const draftManifest = {
      format: "blockwise-web-lesson",
      version: 1,
      status: "draft",
      entryPoint: "index.html",
      payloadFiles: ["index.html"],
    };
    await writeFile(manifestPath, `${JSON.stringify(draftManifest, null, 2)}\n`);

    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /publication status must be ready; draft packages cannot be published/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("rejects an unexpected lesson payload file not declared by the package manifest", async () => {
  const fixture = await createFixture();
  try {
    await writeFile(path.join(fixture.lesson, "unexpected.txt"), "not declared");

    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /payloadFiles must exactly match the packaged lesson files/);
    assert.match(result.stderr, /unexpected\.txt/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("rejects unknown top-level published paths and hidden directories", async () => {
  const fixture = await createFixture();
  try {
    await writeFile(path.join(fixture.published, "preview.html"), "<!doctype html>");
    const hiddenDirectory = path.join(fixture.lesson, ".private");
    await mkdir(hiddenDirectory);
    await writeFile(path.join(hiddenDirectory, "notes.txt"), "private");

    const result = runValidator(fixture.published, "--require-lesson");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /preview\.html: unexpected top-level published path/);
    assert.match(result.stderr, /hidden directories cannot be published/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});
