import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the Blockwise authoring shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Blockwise/);
  assert.match(html, /BLOCKWISE LESSON/);
  assert.match(html, /Gradient and change/);
  assert.match(html, /Restoring\.\.\./);
  assert.match(html, /Schema 1\.3/);
  assert.match(html, /AI lesson/);
  assert.match(html, /Ready to test in Preview/);
  assert.match(html, /aria-label="Undo"/);
  assert.match(html, /class="share-button" aria-haspopup="dialog" aria-expanded="false">Share<\/button>/);
  assert.match(html, /data-lesson-theme="corporate"/);
  assert.match(html, /--lesson-accent:#176[Bb]57/);
  assert.doesNotMatch(html, /Your site is taking shape|Building your site|react-loading-skeleton/i);
});

test("server-renders registered media, assessment, and widget surfaces", async () => {
  const response = await render();
  const html = await response.text();

  assert.match(html, /Image placeholder/);
  assert.match(html, /Video placeholder/);
  assert.match(html, /Quick check/);
  assert.match(html, /Calculator/);
});

test("the authoring widget tray clears the visible block inspector", async () => {
  const css = await readFile(new URL("../app/authoring-context.css", import.meta.url), "utf8");

  assert.match(css, /\.app-shell:has\(\.workspace\.build\.settings-visible\) \.widget-chip-tray\{right:316px\}/);
  assert.match(css, /@media\(max-width:1200px\) and \(min-width:851px\)\{\.app-shell:has\(\.workspace\.build\.settings-visible\) \.widget-chip-tray\{right:286px\}\}/);
  assert.match(css, /\.widget-chip-tray,\.app-shell:has\(\.workspace\.build\.settings-visible\) \.widget-chip-tray\{right:12px;bottom:12px\}/);
});
