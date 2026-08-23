import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import {
  duplicateBlockAfter,
  insertBlocksAtBoundary,
  moveBlockByDirection,
  removeBlocksFromLesson,
  removeSectionContents,
  resolveBlockInsertionBoundary,
  type BlockInsertionBoundary,
} from "../app/lesson-composition-state";
import { createDefaultBlock } from "../app/block-registry";
import {
  createDefaultLessonSection,
  starterLessonDocument,
  type AssetIntent,
  type ImageBlock,
  type LessonBlock,
  type LessonDocument,
} from "../app/lesson-document";
import { addLessonSection, assignBlockToSection } from "../app/lesson-section-state";

const copyLesson = (): LessonDocument => structuredClone(starterLessonDocument);

function blockSection(document: LessonDocument, sectionId: string) {
  const section = document.sections.find((candidate) => candidate.id === sectionId);
  assert.ok(section?.type === "content" || section?.type === "practice" || section?.type === "recap");
  return section;
}

function addBlockSection(
  document: LessonDocument,
  type: "practice" | "recap",
  id: string,
): LessonDocument {
  return addLessonSection(document, createDefaultLessonSection(type, id));
}

test("stable boundaries insert a complete pattern in authored order across block sections", () => {
  let document = copyLesson();
  document = addBlockSection(document, "practice", "section-practice-composition");
  document = addBlockSection(document, "recap", "section-recap-composition");

  for (const sectionId of ["section-content", "section-practice-composition", "section-recap-composition"]) {
    const section = blockSection(document, sectionId);
    const existingFirst = section.blockIds[0];
    const blocks = [
      createDefaultBlock("text", { id: `block-text-${sectionId}` }),
      createDefaultBlock("callout", { id: `block-callout-${sectionId}` }),
      createDefaultBlock("question", { id: `block-question-${sectionId}` }),
    ] as const;
    const boundary: BlockInsertionBoundary = existingFirst
      ? { sectionId, beforeBlockId: existingFirst }
      : { sectionId };
    const inserted = insertBlocksAtBoundary(document, boundary, blocks);
    assert.equal(inserted.ok, true);
    if (!inserted.ok) continue;
    document = inserted.document;
    assert.deepEqual(
      blockSection(document, sectionId).blockIds.slice(0, 3),
      blocks.map((block) => block.id),
    );
    assert.deepEqual(inserted.insertedBlockIds, blocks.map((block) => block.id));
    assert.equal(inserted.boundary.afterBlockId, blocks[2].id);
  }
});

test("a boundary survives one deleted anchor and fails rather than guessing when both anchors vanish", () => {
  const document = copyLesson();
  const content = blockSection(document, "section-content");
  const [leftId, rightId] = content.blockIds;
  assert.ok(leftId && rightId);
  const requested = { sectionId: content.id, afterBlockId: leftId, beforeBlockId: rightId };

  const withoutRight = removeBlocksFromLesson(document, [rightId]);
  assert.equal(withoutRight.ok, true);
  if (!withoutRight.ok) return;
  const replacement = createDefaultBlock("text", { id: "block-stable-boundary" });
  const inserted = insertBlocksAtBoundary(withoutRight.document, requested, [replacement]);
  assert.equal(inserted.ok, true);
  if (!inserted.ok) return;
  const ids = blockSection(inserted.document, content.id).blockIds;
  assert.equal(ids.indexOf(replacement.id), ids.indexOf(leftId) + 1);

  const withoutEither = removeBlocksFromLesson(withoutRight.document, [leftId]);
  assert.equal(withoutEither.ok, true);
  if (!withoutEither.ok) return;
  const missing = resolveBlockInsertionBoundary(withoutEither.document, requested);
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.code, "invalid-boundary");
});

test("pattern insertion preflights every block and never leaves a partial recap pattern", () => {
  const original = addBlockSection(copyLesson(), "recap", "section-recap-atomic");
  const text = createDefaultBlock("text", { id: "block-atomic-text" });
  const video = createDefaultBlock("video", { id: "block-atomic-video" });
  const videoAsset: AssetIntent = {
    id: video.assetId,
    kind: "video",
    status: "placeholder",
    purpose: "Explain a worked step.",
    description: "Draft video.",
    aspectRatio: "16:9",
    transcriptRequired: true,
    transcript: "",
  };

  const result = insertBlocksAtBoundary(
    original,
    { sectionId: "section-recap-atomic" },
    [text, video],
    [videoAsset],
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, "section-rejects-blocks");
  assert.strictEqual(result.document, original);
  assert.equal(result.document.blocks.some((block) => block.id === text.id), false);
  assert.equal(result.document.assets.some((asset) => asset.id === videoAsset.id), false);
  assert.deepEqual(blockSection(result.document, "section-recap-atomic").blockIds, []);
});

