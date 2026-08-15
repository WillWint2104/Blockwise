import assert from "node:assert/strict";
import test from "node:test";
import { validateLessonDraft } from "../app/lesson-draft-validation";
import {
  LESSON_SCHEMA_VERSION,
  PREVIOUS_LESSON_SCHEMA_VERSION,
  createDefaultLessonSection,
  migrateLessonDocument,
  starterLessonDocument,
  type LessonDocument,
  type LessonSection,
  validateLessonDocument,
} from "../app/lesson-document";
import {
  addLessonSection,
  assignBlockToSection,
  removeLessonSection,
  reorderLessonSection,
  reorderSectionBlock,
  unassignBlockFromSections,
} from "../app/lesson-section-state";
import {
  LESSON_SECTION_REGISTRY,
  LESSON_SECTION_TYPES,
} from "../app/lesson-section-registry";

const copyLesson = (): LessonDocument => structuredClone(starterLessonDocument);

test("migrates fixed 1.1 lessons into deterministic title, outcomes, and content sections", () => {
  const previous = copyLesson() as unknown as Record<string, unknown>;
  previous.schemaVersion = PREVIOUS_LESSON_SCHEMA_VERSION;
  delete previous.sections;
  previous.heroCover = {
    url: "https://cdn.example.com/gradient-cover.webp",
    focalPosition: "center-right",
  };
  previous.heroPresentation = {
    overlay: "strong",
    showPattern: false,
    showMotif: true,
  };

  const migration = migrateLessonDocument(previous);
  assert.equal(migration.ok, true);
  if (!migration.ok) return;
  assert.equal(migration.migratedFrom, PREVIOUS_LESSON_SCHEMA_VERSION);
  assert.equal(migration.document.schemaVersion, LESSON_SCHEMA_VERSION);
  const sections = migration.document.sections as LessonSection[];
  assert.deepEqual(sections.map((section) => [section.id, section.type]), [
    ["section-title", "title"],
    ["section-outcomes", "outcomes"],
    ["section-content", "content"],
  ]);
  const title = sections[0];
  assert.equal(title.type, "title");
  if (title.type === "title") {
    assert.deepEqual(title.presentation.cover, previous.heroCover);
    assert.equal(title.presentation.overlay, "strong");
    assert.equal(title.presentation.showPattern, false);
  }
  assert.deepEqual(
    sections[2].blockIds,
    (migration.document.blocks as Array<{ id: string }>).map((block) => block.id),
  );
  assert.equal("heroCover" in migration.document, false);
  assert.equal("heroPresentation" in migration.document, false);
  assert.equal("outcomesPresentation" in migration.document, false);
  assert.equal("contentPresentation" in migration.document, false);
  assert.equal(validateLessonDocument(previous).ok, true);
});

test("schema 1.0 upgrades questions before creating the section graph", () => {
  const legacy = copyLesson() as unknown as Record<string, unknown>;
  legacy.schemaVersion = "1.0";
  delete legacy.sections;
  const blocks = legacy.blocks as Array<Record<string, unknown>>;
  blocks.forEach((block) => {
    if (block.kind === "question") delete block.reviewStatus;
  });

  const migration = migrateLessonDocument(legacy);
  assert.equal(migration.ok, true);
  if (!migration.ok) return;
  const question = (migration.document.blocks as Array<Record<string, unknown>>)
    .find((block) => block.kind === "question");
  assert.equal(question?.reviewStatus, "reviewed");
  assert.deepEqual(
    (migration.document.sections as LessonSection[]).map((section) => section.type),
    ["title", "outcomes", "content"],
  );
});

test("the default section factory uses explicit stable ids and registry variants", () => {
  for (const type of LESSON_SECTION_TYPES) {
    const id = `section-${type}-stable`;
    const section = createDefaultLessonSection(type, id);
    assert.equal(section.id, id);
    assert.equal(section.type, type);
    assert.equal(section.title, LESSON_SECTION_REGISTRY[type].label);
    assert.equal(section.body, "");
    assert.equal(section.presentation.variant, LESSON_SECTION_REGISTRY[type].defaultPresentation);
    assert.deepEqual(section.blockIds, []);
  }
  assert.throws(() => createDefaultLessonSection("content", ""), /stable section id/);
});

test("publication validates section identity, roles, membership, and allowed block kinds", () => {
  assert.equal(validateLessonDocument(copyLesson()).ok, true);

  const duplicateId = copyLesson();
  duplicateId.sections[1].id = duplicateId.sections[0].id;
  const duplicateIdResult = validateLessonDocument(duplicateId);
  assert.equal(duplicateIdResult.ok, false);
  if (!duplicateIdResult.ok) assert.ok(duplicateIdResult.errors.some((error) => error.includes("sections[1].id must be unique")));

  const designedMembership = copyLesson();
  designedMembership.sections[0].blockIds = [designedMembership.blocks[0].id];
  const designedResult = validateLessonDraft(designedMembership);
  assert.equal(designedResult.ok, false);
  if (!designedResult.ok) assert.ok(designedResult.errors.some((error) => error.includes("theme-designed")));

  const missingReference = copyLesson();
  missingReference.sections[2].blockIds.push("block-missing");
  const missingResult = validateLessonDraft(missingReference);
  assert.equal(missingResult.ok, false);
  if (!missingResult.ok) assert.ok(missingResult.errors.some((error) => error.includes("existing block")));

  const duplicateMembership = copyLesson();
  const practice = createDefaultLessonSection("practice", "section-practice");
  practice.blockIds = [duplicateMembership.blocks.at(-1)!.id];
  duplicateMembership.sections.push(practice);
  const duplicateMembershipResult = validateLessonDraft(duplicateMembership);
  assert.equal(duplicateMembershipResult.ok, false);
  if (!duplicateMembershipResult.ok) assert.ok(duplicateMembershipResult.errors.some((error) => error.includes("duplicates block membership")));

  const disallowedKind = copyLesson();
  const recap = createDefaultLessonSection("recap", "section-recap");
  const videoId = disallowedKind.blocks.find((block) => block.kind === "video")!.id;
  disallowedKind.sections[2].blockIds = disallowedKind.sections[2].blockIds.filter((id) => id !== videoId);
  recap.blockIds = [videoId];
  disallowedKind.sections.push(recap);
  const disallowedResult = validateLessonDraft(disallowedKind);
  assert.equal(disallowedResult.ok, false);
  if (!disallowedResult.ok) assert.ok(disallowedResult.errors.some((error) => error.includes("not allowed in recap")));
});

