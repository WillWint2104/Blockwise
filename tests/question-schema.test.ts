import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultBlock } from "../app/block-registry";
import { validateLessonDraft } from "../app/lesson-draft-validation";
import { parseLessonDraft } from "../app/lesson-draft-storage";
import type { LessonDocument, SingleChoiceQuestionBlock } from "../app/lesson-document";
import {
  LESSON_SCHEMA_VERSION,
  migrateLessonDocument,
  starterLessonDocument,
  validateLessonDocument,
} from "../app/lesson-document";
import { changeQuestionType } from "../app/question-authoring";

const copyLesson = (): LessonDocument => structuredClone(starterLessonDocument);

const legacyLesson = () => {
  const legacy = structuredClone(starterLessonDocument) as unknown as Record<string, unknown>;
  legacy.schemaVersion = "1.0";
  const blocks = legacy.blocks as Array<Record<string, unknown>>;
  blocks.forEach((block) => { if (block.kind === "question") delete block.reviewStatus; });
  return legacy;
};

test("migrates legacy numeric lessons and recovery envelopes to the current contract", () => {
  const migration = migrateLessonDocument(legacyLesson());
  assert.equal(migration.ok, true);
  if (migration.ok) {
    assert.equal(migration.document.schemaVersion, LESSON_SCHEMA_VERSION);
    const question = (migration.document.blocks as Array<Record<string, unknown>>).find((block) => block.kind === "question");
    assert.equal(question?.reviewStatus, "reviewed");
    assert.equal(question?.answer, 2);
  }

  const savedAt = "2026-07-24T01:00:00.000Z";
  const envelope = JSON.stringify({ envelopeVersion: 1, savedAt, document: legacyLesson() });
  const recovery = parseLessonDraft(envelope);
  assert.equal(recovery.ok, true);
  if (recovery.ok) {
    assert.equal(recovery.document.schemaVersion, LESSON_SCHEMA_VERSION);
    assert.equal(recovery.savedAt, savedAt);
  }
});

test("rejects unknown versions and new question types claimed as legacy schema", () => {
  const unknown = { ...copyLesson(), schemaVersion: "9.9" };
  assert.equal(migrateLessonDocument(unknown).ok, false);

  const current = copyLesson();
  const numeric = current.blocks.find((block) => block.kind === "question");
  assert.ok(numeric?.kind === "question");
  const choice = changeQuestionType(numeric, "single-choice");
  const claimedLegacy = { ...current, schemaVersion: "1.0", blocks: current.blocks.map((block) => block.id === choice.id ? choice : block) };
  assert.equal(migrateLessonDocument(claimedLegacy).ok, false);
});

test("keeps incomplete questions recoverable while publication readiness remains strict", () => {
  const document = copyLesson();
  const existingQuestion = document.blocks.find((block) => block.kind === "question");
  assert.ok(existingQuestion?.kind === "question");
  const draftQuestion = { ...createDefaultBlock("question"), id: existingQuestion.id };
  const draft = { ...document, blocks: document.blocks.map((block) => block.kind === "question" ? draftQuestion : block) };

  assert.equal(validateLessonDraft(draft).ok, true);
  const readiness = validateLessonDocument(draft);
  assert.equal(readiness.ok, false);
  if (!readiness.ok) {
    assert.ok(readiness.errors.some((error) => error.includes("answer")));
    assert.ok(readiness.errors.some((error) => error.includes("reviewStatus")));
  }
});

test("validates complete choices and rejects duplicate option IDs", () => {
  const document = copyLesson();
  const numeric = document.blocks.find((block) => block.kind === "question");
  assert.ok(numeric?.kind === "question");
  const converted = changeQuestionType(numeric, "single-choice") as SingleChoiceQuestionBlock;
  const choice: SingleChoiceQuestionBlock = {
    ...converted,
    options: [
      { id: "positive", label: "The line rises from left to right." },
      { id: "negative", label: "The line falls from left to right." },
    ],
    correctOptionId: "positive",
    reviewStatus: "reviewed",
  };
  const ready = { ...document, blocks: document.blocks.map((block) => block.id === choice.id ? choice : block) };
  assert.equal(validateLessonDocument(ready).ok, true);

  const duplicate = {
    ...ready,
    blocks: ready.blocks.map((block) => block.id === choice.id
      ? { ...choice, options: [{ id: "same", label: "A" }, { id: "same", label: "B" }], correctOptionId: "same" }
      : block),
  };
  const structural = validateLessonDraft(duplicate);
  assert.equal(structural.ok, false);
  if (!structural.ok) assert.ok(structural.errors.some((error) => error.includes("unique")));
});
