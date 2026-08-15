import assert from "node:assert/strict";
import test from "node:test";
import type { BlockKind } from "../app/lesson-document";
import {
  BLOCK_LESSON_SECTION_TYPES,
  DESIGNED_LESSON_SECTION_TYPES,
  LESSON_SECTION_REGISTRY,
  LESSON_SECTION_TYPES,
  getAllowedBlockKinds,
  getLessonSectionDefinition,
  isBlockKindAllowedInSection,
  isLessonSectionType,
  sectionAcceptsBlocks,
} from "../app/lesson-section-registry";

const ALL_BLOCK_KINDS: readonly BlockKind[] = [
  "text",
  "callout",
  "image",
  "video",
  "iframe",
  "code",
  "button",
  "question",
];

test("the section registry covers each section type with presentation guidance", () => {
  assert.deepEqual(Object.keys(LESSON_SECTION_REGISTRY), LESSON_SECTION_TYPES);

  for (const type of LESSON_SECTION_TYPES) {
    const definition = getLessonSectionDefinition(type);
    assert.equal(definition.type, type);
    assert.ok(definition.label.length > 0);
    assert.ok(definition.purpose.length > 0);
    assert.ok(definition.defaultPresentation.length > 0);
  }
});

test("designed lesson sections never accept blocks", () => {
  assert.deepEqual(DESIGNED_LESSON_SECTION_TYPES, [
    "title",
    "outcomes",
    "transition",
    "completion",
  ]);

  for (const type of DESIGNED_LESSON_SECTION_TYPES) {
    assert.equal(sectionAcceptsBlocks(type), false);
    assert.deepEqual(getAllowedBlockKinds(type), []);
    for (const blockKind of ALL_BLOCK_KINDS) {
      assert.equal(isBlockKindAllowedInSection(type, blockKind), false);
    }
  }
});

test("teaching, practice, and recap are the block-authored section types", () => {
  assert.deepEqual(BLOCK_LESSON_SECTION_TYPES, [
    "content",
    "practice",
    "recap",
  ]);

  for (const type of BLOCK_LESSON_SECTION_TYPES) {
    assert.equal(sectionAcceptsBlocks(type), true);
    assert.ok(getAllowedBlockKinds(type).length > 0);
  }

  assert.deepEqual(getAllowedBlockKinds("content"), ALL_BLOCK_KINDS);
  assert.equal(isBlockKindAllowedInSection("practice", "question"), true);
  assert.equal(isBlockKindAllowedInSection("practice", "button"), true);
  assert.equal(isBlockKindAllowedInSection("practice", "video"), false);
  assert.equal(isBlockKindAllowedInSection("recap", "callout"), true);
  assert.equal(isBlockKindAllowedInSection("recap", "button"), true);
  assert.equal(isBlockKindAllowedInSection("recap", "iframe"), false);
});

test("section type guards accept only registered section roles", () => {
  for (const type of LESSON_SECTION_TYPES) {
    assert.equal(isLessonSectionType(type), true);
  }

  assert.equal(isLessonSectionType("title"), true);
  assert.equal(isLessonSectionType("hero"), false);
  assert.equal(isLessonSectionType("teaching"), false);
  assert.equal(isLessonSectionType("constructor"), false);
  assert.equal(isLessonSectionType(null), false);
});
