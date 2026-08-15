import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BlockInteractionControls,
  resolveBlockInteraction,
} from "../app/block-interaction-controls";
import { createDefaultBlock } from "../app/block-registry";
import { LessonActionModal, LessonCanvas } from "../app/lesson-editor-canvas";
import { starterLessonDocument, type BlockInteraction } from "../app/lesson-document";
import { changeQuestionType } from "../app/question-authoring";

const interactions: BlockInteraction[] = [
  { id: "focus-self", trigger: "click", action: "focus", label: "Focus this question" },
  { id: "focus-note", trigger: "click", action: "focus", label: "Focus the note", targetId: "target-note" },
  { id: "highlight-note", trigger: "click", action: "toggle-note", label: "Highlight the note", targetId: "target-note" },
  { id: "open-note", trigger: "click", action: "open-modal", label: "Open note details", targetId: "target-note" },
  { id: "open-reference", trigger: "click", action: "open-link", label: "Open reference", url: "https://example.com/reference" },
];

test("resolves self, target, and HTTPS interaction destinations without trusting unsafe drafts", () => {
  const block = createDefaultBlock("text");
  block.id = "source-block";
  const availableIds = new Set([block.id, "target-note"]);

  const selfFocus = resolveBlockInteraction(block, interactions[0], availableIds);
  assert.equal(selfFocus.ready, true);
  assert.equal(selfFocus.targetId, block.id);

  const targetFocus = resolveBlockInteraction(block, interactions[1], availableIds);
  assert.equal(targetFocus.ready, true);
  assert.equal(targetFocus.targetId, "target-note");

  const safeLink = resolveBlockInteraction(block, interactions[4], availableIds);
  assert.equal(safeLink.ready, true);
  assert.equal(safeLink.externalUrl, "https://example.com/reference");

  const unsafeLink = resolveBlockInteraction(block, {
    ...interactions[4],
    url: "javascript:alert(1)",
  }, availableIds);
  assert.equal(unsafeLink.ready, false);
  assert.equal(unsafeLink.externalUrl, undefined);

  const missingTarget = resolveBlockInteraction(block, {
    ...interactions[2],
    targetId: "missing-block",
  }, availableIds);
  assert.equal(missingTarget.ready, false);
});

