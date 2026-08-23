import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { BlockMedia } from "../app/block-media";
import { BlockInspector } from "../app/block-settings-panel";
import { ImageAttachmentControl } from "../app/image-attachment-control";
import { getMediaAspectRatioPresentation } from "../app/block-presentation";
import {
  MAX_IMAGE_UPLOAD_BYTES,
  SUPPORTED_IMAGE_UPLOAD_TYPES,
  applyAssetSource,
  applyImageUpload,
  normalizeOptionalHttpsUrl,
  prepareImageUpload,
  validateImageUploadCandidate,
} from "../app/media-authoring";
import {
  MAX_EMBEDDED_IMAGE_BYTES,
  isEmbeddedImageSource,
  isSafeImageSource,
  normalizeOptionalImageSource,
} from "../app/image-source";
import type {
  AssetIntent,
  IframeBlock,
  ImageBlock,
  VideoBlock,
} from "../app/lesson-document";
import {
  BLOCK_SCHEMA_VERSION,
  starterLessonDocument,
  validateLessonDocument,
} from "../app/lesson-document";

const EMBEDDED_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlS8AAAAASUVORK5CYII=";

const imageBlock: ImageBlock = {
  id: "image-test",
  kind: "image",
  version: BLOCK_SCHEMA_VERSION,
  variant: "figure",
  title: "A labelled graph",
  body: "Study the rise and run.",
  assetId: "asset-image-test",
};

const videoBlock: VideoBlock = {
  id: "video-test",
  kind: "video",
  version: BLOCK_SCHEMA_VERSION,
  variant: "explainer",
  title: "Worked example",
  body: "Watch the calculation.",
  assetId: "asset-video-test",
  caption: "Calculating gradient from two points",
};

const iframeBlock: IframeBlock = {
  id: "iframe-test",
  kind: "iframe",
  version: BLOCK_SCHEMA_VERSION,
  variant: "activity",
  title: "Explore the graph",
  body: "Use the embedded graphing activity.",
  accessibleTitle: "Interactive gradient graph",
  embedUrl: "https://example.com/activity",
  fallbackUrl: "https://example.com/activity-accessible",
};

test("normalizes only credential-free HTTPS authoring sources", () => {
  assert.deepEqual(normalizeOptionalHttpsUrl(""), { ok: true });
  assert.equal(normalizeOptionalHttpsUrl("http://example.com/media").ok, false);
  assert.equal(normalizeOptionalHttpsUrl("https://user:secret@example.com/media").ok, false);
  assert.deepEqual(
    normalizeOptionalHttpsUrl(" https://example.com/media.mp4 "),
    { ok: true, url: "https://example.com/media.mp4" },
  );
});

test("applying and clearing an asset source controls readiness without mutating its intent", () => {
  const asset: AssetIntent = {
    id: "asset-image-test",
    kind: "image",
    status: "placeholder",
    purpose: "Show a graph.",
    description: "A labelled line graph.",
    aspectRatio: "16:9",
    altTextDraft: "A line rises from left to right.",
  };
  const ready = applyAssetSource(asset, "https://example.com/graph.png");
  assert.equal(ready.ok, true);
  if (!ready.ok) return;
  assert.equal(ready.asset.status, "ready");
  assert.equal(ready.asset.url, "https://example.com/graph.png");
  assert.equal(ready.asset.purpose, asset.purpose);

  const cleared = applyAssetSource(ready.asset, "");
  assert.equal(cleared.ok, true);
  if (cleared.ok) {
    assert.equal(cleared.asset.status, "placeholder");
    assert.equal(cleared.asset.url, undefined);
  }
});