test("duplicate-after uses current persisted order, deep copies media, and remaps self targets", () => {
  const document = copyLesson();
  const source = document.blocks.find((block): block is ImageBlock => block.kind === "image");
  assert.ok(source);
  const section = document.sections.find((candidate) => candidate.blockIds.includes(source.id));
  assert.ok(section?.type === "content" || section?.type === "practice" || section?.type === "recap");
  const externalTargetId = section.blockIds.find((id) => id !== source.id);
  assert.ok(externalTargetId);
  source.interactions = [
    {
      id: "source-self-focus",
      trigger: "click",
      action: "focus",
      label: "Focus this image",
      targetId: source.id,
    },
    {
      id: "source-external-modal",
      trigger: "click",
      action: "open-modal",
      label: "Open explanation",
      targetId: externalTargetId,
    },
  ];
  const sourceAsset = document.assets.find((asset) => asset.id === source.assetId);
  assert.ok(sourceAsset);

  const result = duplicateBlockAfter(document, section.id, source.id, {
    blockId: "block-image-copy",
    assetId: "asset-image-copy",
    interactionIds: ["copy-self-focus", "copy-external-modal"],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const nextSection = blockSection(result.document, section.id);
  const sourceIndex = nextSection.blockIds.indexOf(source.id);
  assert.equal(nextSection.blockIds[sourceIndex + 1], "block-image-copy");

  const copy = result.document.blocks.find((block) => block.id === "block-image-copy");
  assert.ok(copy?.kind === "image");
  assert.notStrictEqual(copy, source);
  assert.equal(copy.assetId, "asset-image-copy");
  assert.deepEqual(copy.interactions?.map((interaction) => interaction.id), [
    "copy-self-focus",
    "copy-external-modal",
  ]);
  assert.equal(copy.interactions?.[0]?.targetId, copy.id);
  assert.equal(copy.interactions?.[1]?.targetId, externalTargetId);
  assert.equal(source.interactions[0].targetId, source.id, "the source remains untouched");

  const copiedAsset = result.document.assets.find((asset) => asset.id === "asset-image-copy");
  assert.ok(copiedAsset);
  assert.notStrictEqual(copiedAsset, sourceAsset);
  assert.deepEqual({ ...copiedAsset, id: sourceAsset.id }, sourceAsset);
});

test("duplicating an embedded image fails before exceeding the portable-image budget", () => {
  const document = copyLesson();
  const image = document.blocks.find((block): block is ImageBlock => block.kind === "image");
  assert.ok(image);
  const section = document.sections.find((candidate) => candidate.blockIds.includes(image.id));
  assert.ok(section);
  const asset = document.assets.find((candidate) => candidate.id === image.assetId);
  assert.ok(asset?.kind === "image");

  const bytes = Buffer.alloc(1_500_000);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  asset.url = `data:image/png;base64,${bytes.toString("base64")}`;
  asset.fileName = "large-source.png";

  const result = duplicateBlockAfter(document, section.id, image.id, {
    blockId: "block-image-over-budget",
    assetId: "asset-image-over-budget",
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, "embedded-image-budget");
  assert.strictEqual(result.document, document);
  assert.equal(document.blocks.some((block) => block.id === "block-image-over-budget"), false);
  assert.equal(document.assets.some((candidate) => candidate.id === "asset-image-over-budget"), false);
});

test("block removal updates every membership and target while preserving unrelated orphan assets", () => {
  let document = addBlockSection(copyLesson(), "practice", "section-practice-removal");
  const removed = document.blocks.find((block): block is ImageBlock => block.kind === "image");
  assert.ok(removed);
  const dependent = document.blocks.find((block) => block.kind === "question");
  assert.ok(dependent);
  document = assignBlockToSection(document, dependent.id, "section-practice-removal", 0);
  dependent.interactions = [{
    id: "dependent-modal",
    trigger: "click",
    action: "open-modal",
    label: "Open image",
    targetId: removed.id,
  }];
  const unrelatedOrphan: AssetIntent = {
    id: "asset-unassigned-library-item",
    kind: "image",
    status: "placeholder",
    purpose: "Saved for later.",
    description: "Not attached to a block.",
    aspectRatio: "1:1",
    altTextDraft: "Draft alternative text.",
  };
  document.assets.push(unrelatedOrphan);
  const unassignedImage = createDefaultBlock("image", { id: "block-unassigned-image" });
  const unassignedAsset: AssetIntent = {
    id: unassignedImage.assetId,
    kind: "image",
    status: "placeholder",
    purpose: "Plan a later visual.",
    description: "Owned by an unassigned draft block.",
    aspectRatio: "16:9",
    altTextDraft: "Draft alternative text.",
  };
  document.blocks.push(unassignedImage);
  document.assets.push(unassignedAsset);
  const removedAssetId = removed.assetId;

  const result = removeBlocksFromLesson(document, [removed.id]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.removedBlockIds, [removed.id]);
  assert.equal(result.document.blocks.some((block) => block.id === removed.id), false);
  assert.equal(result.document.sections.some((section) => section.blockIds.includes(removed.id)), false);
  assert.equal(
    result.document.blocks.find((block) => block.id === dependent.id)?.interactions?.[0]?.targetId,
    undefined,
  );
  assert.equal(result.document.assets.some((asset) => asset.id === removedAssetId), false);
  assert.equal(result.document.assets.some((asset) => asset.id === unrelatedOrphan.id), true);
  assert.equal(result.document.blocks.some((block) => block.id === unassignedImage.id), true);
  assert.equal(result.document.assets.some((asset) => asset.id === unassignedAsset.id), true);
});

test("removing one media block retains an asset still referenced by another block", () => {
  const document = copyLesson();
  const source = document.blocks.find((block): block is ImageBlock => block.kind === "image");
  assert.ok(source);
  const section = document.sections.find((candidate) => candidate.blockIds.includes(source.id));
  assert.ok(section?.type === "content");
  const shared = structuredClone(source);
  shared.id = "block-image-shared-asset";
  document.blocks.push(shared);
  section.blockIds.push(shared.id);

  const result = removeBlocksFromLesson(document, [source.id]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.document.assets.some((asset) => asset.id === source.assetId), true);
  assert.equal(result.document.blocks.some((block) => block.id === shared.id), true);
});

test("removing section contents clears cross-section targets and leaves an empty persisted page", () => {
  let document = addBlockSection(copyLesson(), "practice", "section-practice-clear");
  const content = blockSection(document, "section-content");
  const removedIds = [...content.blockIds];
  const dependent = createDefaultBlock("text", { id: "block-retained-dependent" });
  dependent.interactions = [{
    id: "focus-removed-content",
    trigger: "click",
    action: "focus",
    label: "Focus explanation",
    targetId: removedIds[0],
  }];
  document.blocks.push(dependent);
  document = assignBlockToSection(document, dependent.id, "section-practice-clear", 0);

  const result = removeSectionContents(document, content.id);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.removedBlockIds, removedIds);
  assert.deepEqual(blockSection(result.document, content.id).blockIds, []);
  assert.equal(result.document.blocks.some((block) => removedIds.includes(block.id)), false);
  assert.equal(
    result.document.blocks.find((block) => block.id === dependent.id)?.interactions?.[0]?.targetId,
    undefined,
  );
});

test("directional moves resolve the current section order on every command", () => {
  const original = copyLesson();
  const content = blockSection(original, "section-content");
  const originalIds = [...content.blockIds];
  const movingId = originalIds.at(-1);
  assert.ok(movingId);

  const first = moveBlockByDirection(original, content.id, movingId, "up");
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const second = moveBlockByDirection(first.document, content.id, movingId, "up");
  assert.equal(second.ok, true);
  if (!second.ok) return;
  const ids = blockSection(second.document, content.id).blockIds;
  assert.equal(ids.indexOf(movingId), originalIds.length - 3);
  assert.deepEqual(original.sections.find((section) => section.id === content.id)?.blockIds, originalIds);

  const atTop = ids[0];
  const noMove = moveBlockByDirection(second.document, content.id, atTop, "up");
  assert.equal(noMove.ok, true);
  if (noMove.ok) {
    assert.equal(noMove.moved, false);
    assert.strictEqual(noMove.document, second.document);
  }
});

test("duplicate interaction IDs derive deterministically from the injected block identity", () => {
  const document = copyLesson();
  const source = document.blocks[0] as LessonBlock;
  const section = document.sections.find((candidate) => candidate.blockIds.includes(source.id));
  assert.ok(section);
  source.interactions = [
    { id: "source-one", trigger: "click", action: "focus", label: "Focus" },
    { id: "source-two", trigger: "click", action: "open-link", label: "Source", url: "https://example.com" },
  ];

  const result = duplicateBlockAfter(document, section.id, source.id, {
    blockId: "block-deterministic-copy",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(
    result.document.blocks.find((block) => block.id === "block-deterministic-copy")?.interactions?.map((interaction) => interaction.id),
    ["block-deterministic-copy-interaction-1", "block-deterministic-copy-interaction-2"],
  );
});
