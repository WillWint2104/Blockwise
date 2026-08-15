import assert from "node:assert/strict";
import test from "node:test";
import type {
  AlgebraicExpressionQuestionBlock,
  MultipleSelectQuestionBlock,
  NumericQuestionBlock,
  SingleChoiceQuestionBlock,
} from "../app/lesson-document";
import { starterLessonDocument } from "../app/lesson-document";
import {
  ALGEBRAIC_EXPRESSION_LIMITS,
  areAlgebraicExpressionsEquivalent,
  gradeQuestion,
  parseAlgebraicExpression,
  parseNumericResponse,
} from "../app/question-engine";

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

const multipleSelectBlock = (): MultipleSelectQuestionBlock => ({
  id: "question-multiple",
  kind: "question",
  version: 1,
  variant: "multiple-select",
  title: "Select equivalent forms",
  body: "Which expressions equal 2x?",
  questionType: "multiple-select",
  options: [
    { id: "double", label: "x + x" },
    { id: "product", label: "2x" },
    { id: "square", label: "x²", feedback: "Squaring is not the same as doubling." },
  ],
  correctOptionIds: ["double", "product"],
  correctFeedback: "Both selected forms simplify to 2x.",
  incorrectFeedback: "Select every expression that simplifies to 2x.",
  reviewStatus: "reviewed",
});

const algebraicBlock = (): AlgebraicExpressionQuestionBlock => ({
  id: "question-algebraic",
  kind: "question",
  version: 1,
  variant: "algebraic-expression",
  title: "Expand and simplify",
  body: "Expand 2(x + 1).",
  questionType: "algebraic-expression",
  answer: "2x + 2",
  correctFeedback: "The expression expands to 2x + 2.",
  incorrectFeedback: "Distribute 2 across both terms.",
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

test("normalizes supported algebra exactly into deterministic polynomials", () => {
  assert.deepEqual(parseAlgebraicExpression("(x + 1)(x - 1)"), {
    canonical: "x^2-1",
    variables: ["x"],
  });
  assert.equal(parseAlgebraicExpression("2x + x/2")?.canonical, "5/2*x");
  assert.equal(parseAlgebraicExpression("0.1x + 0.2x")?.canonical, "3/10*x");
  assert.equal(parseAlgebraicExpression("X + x")?.canonical, "2*x");
  assert.equal(parseAlgebraicExpression("(y + x)^2")?.canonical, "x^2+2*x*y+y^2");
  assert.equal(areAlgebraicExpressionsEquivalent("3(x - 2) + x", "4x - 6"), true);
  assert.equal(areAlgebraicExpressionsEquivalent("1/3*x + 2/3*x", "x"), true);
  assert.equal(areAlgebraicExpressionsEquivalent("x + 1", "x - 1"), false);
});

test("rejects unsupported or over-limit algebra without evaluating code", () => {
  assert.equal(parseAlgebraicExpression(""), null);
  assert.equal(parseAlgebraicExpression("x / x"), null);
  assert.equal(parseAlgebraicExpression("x / 0"), null);
  assert.equal(parseAlgebraicExpression("x^-1"), null);
  assert.equal(parseAlgebraicExpression("x^1.5"), null);
  assert.equal(parseAlgebraicExpression(`x^${ALGEBRAIC_EXPRESSION_LIMITS.maxExponent + 1}`), null);
  assert.equal(parseAlgebraicExpression("Math.random()"), null);
  assert.equal(parseAlgebraicExpression("x;globalThis.alert(1)"), null);
  assert.equal(parseAlgebraicExpression("(".repeat(ALGEBRAIC_EXPRESSION_LIMITS.maxNestingDepth + 1) + "x" + ")".repeat(ALGEBRAIC_EXPRESSION_LIMITS.maxNestingDepth + 1)), null);
  assert.equal(parseAlgebraicExpression("(a+b+c+d)^20"), null);
});

test("grades multiple selections as an unordered exact set", () => {
  const block = multipleSelectBlock();
  assert.equal(gradeQuestion(block, { questionType: "multiple-select", optionIds: [] }).status, "empty");
  assert.equal(gradeQuestion(block, { questionType: "multiple-select", optionIds: ["product", "double"] }).status, "correct");
  assert.equal(gradeQuestion(block, { questionType: "multiple-select", optionIds: ["double"] }).status, "incorrect");
  const wrong = gradeQuestion(block, { questionType: "multiple-select", optionIds: ["double", "square"] });
  assert.equal(wrong.status, "incorrect");
  assert.equal(wrong.feedback, "Squaring is not the same as doubling.");
  assert.equal(gradeQuestion(block, { questionType: "multiple-select", optionIds: ["removed"] }).status, "invalid");
  assert.equal(gradeQuestion(block, { questionType: "multiple-select", optionIds: ["double", "double"] }).status, "invalid");
  assert.equal(gradeQuestion({ ...block, reviewStatus: "draft" }, { questionType: "multiple-select", optionIds: ["double", "product"] }).status, "unconfigured");
});

test("grades algebraic responses by exact polynomial equivalence", () => {
  const block = algebraicBlock();
  assert.equal(gradeQuestion(block, { questionType: "algebraic-expression", raw: "" }).status, "empty");
  assert.equal(gradeQuestion(block, { questionType: "algebraic-expression", raw: "2(x+1)" }).status, "correct");
  const correct = gradeQuestion(block, { questionType: "algebraic-expression", raw: "2 + x + x" });
  assert.equal(correct.status, "correct");
  assert.equal(correct.normalizedExpression, "2*x+2");
  assert.equal(gradeQuestion(block, { questionType: "algebraic-expression", raw: "2x+1" }).status, "incorrect");
  assert.equal(gradeQuestion(block, { questionType: "algebraic-expression", raw: "x/x" }).status, "invalid");
  assert.equal(gradeQuestion({ ...block, answer: null }, { questionType: "algebraic-expression", raw: "2x+2" }).status, "unconfigured");
  assert.equal(gradeQuestion(block, { questionType: "numeric", raw: "2" }).status, "invalid");
});
