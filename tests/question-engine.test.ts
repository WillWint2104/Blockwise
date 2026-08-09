import assert from "node:assert/strict";
import test from "node:test";
import type { NumericQuestionBlock, SingleChoiceQuestionBlock } from "../app/lesson-document";
import { starterLessonDocument } from "../app/lesson-document";
import { gradeQuestion, parseNumericResponse } from "../app/question-engine";

const starterNumeric = (): NumericQuestionBlock => {
  const block = structuredClone(starterLessonDocument.blocks.find((item) => item.kind === "question"));
  assert.ok(block?.kind === "question" && block.questionType === "numeric");
  return block;
};

const choiceBlock = (): SingleChoiceQuestionBlock => ({
  id: "question-choice",
  kind: "question",
  version: 1,
  variant: "single-choice",
  title: "Choose the true statement",
  body: "Which statement describes a positive gradient?",
  questionType: "single-choice",
  options: [
    { id: "rises", label: "The line rises from left to right." },
    { id: "falls", label: "The line falls from left to right.", feedback: "That describes a negative gradient." },
  ],
  correctOptionId: "rises",
  correctFeedback: "A positive gradient rises from left to right.",
  incorrectFeedback: "Review the direction of a positive gradient.",
  reviewStatus: "reviewed",
});

test("parses common numeric forms without accepting mathematical junk", () => {
  assert.equal(parseNumericResponse("-2"), -2);
  assert.equal(parseNumericResponse(".5"), 0.5);
  assert.equal(parseNumericResponse("3e2"), 300);
  assert.equal(parseNumericResponse("\u22123/4"), -0.75);
  assert.equal(parseNumericResponse("1 / 2"), 0.5);
  assert.equal(parseNumericResponse("1/0"), null);
  assert.equal(parseNumericResponse("50%"), null);
  assert.equal(parseNumericResponse("2 cm"), null);
  assert.equal(parseNumericResponse("1abc"), null);
});

test("grades numeric responses with alternatives and an inclusive tolerance boundary", () => {
  const block = { ...starterNumeric(), answer: 1 / 3, tolerance: 0.01, alternativeAnswers: [0.5] };
  assert.equal(gradeQuestion(block, { questionType: "numeric", raw: "" }).status, "empty");
  assert.equal(gradeQuestion(block, { questionType: "numeric", raw: "1/3" }).status, "correct");
  assert.equal(gradeQuestion(block, { questionType: "numeric", raw: "0.3433333333333333" }).status, "correct");
  assert.equal(gradeQuestion(block, { questionType: "numeric", raw: "0.344" }).status, "incorrect");
  assert.equal(gradeQuestion(block, { questionType: "numeric", raw: "0.5" }).status, "correct");
});

test("never treats blank as zero and refuses unreviewed answer keys", () => {
  const zero = { ...starterNumeric(), answer: 0, tolerance: 0 };
  assert.equal(gradeQuestion(zero, { questionType: "numeric", raw: " " }).status, "empty");
  assert.equal(gradeQuestion({ ...zero, reviewStatus: "draft" }, { questionType: "numeric", raw: "0" }).status, "unconfigured");
  assert.equal(gradeQuestion({ ...zero, answer: null }, { questionType: "numeric", raw: "0" }).status, "unconfigured");
});

test("grades choice responses by stable option ID with targeted feedback", () => {
  const block = choiceBlock();
  assert.equal(gradeQuestion(block, { questionType: "single-choice", optionId: null }).status, "empty");
  assert.equal(gradeQuestion(block, { questionType: "single-choice", optionId: "rises" }).status, "correct");
  const wrong = gradeQuestion(block, { questionType: "single-choice", optionId: "falls" });
  assert.equal(wrong.status, "incorrect");
  assert.equal(wrong.feedback, "That describes a negative gradient.");
  assert.equal(gradeQuestion(block, { questionType: "single-choice", optionId: "removed" }).status, "invalid");
});
