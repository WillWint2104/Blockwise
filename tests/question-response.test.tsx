import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AlgebraicExpressionQuestionResponse } from "../app/algebraic-expression-question-response";
import type {
  AlgebraicExpressionQuestionBlock,
  MultipleSelectQuestionBlock,
  NumericQuestionBlock,
  SingleChoiceQuestionBlock,
} from "../app/lesson-document";
import { starterLessonDocument } from "../app/lesson-document";
import { MultipleSelectQuestionResponse } from "../app/multiple-select-question-response";
import { NumericQuestionResponse } from "../app/numeric-question-response";
import { QuestionResponse } from "../app/question-response";
import { SingleChoiceQuestionResponse } from "../app/single-choice-question-response";

test("numeric response exposes prompt, format help, and a persistent live region", () => {
  const block = starterLessonDocument.blocks.find((item) => item.kind === "question") as NumericQuestionBlock;
  const html = renderToStaticMarkup(<NumericQuestionResponse block={block} />);
  assert.match(html, /<fieldset/);
  assert.match(html, /<legend class="sr-only">/);
  assert.match(html, /number or simple fraction/);
  assert.match(html, /aria-describedby=/);
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
});

test("single choice uses a named native radio group and full option labels", () => {
  const block: SingleChoiceQuestionBlock = {
    id: "choice-accessibility",
    kind: "question",
    version: 1,
    variant: "single-choice",
    title: "Direction check",
    body: "Which direction represents a positive gradient?",
    questionType: "single-choice",
    options: [
      { id: "rise", label: "Rises left to right" },
      { id: "fall", label: "Falls left to right" },
    ],
    correctOptionId: "rise",
    correctFeedback: "Correct.",
    incorrectFeedback: "Try again.",
    reviewStatus: "reviewed",
  };
  const html = renderToStaticMarkup(<SingleChoiceQuestionResponse block={block} />);
  assert.match(html, /<fieldset/);
  assert.match(html, /type="radio"/);
  assert.match(html, /name="choice-accessibility-choice"/);
  assert.match(html, /Rises left to right/);
  assert.match(html, /role="status"/);
});

const multipleSelectBlock: MultipleSelectQuestionBlock = {
  id: "multiple-select-accessibility",
  kind: "question",
  version: 1,
  variant: "multiple-select",
  title: "Equivalent expressions",
  body: "Which expressions are equivalent to 2x + 4?",
  questionType: "multiple-select",
  options: [
    { id: "expanded", label: "2(x + 2)" },
    { id: "reordered", label: "4 + 2x" },
    { id: "distractor", label: "2x + 2" },
  ],
  correctOptionIds: ["expanded", "reordered"],
  correctFeedback: "Both expressions are equivalent.",
  incorrectFeedback: "Select every equivalent expression.",
  reviewStatus: "reviewed",
};

const algebraicExpressionBlock: AlgebraicExpressionQuestionBlock = {
  id: "algebraic-expression-accessibility",
  kind: "question",
  version: 1,
  variant: "algebraic-expression",
  title: "Simplify",
  body: "Simplify x + x + 3.",
  questionType: "algebraic-expression",
  answer: "2x + 3",
  correctFeedback: "Correct.",
  incorrectFeedback: "Combine the like terms.",
  reviewStatus: "reviewed",
};

test("multiple select uses an instructed native checkbox group and a persistent live region", () => {
  const html = renderToStaticMarkup(<MultipleSelectQuestionResponse block={multipleSelectBlock} />);
  assert.match(html, /<fieldset/);
  assert.match(html, /Select all answers that apply/);
  assert.equal((html.match(/type="checkbox"/g) ?? []).length, 3);
  assert.equal((html.match(/name="multiple-select-accessibility-multiple-select"/g) ?? []).length, 3);
  assert.match(html, /2\(x \+ 2\)/);
  assert.match(html, /aria-describedby=/);
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /aria-atomic="true"/);
});

test("algebraic expression response provides plain-language format help and announced feedback", () => {
  const html = renderToStaticMarkup(<AlgebraicExpressionQuestionResponse block={algebraicExpressionBlock} />);
  assert.match(html, /<fieldset/);
  assert.match(html, /Your expression/);
  assert.match(html, /single-letter variables/i);
  assert.match(html, /implicit multiplication \(2x\)/i);
  assert.match(html, /whole-number powers \(x\^2\)/i);
  assert.match(html, /placeholder="Enter an expression, such as 2x \+ 3"/);
  assert.match(html, /aria-describedby=/);
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /aria-atomic="true"/);
});

test("question response dispatches new learner controls and build summaries by question type", () => {
  const multiplePreview = renderToStaticMarkup(<QuestionResponse block={multipleSelectBlock} mode="preview" />);
  const algebraicPreview = renderToStaticMarkup(<QuestionResponse block={algebraicExpressionBlock} mode="preview" />);
  const multipleBuild = renderToStaticMarkup(<QuestionResponse block={multipleSelectBlock} mode="build" />);
  const algebraicBuild = renderToStaticMarkup(<QuestionResponse block={algebraicExpressionBlock} mode="build" />);

  assert.match(multiplePreview, /type="checkbox"/);
  assert.match(algebraicPreview, /Your expression/);
  assert.match(multipleBuild, /Multiple select/);
  assert.match(multipleBuild, /select all that apply/);
  assert.match(algebraicBuild, /Algebraic expression/);
  assert.match(algebraicBuild, /Equivalent algebraic expressions are accepted/);
});
