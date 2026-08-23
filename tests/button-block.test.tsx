import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ButtonBlockView } from "../app/button-block";
import { removeBlockAndClearInteractionTargets } from "../app/block-interaction-state";
import { LessonActionModal, LessonCanvas } from "../app/lesson-editor-canvas";
import { AuthoringContextDrawer } from "../app/authoring-context-drawer";
import {
  createButtonClickInteraction,
  replaceFirstButtonClickInteraction,
} from "../app/button-settings-panel";
import { BLOCK_REGISTRY, createDefaultBlock } from "../app/block-registry";
import { BlockInspector } from "../app/block-settings-panel";
import { starterLessonDocument, type ButtonBlock } from "../app/lesson-document";

function buttonBlock(): ButtonBlock {
  return {
    ...createDefaultBlock("button"),
    label: "Open worked example",
    symbol: "\u2192",
    style: "secondary",
    alignment: "center",
    interactions: [{
      id: "interaction-button-link",
      trigger: "click",
      action: "open-link",
      label: "Open worked example",
      url: "https://example.com/worked-example",
    }],
  };
}

test("registers a reusable Button draft and library preview", () => {
  const block = createDefaultBlock("button");
  assert.equal(block.kind, "button");
  assert.equal(block.label, "Continue");
  assert.equal(block.style, "primary");
  assert.equal(block.alignment, "left");
  assert.equal(BLOCK_REGISTRY.button.previewKind, "button-control");
  assert.equal(BLOCK_REGISTRY.button.category, "interactive");
});

test("shows the Button in the block library with a representative control preview", () => {
  const html = renderToStaticMarkup(<AuthoringContextDrawer
    activeTool="blocks"
    onClose={() => undefined}
    onInsertBlock={() => undefined}
    onInsertBlocks={() => undefined}
    onOpenAi={() => undefined}
    theme={starterLessonDocument.theme}
    onThemeChange={() => undefined}
  />);
  assert.match(html, /data-preview-kind="button-control"/);
  assert.match(html, /Button block layout preview/);
  assert.match(html, />Action</);
});

test("shows focused authoring controls for Button content, style, alignment, and action", () => {
  const targetBlock = starterLessonDocument.blocks.find((candidate) => candidate.kind === "callout");
  assert.ok(targetBlock);
  const html = renderToStaticMarkup(<BlockInspector
    block={buttonBlock()}
    availableBlocks={[buttonBlock(), targetBlock]}
    onUpdate={() => undefined}
    onUpdateAsset={() => undefined}
    onAttachImage={() => undefined}
    onRemoveImage={() => undefined}
    onClose={() => undefined}
  />);

  assert.match(html, /aria-label="Button settings"/);
  assert.match(html, />Label</);
  assert.match(html, /value="Open worked example"/);
  assert.match(html, /maxLength="8"/);
  assert.match(html, />Primary</);
  assert.match(html, />Secondary</);
  assert.match(html, />Text</);
  assert.match(html, />Centre</);
  assert.match(html, />Open external link</);
  assert.match(html, /HTTPS destination/);
});

test("offers lesson blocks as interaction targets instead of requiring block IDs", () => {
  const block = buttonBlock();
  block.interactions = [{
    id: "interaction-button-modal",
    trigger: "click",
    action: "open-modal",
    label: block.label,
    targetId: "block-key-idea",
  }];
  const targetBlock = starterLessonDocument.blocks.find((candidate) => candidate.id === "block-key-idea");
  assert.ok(targetBlock);

  const html = renderToStaticMarkup(<BlockInspector
    block={block}
    availableBlocks={[block, targetBlock]}
    onUpdate={() => undefined}
    onUpdateAsset={() => undefined}
    onAttachImage={() => undefined}
    onRemoveImage={() => undefined}
    onClose={() => undefined}
  />);

  assert.match(html, />Target block\s*</);
  assert.match(html, /value="block-key-idea" selected=""/);
  assert.match(html, /Key idea \(callout\)/);
  assert.doesNotMatch(html, /Target block ID/);
});