test("renders authored image, video transcript, and sandboxed iframe content", () => {
  const imageAsset: AssetIntent = {
    id: "asset-image-test",
    kind: "image",
    status: "ready",
    purpose: "Show a graph.",
    description: "A labelled graph.",
    aspectRatio: "16:9",
    altTextDraft: "A line graph with a rise of six and run of three.",
    url: "https://example.com/graph.png",
  };
  const videoAsset: AssetIntent = {
    id: "asset-video-test",
    kind: "video",
    status: "ready",
    purpose: "Model a worked example.",
    description: "Teacher explanation.",
    aspectRatio: "16:9",
    transcriptRequired: true,
    transcript: "First identify the two points. Then calculate rise over run.",
    url: "https://example.com/gradient.mp4",
  };

  const imageHtml = renderToStaticMarkup(<BlockMedia block={imageBlock} asset={imageAsset} mode="preview" />);
  assert.match(imageHtml, /<img/);
  assert.match(imageHtml, /alt="A line graph with a rise of six and run of three\."/);
  assert.match(imageHtml, /class="media-stage" data-media-ratio="16-9"/);

  const removedInlineMediaProps = {
    selected: true,
    onAttachImage: () => undefined,
    onRemoveImage: () => undefined,
  };
  const buildImageHtml = renderToStaticMarkup(<BlockMedia
    block={imageBlock}
    asset={imageAsset}
    mode="build"
    {...removedInlineMediaProps}
  />);
  assert.match(buildImageHtml, /<img/);
  assert.doesNotMatch(buildImageHtml, /image-attachment-control|data-image-drop-target|type="file"|Replace image|Choose image/);

  const imageInspectorHtml = renderToStaticMarkup(<BlockInspector
    block={imageBlock}
    asset={imageAsset}
    onUpdate={() => undefined}
    onUpdateAsset={() => undefined}
    onAttachImage={() => undefined}
    onRemoveImage={() => undefined}
    onClose={() => undefined}
  />);
  assert.match(imageInspectorHtml, /data-image-drop-target="true"/);
  assert.match(imageInspectorHtml, /type="file"/);
  assert.match(imageInspectorHtml, />Replace image<\/button>/);
  assert.match(imageInspectorHtml, />Remove<\/button>/);
  assert.match(imageInspectorHtml, /<span>Frame ratio<\/span>/);
  assert.match(imageInspectorHtml, /<option value="16:9" selected="">Widescreen · 16:9<\/option>/);

  const videoHtml = renderToStaticMarkup(<BlockMedia block={videoBlock} asset={videoAsset} mode="preview" />);
  assert.match(videoHtml, /<video/);
  assert.match(videoHtml, /controls=""/);
  assert.match(videoHtml, /aria-labelledby="video-test-caption"/);
  assert.match(videoHtml, /<figcaption id="video-test-caption">Calculating gradient from two points<\/figcaption>/);
  assert.match(videoHtml, /Read transcript/);
  assert.match(videoHtml, /First identify the two points/);

  const iframeHtml = renderToStaticMarkup(<BlockMedia block={iframeBlock} mode="preview" />);
  assert.match(iframeHtml, /<iframe/);
  assert.match(iframeHtml, /title="Interactive gradient graph"/);
  assert.match(iframeHtml, /sandbox="allow-forms allow-pointer-lock allow-presentation allow-scripts"/);
  assert.match(iframeHtml, /Open accessible fallback/);
});

test("preserves safe custom media ratios without inline styles", () => {
  const customAsset: AssetIntent = {
    id: "asset-image-test",
    kind: "image",
    status: "ready",
    purpose: "Show a wide comparison.",
    description: "Two graphs side by side.",
    aspectRatio: "2:1",
    altTextDraft: "Two line graphs shown side by side.",
    url: "https://example.com/wide-graph.png",
  };
  assert.deepEqual(getMediaAspectRatioPresentation("2:1"), {
    key: "custom",
    normalized: "2 / 1",
    width: 2,
    height: 1,
  });
  assert.equal(getMediaAspectRatioPresentation("not-a-ratio").key, "16-9");

  const html = renderToStaticMarkup(<BlockMedia block={imageBlock} asset={customAsset} mode="preview" />);
  assert.match(html, /class="media-stage" data-media-ratio="custom"/);
  assert.match(html, /class="media-ratio-spacer" viewBox="0 0 2 1" width="2" height="1"/);
  assert.doesNotMatch(html, /style=/);

  const inspectorHtml = renderToStaticMarkup(<BlockInspector
    block={imageBlock}
    asset={customAsset}
    onUpdate={() => undefined}
    onUpdateAsset={() => undefined}
    onAttachImage={() => undefined}
    onRemoveImage={() => undefined}
    onClose={() => undefined}
  />);
  assert.match(inspectorHtml, /<option value="2:1" disabled="" selected="">Custom · 2:1<\/option>/);
});
test("renderer refuses unsafe imported sources even when an asset claims to be ready", () => {
  const unsafeAsset: AssetIntent = {
    id: "asset-image-test",
    kind: "image",
    status: "ready",
    purpose: "Show a graph.",
    description: "A labelled graph.",
    aspectRatio: "16:9",
    altTextDraft: "A labelled graph.",
    url: "javascript:alert(1)",
  };

  const html = renderToStaticMarkup(<BlockMedia block={imageBlock} asset={unsafeAsset} mode="preview" />);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /Image placeholder/);
});

test("a ready hosted video needs real transcript content", () => {
  const document = structuredClone(starterLessonDocument);
  const video = document.assets.find((asset) => asset.kind === "video");
  assert.ok(video);
  video.status = "ready";
  video.url = "https://example.com/gradient.mp4";
  video.transcript = "";

  const missingTranscript = validateLessonDocument(document);
  assert.equal(missingTranscript.ok, false);
  if (!missingTranscript.ok) assert.ok(missingTranscript.errors.some((error) => error.includes("transcript is required")));

  video.transcript = "Identify the two points, then divide the rise by the run.";
  assert.equal(validateLessonDocument(document).ok, true);
});