test("drafts may be structurally incomplete while publication enforces page roles and exact membership", () => {
  const unassigned = copyLesson();
  const unassignedId = unassigned.sections[2].blockIds.pop()!;
  assert.equal(validateLessonDraft(unassigned).ok, true);
  const unassignedPublication = validateLessonDocument(unassigned);
  assert.equal(unassignedPublication.ok, false);
  if (!unassignedPublication.ok) assert.ok(unassignedPublication.errors.some((error) => error.includes(`blocks.${unassignedId}`)));

  const missingTitle = copyLesson();
  missingTitle.sections.shift();
  assert.equal(validateLessonDraft(missingTitle).ok, true);
  const missingTitlePublication = validateLessonDocument(missingTitle);
  assert.equal(missingTitlePublication.ok, false);
  if (!missingTitlePublication.ok) {
    assert.ok(missingTitlePublication.errors.some((error) => error.includes("sections[0]")));
    assert.ok(missingTitlePublication.errors.some((error) => error.includes("exactly one title")));
  }

  const completion = createDefaultLessonSection("completion", "section-completion");
  completion.body = "You have completed the lesson.";
  const withCompletion = addLessonSection(copyLesson(), completion);
  assert.equal(validateLessonDocument(withCompletion).ok, true);

  const misplacedCompletion = reorderLessonSection(withCompletion, completion.id, 1);
  const misplacedResult = validateLessonDocument(misplacedCompletion);
  assert.equal(misplacedResult.ok, false);
  if (!misplacedResult.ok) assert.ok(misplacedResult.errors.some((error) => error.includes("completion section must be last")));

  const blankCompletion = addLessonSection(copyLesson(), createDefaultLessonSection("completion", "section-completion-blank"));
  assert.equal(validateLessonDraft(blankCompletion).ok, true);
  const blankCompletionResult = validateLessonDocument(blankCompletion);
  assert.equal(blankCompletionResult.ok, false);
  if (!blankCompletionResult.ok) assert.ok(blankCompletionResult.errors.some((error) => error.includes("body is required for completion")));
});

test("immutable helpers add, remove, reorder, assign, unassign, and reorder membership atomically", () => {
  const original = copyLesson();
  const practice = createDefaultLessonSection("practice", "section-guided-practice");
  const withPractice = addLessonSection(original, practice, 2);
  assert.deepEqual(original.sections.map((section) => section.type), ["title", "outcomes", "content"]);
  assert.deepEqual(withPractice.sections.map((section) => section.type), ["title", "outcomes", "practice", "content"]);

  const questionId = original.blocks.find((block) => block.kind === "question")!.id;
  const assigned = assignBlockToSection(withPractice, questionId, practice.id, 0);
  assert.deepEqual(assigned.sections.find((section) => section.id === practice.id)?.blockIds, [questionId]);
  assert.equal(assigned.sections.find((section) => section.type === "content")?.blockIds.includes(questionId), false);
  assert.equal(withPractice.sections.find((section) => section.type === "content")?.blockIds.includes(questionId), true, "the input document is untouched");
  assert.equal(validateLessonDocument(assigned).ok, true);

  const movedSection = reorderLessonSection(assigned, practice.id, 3);
  assert.equal(movedSection.sections[3].id, practice.id);

  const content = movedSection.sections.find((section) => section.type === "content")!;
  const movedBlockId = content.blockIds.at(-1)!;
  const reorderedBlocks = reorderSectionBlock(movedSection, content.id, movedBlockId, 0);
  assert.equal(reorderedBlocks.sections.find((section) => section.id === content.id)?.blockIds[0], movedBlockId);

  const unassigned = unassignBlockFromSections(reorderedBlocks, questionId);
  assert.equal(unassigned.sections.some((section) => section.blockIds.includes(questionId)), false);
  assert.equal(validateLessonDraft(unassigned).ok, true);
  assert.equal(validateLessonDocument(unassigned).ok, false);

  const removed = removeLessonSection(assigned, practice.id);
  assert.equal(removed.sections.some((section) => section.id === practice.id), false);
  assert.equal(removed.blocks.some((block) => block.id === questionId), true, "removing a section preserves canonical blocks");

  const recap = createDefaultLessonSection("recap", "section-recap");
  const withRecap = addLessonSection(original, recap);
  const videoId = original.blocks.find((block) => block.kind === "video")!.id;
  assert.throws(() => assignBlockToSection(withRecap, videoId, recap.id), /not allowed in recap/);
});
