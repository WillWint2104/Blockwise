import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { NumericQuestionBlock, SingleChoiceQuestionBlock } from "../app/lesson-document";
import { starterLessonDocument } from "../app/lesson-document";
import { NumericQuestionResponse } from "../app/numeric-question-response";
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
