import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BlockInspector } from "../app/block-settings-panel";
import type {
  AlgebraicExpressionQuestionBlock,
  MultipleSelectQuestionBlock,
  QuestionBlock,
  SingleChoiceQuestionBlock,
} from "../app/lesson-document";
import { starterLessonDocument } from "../app/lesson-document";
import { createLessonHistory, lessonHistoryReducer } from "../app/lesson-history";
import {
  addQuestionOption,
  changeQuestionType,
  questionIsReviewable,
  removeQuestionOption,
  reorderQuestionOption,
  setQuestionOptionCorrect,
  updateQuestionOption,
} from "../app/question-authoring";

const starterQuestion = (): QuestionBlock => {
  const block = structuredClone(starterLessonDocument.blocks.find((item) => item.kind === "question"));
  assert.ok(block?.kind === "question");
  return block;
};

const noop = () => undefined;

const renderQuestionInspector = (block: QuestionBlock) => renderToStaticMarkup(createElement(BlockInspector, {
  block,
  availableBlocks: [block],
  onUpdate: noop,
  onUpdateAsset: noop,
  onAttachImage: noop,
  onRemoveImage: noop,
  onClose: noop,
}));

test("type conversion preserves prompt and shared feedback but reopens review", () => {
  const numeric = starterQuestion();
  for (const questionType of ["single-choice", "multiple-select", "algebraic-expression"] as const) {
    const converted = changeQuestionType(numeric, questionType);
    assert.equal(converted.questionType, questionType);
    assert.equal(converted.title, numeric.title);
    assert.equal(converted.body, numeric.body);
    assert.equal(converted.correctFeedback, numeric.correctFeedback);
    assert.equal(converted.incorrectFeedback, numeric.incorrectFeedback);
    assert.equal(converted.reviewStatus, "draft");
  }
});

test("choice option operations keep stable IDs and protect the two-option minimum", () => {
  const converted = changeQuestionType(starterQuestion(), "single-choice") as SingleChoiceQuestionBlock;
  const added = addQuestionOption(converted);
  assert.equal(added.options.length, 4);
  assert.equal(new Set(added.options.map((option) => option.id)).size, 4);

  const edited = updateQuestionOption(added, added.options[0].id, { label: "A positive gradient rises." });
  assert.equal(edited.options[0].label, "A positive gradient rises.");
  const selected = { ...edited, correctOptionId: edited.options[0].id };
  const removed = removeQuestionOption(selected, selected.options[0].id);
  assert.equal(removed.correctOptionId, null);

  const twoOptions = { ...removed, options: removed.options.slice(0, 2) };
  assert.equal(removeQuestionOption(twoOptions, twoOptions.options[0].id), twoOptions);
});

test("review readiness requires an answer model and feedback", () => {
  const converted = changeQuestionType(starterQuestion(), "single-choice") as SingleChoiceQuestionBlock;
  assert.equal(questionIsReviewable(converted), false);
  const ready = { ...converted, correctOptionId: converted.options[0].id };
  assert.equal(questionIsReviewable(ready), true);
  assert.equal(questionIsReviewable({ ...ready, correctFeedback: "" }), false);
});

test("multiple-select options retain stable answers while adding, reordering, and removing", () => {
  const converted = changeQuestionType(starterQuestion(), "multiple-select") as MultipleSelectQuestionBlock;
  const firstId = converted.options[0].id;
  const secondId = converted.options[1].id;
  const selectedOnce = setQuestionOptionCorrect(converted, firstId, true);
  const selectedTwice = setQuestionOptionCorrect(selectedOnce, secondId, true);
  assert.deepEqual(selectedTwice.correctOptionIds, [firstId, secondId]);
  assert.equal(questionIsReviewable(selectedTwice), true);

  const reordered = reorderQuestionOption(selectedTwice, secondId, 0);
  assert.deepEqual(reordered.options.slice(0, 2).map((option) => option.id), [secondId, firstId]);
  assert.deepEqual(reordered.correctOptionIds, [firstId, secondId], "reordering choices does not change the answer set");
  assert.deepEqual(selectedTwice.options.slice(0, 2).map((option) => option.id), [firstId, secondId], "the source stays immutable");

  const removed = removeQuestionOption(reordered, firstId);
  assert.deepEqual(removed.correctOptionIds, [secondId]);
  assert.equal(questionIsReviewable(removed), true);
  const noCorrectAnswer = setQuestionOptionCorrect(removed, secondId, false);
  assert.equal(questionIsReviewable(noCorrectAnswer), false);
});

test("option reorder is bounded and no-ops for unknown or unchanged positions", () => {
  const converted = changeQuestionType(starterQuestion(), "multiple-select") as MultipleSelectQuestionBlock;
  assert.equal(reorderQuestionOption(converted, "missing", 1), converted);
  assert.equal(reorderQuestionOption(converted, converted.options[0].id, 0), converted);
  const moved = reorderQuestionOption(converted, converted.options[0].id, 99);
  assert.equal(moved.options.at(-1)?.id, converted.options[0].id);
});

test("algebraic answers must use supported complete syntax before review", () => {
  const converted = changeQuestionType(starterQuestion(), "algebraic-expression") as AlgebraicExpressionQuestionBlock;
  assert.equal(questionIsReviewable(converted), false);
  assert.equal(questionIsReviewable({ ...converted, answer: "2*(x +" }), false);
  assert.equal(questionIsReviewable({ ...converted, answer: "x^2 + 2*x + 1" }), true);
  assert.equal(questionIsReviewable({ ...converted, answer: "" }), false);
});

test("multiple-select authoring uses native checkboxes and labelled reorder controls", () => {
  const block = changeQuestionType(starterQuestion(), "multiple-select") as MultipleSelectQuestionBlock;
  const html = renderQuestionInspector(block);
  assert.equal((html.match(/type="checkbox"/g) ?? []).length, block.options.length);
  assert.match(html, /Select every correct checkbox, then review\./);
  assert.match(html, /<button[^>]*disabled=""[^>]*aria-label="Move option 1 up"/);
  assert.match(html, /aria-label="Move option 1 down"/);
  assert.match(html, /aria-label="Remove option 1"/);
});

test("algebraic authoring explains syntax and exposes invalid input accessibly", () => {
  const block = {
    ...(changeQuestionType(starterQuestion(), "algebraic-expression") as AlgebraicExpressionQuestionBlock),
    answer: "2*(x +",
  };
  const html = renderQuestionInspector(block);
  assert.match(html, /Correct expression/);
  assert.match(html, /Write multiplication as 2x or 2\*x; divide only by a non-zero constant; powers use non-negative whole numbers\./);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /role="alert"/);
  assert.match(html, /unsupported or incomplete syntax/);
});

test("switching question type is one undoable document change", () => {
  const document = structuredClone(starterLessonDocument);
  const numeric = document.blocks.find((block) => block.kind === "question");
  assert.ok(numeric?.kind === "question");
  const choice = changeQuestionType(numeric, "single-choice");
  const convertedDocument = { ...document, blocks: document.blocks.map((block) => block.id === choice.id ? choice : block) };
  let history = createLessonHistory(document);
  history = lessonHistoryReducer(history, { type: "commit", document: convertedDocument, at: 100 });
  assert.equal(history.past.length, 1);
  history = lessonHistoryReducer(history, { type: "undo" });
  const restored = history.present.blocks.find((block) => block.id === numeric.id);
  assert.ok(restored?.kind === "question");
  assert.equal(restored.questionType, "numeric");
});
