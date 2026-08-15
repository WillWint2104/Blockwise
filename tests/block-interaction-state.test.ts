import assert from "node:assert/strict";
import test from "node:test";
import { removeBlockAndClearInteractionTargets } from "../app/block-interaction-state";
import { starterLessonDocument, validateLessonDocument, type LessonBlock } from "../app/lesson-document";
import { validateLessonDraft } from "../app/lesson-draft-validation";

test("target cleanup repairs interactions on every block kind", () => {
  const [text, target, question] = structuredClone(starterLessonDocument.blocks) as LessonBlock[];
  assert.ok(text && target && question);

  text.interactions = [{
    id: "interaction-text-modal",
    trigger: "click",
    action: "open-modal",
    label: "Open explanation",
    targetId: target.id,
  }];
  question.interactions = [{
    id: "interaction-question-focus",
    trigger: "click",
    action: "focus",
    label: "Focus explanation",
    targetId: target.id,
  }];

  const next = removeBlockAndClearInteractionTargets([text, target, question], target.id);

  assert.equal(next.length, 2);
  assert.equal(next[0]?.interactions?.[0]?.targetId, undefined);
  assert.equal(next[1]?.interactions?.[0]?.targetId, undefined);
  assert.equal(next[0]?.interactions?.[0]?.action, "open-modal");
  assert.equal(next[1]?.interactions?.[0]?.action, "focus");
});

test("target cleanup preserves unrelated interactions and source objects", () => {
  const blocks = structuredClone(starterLessonDocument.blocks) as LessonBlock[];
  const source = blocks[0];
  const removed = blocks[1];
  assert.ok(source && removed);
  source.interactions = [{
    id: "interaction-external-link",
    trigger: "click",
    action: "open-link",
    label: "Open syllabus",
    url: "https://example.com/syllabus",
  }];

  const next = removeBlockAndClearInteractionTargets(blocks, removed.id);

  assert.strictEqual(next[0], source);
  assert.deepEqual(next[0]?.interactions, source.interactions);
  assert.equal(blocks.length, starterLessonDocument.blocks.length);
});

test("draft and publication validation reject duplicate interaction IDs within a block", () => {
  const document = structuredClone(starterLessonDocument);
  const block = document.blocks[0];
  assert.ok(block);
  block.interactions = [
    { id: "duplicate-action", trigger: "click", action: "focus", label: "Focus this block" },
    { id: "duplicate-action", trigger: "click", action: "open-link", label: "Open source", url: "https://example.com" },
  ];

  const draft = validateLessonDraft(document);
  const publication = validateLessonDocument(document);

  assert.equal(draft.ok, false);
  assert.equal(publication.ok, false);
  if (!draft.ok) assert.ok(draft.errors.some((error) => error.includes("id must be unique within the block")));
  if (!publication.ok) assert.ok(publication.errors.some((error) => error.includes("id must be unique within the block")));
});