test("renders every non-Button interaction as an explicit native control in authored order", () => {
  const block = createDefaultBlock("text");
  block.id = "source-block";
  block.title = "Rate of change";
  block.interactions = interactions;
  const html = renderToStaticMarkup(<BlockInteractionControls
    block={block}
    availableBlockIds={new Set([block.id, "target-note"])}
    focusedBlockId={block.id}
    highlightedBlockIds={new Set(["target-note"])}
    onActivate={() => undefined}
  />);

  assert.match(html, /role="group" aria-label="Interactions for Rate of change"/);
  assert.match(html, /data-interaction-id="focus-self"[^>]*data-lesson-action="focus"[^>]*data-action-target="source-block"[^>]*aria-pressed="true"/);
  assert.match(html, /data-interaction-id="highlight-note"[^>]*data-lesson-action="toggle-note"[^>]*data-action-target="target-note"[^>]*aria-pressed="true"[^>]*aria-controls="target-note"/);
  assert.match(html, /data-interaction-id="open-note"[^>]*aria-controls="lesson-action-dialog-target-note"[^>]*aria-haspopup="dialog"/);
  assert.match(html, /href="https:\/\/example\.com\/reference" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"/);
  assert.match(html, /opens in a new tab/);

  const orderedIds = interactions.map((interaction) => html.indexOf(`data-interaction-id="${interaction.id}"`));
  assert.ok(orderedIds.every((position) => position >= 0));
  assert.deepEqual([...orderedIds].sort((left, right) => left - right), orderedIds);
});

test("keeps incomplete generic interactions visible but disabled and never emits an unsafe link", () => {
  const block = createDefaultBlock("callout");
  block.interactions = [
    { id: "missing-note", trigger: "click", action: "toggle-note", label: "Show note", targetId: "missing" },
    { id: "unsafe-link", trigger: "click", action: "open-link", label: "Unsafe link", url: "http://example.com" },
  ];
  const html = renderToStaticMarkup(<BlockInteractionControls
    block={block}
    availableBlockIds={new Set([block.id])}
    focusedBlockId={null}
    highlightedBlockIds={new Set()}
    onActivate={() => undefined}
  />);

  assert.equal((html.match(/disabled=""/g) ?? []).length, 2);
  assert.doesNotMatch(html, /href=|http:\/\/example\.com/);
  assert.match(html, />Show note<\/button>/);
  assert.match(html, />Unsafe link<\/button>/);
});

test("does not duplicate a Button block's authored primary control", () => {
  const block = createDefaultBlock("button");
  block.interactions = [interactions[0]];
  const html = renderToStaticMarkup(<BlockInteractionControls
    block={block}
    availableBlockIds={new Set([block.id])}
    focusedBlockId={null}
    highlightedBlockIds={new Set()}
    onActivate={() => undefined}
  />);
  assert.equal(html, "");
});

test("modal targets present meaningful read-only question and media content", () => {
  const question = createDefaultBlock("question");
  question.title = "Calculate the gradient";
  question.body = "What is the gradient between (1, 3) and (4, 9)?";
  question.interactions = [interactions[0]];
  const questionHtml = renderToStaticMarkup(<LessonActionModal
    target={question}
    opener={null}
    onClose={() => undefined}
  />);
  assert.match(questionHtml, /aria-describedby="lesson-action-dialog-[^"]+-description"/);
  assert.match(questionHtml, /What is the gradient between \(1, 3\) and \(4, 9\)\?/);
  assert.match(questionHtml, /Numeric response question/);
  assert.doesNotMatch(questionHtml, /question-response|block-interaction-controls|Focus this question/);

  const image = createDefaultBlock("image");
  image.title = "Gradient graph";
  const imageHtml = renderToStaticMarkup(<LessonActionModal
    target={image}
    asset={{
      id: image.assetId,
      kind: "image",
      status: "ready",
      purpose: "Show a positive gradient",
      description: "A line rising from left to right",
      aspectRatio: "16:9",
      altTextDraft: "A straight line with a positive gradient",
      url: "https://example.com/gradient.png",
    }}
    opener={null}
    onClose={() => undefined}
  />);
  assert.match(imageHtml, /<img src="https:\/\/example\.com\/gradient\.png" alt="A straight line with a positive gradient"/);
});

test("modal targets summarize multiple-select and algebraic questions without exposing answer keys", () => {
  const numeric = createDefaultBlock("question");
  const multiple = changeQuestionType(numeric, "multiple-select");
  multiple.body = "Which expressions are equivalent?";
  multiple.options = [
    { id: "expanded", label: "2(x + 1)" },
    { id: "simplified", label: "2x + 2" },
  ];
  multiple.correctOptionIds = ["expanded", "simplified"];
  const multipleHtml = renderToStaticMarkup(<LessonActionModal
    target={multiple}
    opener={null}
    onClose={() => undefined}
  />);

  assert.match(multipleHtml, /Answer options/);
  assert.match(multipleHtml, /select all that apply/i);
  assert.match(multipleHtml, /2\(x \+ 1\)/);
  assert.doesNotMatch(multipleHtml, /type="checkbox"|correctOptionIds|question-response/);

  const algebraic = changeQuestionType(numeric, "algebraic-expression");
  algebraic.body = "Expand 2(x + 1).";
  algebraic.answer = "2x + 2";
  const algebraicHtml = renderToStaticMarkup(<LessonActionModal
    target={algebraic}
    opener={null}
    onClose={() => undefined}
  />);

  assert.match(algebraicHtml, /Algebraic expression response question/);
  assert.doesNotMatch(algebraicHtml, /2x \+ 2|question-response/);
});

test("adds generic controls beside, rather than instead of, a learner question response", () => {
  const document = structuredClone(starterLessonDocument);
  const question = document.blocks.find((block) => block.kind === "question");
  const target = document.blocks.find((block) => block.kind === "callout");
  const content = document.sections.find((section) => section.type === "content");
  assert.ok(question?.kind === "question");
  assert.ok(target);
  assert.ok(content?.type === "content");
  question.interactions = [
    { id: "question-focus", trigger: "click", action: "focus", label: "Focus on this question" },
    { id: "question-note", trigger: "click", action: "toggle-note", label: "Highlight the key idea", targetId: target.id },
  ];
  document.blocks = [question, target];
  content.blockIds = [question.id, target.id];

  const html = renderToStaticMarkup(<LessonCanvas
    document={document}
    mode="preview"
    settingsOpen={false}
    onSelectSection={() => undefined}
    onSelectBlock={() => undefined}
    onSetDocument={() => undefined}
    onOpenOutline={() => undefined}
    onOpenSettings={() => undefined}
    onOpenBlockLibrary={() => undefined}
  />);

  assert.match(html, /class="answer-row question-response"/);
  assert.match(html, /aria-label="Interactions for Quick check"/);
  assert.match(html, new RegExp(`data-action-target="${question.id}"`));
  assert.match(html, new RegExp(`data-action-target="${target.id}"`));
});