test("build mode keeps hosted video and iframe controls inert", () => {
  const videoAsset: AssetIntent = {
    id: "asset-video-test",
    kind: "video",
    status: "ready",
    purpose: "Model a worked example.",
    description: "Teacher explanation.",
    aspectRatio: "16:9",
    transcriptRequired: true,
    transcript: "A reviewed transcript.",
    url: "https://example.com/gradient.mp4",
  };

  const videoHtml = renderToStaticMarkup(<BlockMedia block={videoBlock} asset={videoAsset} mode="build" />);
  assert.match(videoHtml, /tabindex="-1"/);
  assert.match(videoHtml, /aria-hidden="true"/);

  const iframeHtml = renderToStaticMarkup(<BlockMedia block={iframeBlock} mode="build" />);
  assert.match(iframeHtml, /Interactive in Preview/);
  assert.match(iframeHtml, /tabindex="-1"/);
  assert.match(iframeHtml, /aria-hidden="true"/);
});


test("prepares bounded image uploads and applies them without weakening hosted media rules", async () => {
  assert.deepEqual(SUPPORTED_IMAGE_UPLOAD_TYPES, ["image/png", "image/jpeg", "image/webp"]);
  assert.equal(MAX_IMAGE_UPLOAD_BYTES, 12_000_000);
  assert.equal(isEmbeddedImageSource(EMBEDDED_PNG), true);
  assert.equal(isSafeImageSource(EMBEDDED_PNG), true);
  assert.deepEqual(normalizeOptionalImageSource(EMBEDDED_PNG), { ok: true, url: EMBEDDED_PNG });
  assert.equal(normalizeOptionalImageSource("data:image/svg+xml;base64,PHN2Zz4=").ok, false);
  assert.equal(normalizeOptionalImageSource("data:image/png;base64,PHN2Zz4=").ok, false);

  const oversizedBytes = new Uint8Array(MAX_EMBEDDED_IMAGE_BYTES + 1);
  oversizedBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const oversizedSource = `data:image/png;base64,${Buffer.from(oversizedBytes).toString("base64")}`;
  assert.equal(isEmbeddedImageSource(oversizedSource), false);

  assert.equal(validateImageUploadCandidate({ name: "graph.svg", type: "image/svg+xml", size: 500 }).ok, false);
  assert.equal(validateImageUploadCandidate({ name: "graph.png", type: "image/png", size: MAX_IMAGE_UPLOAD_BYTES + 1 }).ok, false);

  const payload = Uint8Array.from(atob(EMBEDDED_PNG.split(",")[1]), (character) => character.charCodeAt(0));
  const file = {
    name: "gradient.png",
    type: "image/png",
    size: payload.byteLength,
    arrayBuffer: async () => payload.slice().buffer,
  } as unknown as File;
  const prepared = await prepareImageUpload(file);
  assert.equal(prepared.ok, true);
  if (!prepared.ok) return;
  assert.equal(prepared.upload.fileName, "gradient.png");
  assert.equal(prepared.upload.mimeType, "image/png");
  assert.equal(prepared.upload.byteLength, payload.byteLength);

  const asset: AssetIntent = {
    id: "asset-image-test",
    kind: "image",
    status: "placeholder",
    purpose: "Show a graph.",
    description: "A labelled line graph.",
    aspectRatio: "16:9",
    altTextDraft: "A line rises from left to right.",
  };
  const applied = applyImageUpload(asset, prepared.upload);
  assert.equal(applied.ok, true);
  if (!applied.ok) return;
  assert.equal(applied.asset.status, "ready");
  assert.equal(applied.asset.url, EMBEDDED_PNG);
  assert.equal(applied.asset.fileName, "gradient.png");

  const hosted = applyAssetSource(applied.asset, "https://example.com/replacement.png");
  assert.equal(hosted.ok, true);
  if (hosted.ok) assert.equal(hosted.asset.fileName, undefined);

  const videoAsset: AssetIntent = { ...asset, id: "video-test", kind: "video", transcriptRequired: true };
  assert.equal(applyImageUpload(videoAsset, prepared.upload).ok, false);
});
test("image attachment control exposes accessible picker, replace, remove, and drop affordances", () => {
  const empty = renderToStaticMarkup(
    <ImageAttachmentControl label="Attach an image" onAttach={() => undefined} />,
  );
  assert.match(empty, /data-image-drop-target="true"/);
  assert.match(empty, /type="file"/);
  assert.match(empty, /accept="image\/png,image\/jpeg,image\/webp"/);
  assert.match(empty, />Choose image<\/button>/);

  const attached = renderToStaticMarkup(
    <ImageAttachmentControl
      label="Attach an image"
      currentSource={EMBEDDED_PNG}
      currentFileName="gradient.png"
      onAttach={() => undefined}
      onRemove={() => undefined}
    />,
  );
  assert.match(attached, />Replace image<\/button>/);
  assert.match(attached, />Remove<\/button>/);
});
