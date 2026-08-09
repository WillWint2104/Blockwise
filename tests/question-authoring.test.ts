import assert from "node:assert/strict";
import test from "node:test";
import type { QuestionBlock, SingleChoiceQuestionBlock } from "../app/lesson-document";
import { starterLessonDocument } from "../app/lesson-document";
import { createLessonHistory, lessonHistoryReducer } from "../app/lesson-history";
import {
  addQuestionOption,
  changeQuestionType,
  questionIsReviewable,
  removeQuestionOption,
  updateQuestionOption,
} from "../app/question-authoring";

const starterQuestion = (): QuestionBlock => {
  const block = structuredClone(starterLessonDocument.blocks.find((item) => item.kind === "question"));
  assert.ok(block?.kind === "question");
  return block;
};

test("type conversion preserves prompt and shared feedback but reopens review", () => {
  const numeric = starterQuestion();
  const choice = changeQuestionType(numeric, "single-choice");
  assert.equal(choice.questionType, "single-choice");
  assert.equal(choice.title, numeric.title);
  assert.equal(choice.body, numeric.body);
  assert.equal(choice.correctFeedback, numeric.correctFeedback);
  assert.equal(choice.incorrectFeedback, numeric.incorrectFeedback);
  assert.equal(choice.reviewStatus, "draft");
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
