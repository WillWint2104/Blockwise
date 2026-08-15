import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultBlock } from "../app/block-registry";
import { validateLessonDraft } from "../app/lesson-draft-validation";
import { parseLessonDraft } from "../app/lesson-draft-storage";
import type {
  AlgebraicExpressionQuestionBlock,
  LessonDocument,
  MultipleSelectQuestionBlock,
  NumericQuestionBlock,
  SingleChoiceQuestionBlock,
} from "../app/lesson-document";
import {
  EARLIER_LESSON_SCHEMA_VERSION,
  LESSON_SCHEMA_VERSION,
  PREVIOUS_LESSON_SCHEMA_VERSION,
  migrateLessonDocument,
  starterLessonDocument,
  validateLessonDocument,
} from "../app/lesson-document";
import { changeQuestionType } from "../app/question-authoring";

const copyLesson = (): LessonDocument => structuredClone(starterLessonDocument);

const withoutNumericAnswer = (
  question: NumericQuestionBlock,
): Omit<NumericQuestionBlock, "questionType" | "answer" | "tolerance" | "alternativeAnswers"> => {
  const copy: Partial<NumericQuestionBlock> = { ...question };
  delete copy.questionType;
  delete copy.answer;
  delete copy.tolerance;
  delete copy.alternativeAnswers;
  return copy as Omit<NumericQuestionBlock, "questionType" | "answer" | "tolerance" | "alternativeAnswers">;
};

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

test("migrates 1.2 and 1.1 deterministically while rejecting 1.3 question types claimed as older", () => {
  const previous = copyLesson() as unknown as Record<string, unknown>;
  previous.schemaVersion = PREVIOUS_LESSON_SCHEMA_VERSION;
  const previousSections = structuredClone(previous.sections);
  const migratedPrevious = migrateLessonDocument(previous);
  assert.equal(migratedPrevious.ok, true);
  if (migratedPrevious.ok) {
    assert.equal(migratedPrevious.migratedFrom, PREVIOUS_LESSON_SCHEMA_VERSION);
    assert.deepEqual(migratedPrevious.document.sections, previousSections);
  }

  const earlier = copyLesson() as unknown as Record<string, unknown>;
  earlier.schemaVersion = EARLIER_LESSON_SCHEMA_VERSION;
  delete earlier.sections;
  const migratedEarlier = migrateLessonDocument(earlier);
  assert.equal(migratedEarlier.ok, true);
  if (migratedEarlier.ok) {
    assert.equal(migratedEarlier.migratedFrom, EARLIER_LESSON_SCHEMA_VERSION);
    assert.deepEqual(
      (migratedEarlier.document.sections as Array<{ type: string }>).map((section) => section.type),
      ["title", "outcomes", "content"],
    );
  }

  const document = copyLesson();
  const numeric = document.blocks.find((block) => block.kind === "question");
  assert.ok(numeric?.kind === "question" && numeric.questionType === "numeric");
  const base = withoutNumericAnswer(numeric);
  const multiple: MultipleSelectQuestionBlock = {
    ...base,
    variant: "multiple-select",
    questionType: "multiple-select",
    options: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
    correctOptionIds: ["a"],
  };
  for (const schemaVersion of [PREVIOUS_LESSON_SCHEMA_VERSION, EARLIER_LESSON_SCHEMA_VERSION, "1.0"] as const) {
    const claimedOlder = {
      ...document,
      schemaVersion,
      blocks: document.blocks.map((block) => block.id === multiple.id ? multiple : block),
    };
    assert.equal(migrateLessonDocument(claimedOlder).ok, false);
  }
});

test("recovers incomplete new question drafts but requires reviewed complete keys for publication", () => {
  const document = copyLesson();
  const numeric = document.blocks.find((block) => block.kind === "question");
  assert.ok(numeric?.kind === "question" && numeric.questionType === "numeric");
  const base = withoutNumericAnswer(numeric);

  const multipleDraft: MultipleSelectQuestionBlock = {
    ...base,
    variant: "multiple-select",
    questionType: "multiple-select",
    options: [],
    correctOptionIds: [],
    correctFeedback: "",
    incorrectFeedback: "",
    reviewStatus: "draft",
  };
  const withMultipleDraft = {
    ...document,
    blocks: document.blocks.map((block) => block.id === multipleDraft.id ? multipleDraft : block),
  };
  assert.equal(validateLessonDraft(withMultipleDraft).ok, true);
  assert.equal(validateLessonDocument(withMultipleDraft).ok, false);

  const algebraDraft: AlgebraicExpressionQuestionBlock = {
    ...base,
    variant: "algebraic-expression",
    questionType: "algebraic-expression",
    answer: null,
    correctFeedback: "",
    incorrectFeedback: "",
    reviewStatus: "draft",
  };
  const withAlgebraDraft = {
    ...document,
    blocks: document.blocks.map((block) => block.id === algebraDraft.id ? algebraDraft : block),
  };
  assert.equal(validateLessonDraft(withAlgebraDraft).ok, true);
  assert.equal(validateLessonDocument(withAlgebraDraft).ok, false);
});

test("validates publishable multiple-select and algebraic answers strictly", () => {
  const document = copyLesson();
  const numeric = document.blocks.find((block) => block.kind === "question");
  assert.ok(numeric?.kind === "question" && numeric.questionType === "numeric");
  const base = withoutNumericAnswer(numeric);
  const multiple: MultipleSelectQuestionBlock = {
    ...base,
    variant: "multiple-select",
    questionType: "multiple-select",
    options: [
      { id: "sum", label: "x + x" },
      { id: "product", label: "2x" },
      { id: "square", label: "x²" },
    ],
    correctOptionIds: ["sum", "product"],
    reviewStatus: "reviewed",
  };
  const withMultiple = {
    ...document,
    blocks: document.blocks.map((block) => block.id === multiple.id ? multiple : block),
  };
  assert.equal(validateLessonDocument(withMultiple).ok, true);

  const duplicateKey = {
    ...withMultiple,
    blocks: withMultiple.blocks.map((block) => block.id === multiple.id
      ? { ...multiple, correctOptionIds: ["sum", "sum"] }
      : block),
  };
  const invalidMultiple = validateLessonDocument(duplicateKey);
  assert.equal(invalidMultiple.ok, false);
  if (!invalidMultiple.ok) assert.ok(invalidMultiple.errors.some((error) => error.includes("duplicate")));

  const algebra: AlgebraicExpressionQuestionBlock = {
    ...base,
    variant: "algebraic-expression",
    questionType: "algebraic-expression",
    answer: "(x + 1)(x - 1)",
    reviewStatus: "reviewed",
  };
  const withAlgebra = {
    ...document,
    blocks: document.blocks.map((block) => block.id === algebra.id ? algebra : block),
  };
  assert.equal(validateLessonDocument(withAlgebra).ok, true);
  const invalidAlgebra = validateLessonDocument({
    ...withAlgebra,
    blocks: withAlgebra.blocks.map((block) => block.id === algebra.id
      ? { ...algebra, answer: "x / x" }
      : block),
  });
  assert.equal(invalidAlgebra.ok, false);
  if (!invalidAlgebra.ok) assert.ok(invalidAlgebra.errors.some((error) => error.includes("supported algebraic expression")));
});