test("renders a safe external action with visible accessible text and decorative symbol", () => {
  const html = renderToStaticMarkup(<ButtonBlockView block={buttonBlock()} mode="preview" />);
  assert.match(html, /data-button-style="secondary"/);
  assert.match(html, /data-button-alignment="center"/);
  assert.match(html, /href="https:\/\/example\.com\/worked-example"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /lesson-button-symbol" aria-hidden="true"/);
  assert.match(html, />Open worked example</);

  const unsafe = buttonBlock();
  unsafe.interactions = [{ ...unsafe.interactions![0], url: "javascript:alert(1)" }];
  const unsafeHtml = renderToStaticMarkup(<ButtonBlockView block={unsafe} mode="preview" />);
  assert.doesNotMatch(unsafeHtml, /href=|javascript:/);
  assert.match(unsafeHtml, /disabled=""/);
});

test("renders focus, highlight, and modal controls with their accessibility state", () => {
  const base = buttonBlock();
  const focus = { ...base, interactions: [{ ...base.interactions![0], action: "focus" as const, url: undefined }] };
  const focusHtml = renderToStaticMarkup(<ButtonBlockView block={focus} mode="preview" focusActive onActivate={() => undefined} />);
  assert.match(focusHtml, /aria-pressed="true"/);

  const reveal = { ...base, interactions: [{ ...base.interactions![0], action: "toggle-note" as const, url: undefined, targetId: "block-note" }] };
  const revealHtml = renderToStaticMarkup(<ButtonBlockView block={reveal} mode="preview" expanded onActivate={() => undefined} />);
  assert.match(revealHtml, /aria-pressed="true"/);
  assert.doesNotMatch(revealHtml, /aria-expanded=/);
  assert.match(revealHtml, /aria-controls="block-note"/);

  const modal = { ...base, interactions: [{ ...base.interactions![0], action: "open-modal" as const, url: undefined, targetId: "block-modal" }] };
  const modalHtml = renderToStaticMarkup(<ButtonBlockView block={modal} mode="preview" onActivate={() => undefined} />);
  assert.match(modalHtml, /aria-haspopup="dialog"/);
  assert.match(modalHtml, /aria-controls="lesson-action-dialog-block-modal"/);
});

test("button authoring replaces only the first click interaction", () => {
  const block = buttonBlock();
  block.interactions!.push({
    id: "interaction-secondary",
    trigger: "click",
    action: "focus",
    label: "Secondary action",
  });
  const modal = createButtonClickInteraction(block, "open-modal", block.interactions![0]);
  const updated = replaceFirstButtonClickInteraction(block, { ...modal, targetId: "block-details" });
  assert.equal(updated.interactions?.length, 2);
  assert.equal(updated.interactions?.[0].action, "open-modal");
  assert.equal(updated.interactions?.[0].targetId, "block-details");
  assert.equal(updated.interactions?.[1].id, "interaction-secondary");
});

test("text settings show a non-blocking word count and long-reading guidance", () => {
  const textBlock = structuredClone(starterLessonDocument.blocks.find((block) => block.kind === "text"));
  assert.ok(textBlock?.kind === "text");
  textBlock.body = Array.from({ length: 301 }, () => "word").join(" ");
  const html = renderToStaticMarkup(<BlockInspector
    block={textBlock}
    onUpdate={() => undefined}
    onUpdateAsset={() => undefined}
    onAttachImage={() => undefined}
    onRemoveImage={() => undefined}
    onClose={() => undefined}
  />);
  assert.match(html, /301 words/);
  assert.match(html, /Consider splitting it into another text block/);
});

test("the lesson canvas renders Button blocks as authored controls rather than prose", () => {
  const block = buttonBlock();
  block.title = "Internal authoring title";
  block.body = "Internal authoring guidance";
  const document = structuredClone(starterLessonDocument);
  document.title = "Button runtime";
  document.blocks = [block];
  const contentSection = document.sections.find((section) => section.type === "content");
  assert.ok(contentSection?.type === "content");
  contentSection.blockIds = [block.id];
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
  assert.match(html, /lesson-button lesson-button-secondary/);
  assert.match(html, />Open worked example</);
  assert.match(html, /href="https:\/\/example\.com\/worked-example"/);
  assert.doesNotMatch(html, /Internal authoring title|Internal authoring guidance/);
});

test("deleting a target clears dependent Button target IDs in the same block update", () => {
  const target = structuredClone(starterLessonDocument.blocks[0]);
  target.id = "target-note";
  const dependent = buttonBlock();
  dependent.id = "dependent-button";
  dependent.interactions = [
    { id: "focus-target", trigger: "click", action: "focus", label: "Focus", targetId: target.id },
    { id: "modal-target", trigger: "click", action: "open-modal", label: "Modal", targetId: target.id },
  ];
  const unaffected = buttonBlock();
  unaffected.id = "unaffected-button";
  unaffected.interactions = [{
    id: "other-target",
    trigger: "click",
    action: "focus",
    label: "Other",
    targetId: "another-block",
  }];

  const next = removeBlockAndClearInteractionTargets([target, dependent, unaffected], target.id);
  assert.equal(next.some((block) => block.id === target.id), false);
  const repaired = next.find((block) => block.id === dependent.id);
  assert.ok(repaired?.kind === "button");
  assert.deepEqual(repaired.interactions?.map((interaction) => interaction.targetId), [undefined, undefined]);
  const preserved = next.find((block) => block.id === unaffected.id);
  assert.ok(preserved?.kind === "button");
  assert.equal(preserved.interactions?.[0].targetId, "another-block");
});

test("modal actions render a labelled, dismissible dialog surface", () => {
  const target = structuredClone(starterLessonDocument.blocks[0]);
  target.id = "modal-details";
  target.title = "Worked example details";
  const html = renderToStaticMarkup(<LessonActionModal target={target} opener={null} onClose={() => undefined} />);
  assert.match(html, /id="lesson-action-dialog-modal-details"/);
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-labelledby="lesson-action-dialog-modal-details-title"/);
  assert.match(html, /aria-label="Close dialog"/);
  assert.match(html, />Worked example details</);
});
