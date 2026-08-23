import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthoringContextDrawer } from "../app/authoring-context-drawer";
import { BlockInspector } from "../app/block-settings-panel";
import { createDefaultBlock } from "../app/block-registry";
import { starterLessonDocument } from "../app/lesson-document";

const noop = () => undefined;

test("the block library identifies the exact insertion destination", () => {
  const html = renderToStaticMarkup(<AuthoringContextDrawer
    activeTool="blocks"
    insertionDestination={{
      sectionId: "section-guided-practice",
      sectionTitle: "Guided practice",
      positionLabel: "After Worked example",
    }}
    onClose={noop}
    onInsertBlock={noop}
    onInsertBlocks={noop}
    onOpenAi={noop}
    theme={starterLessonDocument.theme}
    onThemeChange={noop}
  />);

  assert.match(html, /aria-label="Block insertion destination"/);
  assert.match(html, /data-section-id="section-guided-practice"/);
  assert.match(html, /<small>Adding to<\/small><strong>Guided practice<\/strong><span>After Worked example<\/span>/);
});

test("the block drawer gives initial focus to search without marking its close button", () => {
  const html = renderToStaticMarkup(<AuthoringContextDrawer
    activeTool="blocks"
    onClose={noop}
    onInsertBlock={noop}
    onInsertBlocks={noop}
    onOpenAi={noop}
    theme={starterLessonDocument.theme}
    onThemeChange={noop}
  />);

  assert.match(html, /<input[^>]*type="search"[^>]*data-authoring-initial-focus="true"/);
  assert.doesNotMatch(html, /class="authoring-context-close"[^>]*data-authoring-initial-focus/);
  assert.equal(html.match(/data-authoring-initial-focus="true"/g)?.length, 1);
});

test("non-block drawers give initial focus to their close control", () => {
  const html = renderToStaticMarkup(<AuthoringContextDrawer
    activeTool="design"
    onClose={noop}
    onInsertBlock={noop}
    onInsertBlocks={noop}
    onOpenAi={noop}
    theme={starterLessonDocument.theme}
    onThemeChange={noop}
  />);

  assert.match(html, /class="authoring-context-close"[^>]*data-authoring-initial-focus="true"/);
  assert.equal(html.match(/data-authoring-initial-focus="true"/g)?.length, 1);
});

test("the separate pages drawer is not assigned an authoring drawer focus target", () => {
  const html = renderToStaticMarkup(<AuthoringContextDrawer
    activeTool="pages"
    onClose={noop}
    onInsertBlock={noop}
    onInsertBlocks={noop}
    onOpenAi={noop}
    theme={starterLessonDocument.theme}
    onThemeChange={noop}
  />);

  assert.doesNotMatch(html, /data-authoring-initial-focus/);
});

test("the block inspector offers only compatible page destinations", () => {
  const html = renderToStaticMarkup(<BlockInspector
    block={createDefaultBlock("question")}
    currentSectionId="section-content"
    compatibleSectionOptions={[
      { sectionId: "section-content", label: "Teaching content" },
      { sectionId: "section-practice", label: "Guided practice" },
    ]}
    onMove={noop}
    onUpdate={noop}
    onUpdateAsset={noop}
    onAttachImage={noop}
    onRemoveImage={noop}
    onClose={noop}
  />);

  assert.match(html, /aria-label="Block page placement"/);
  assert.match(html, /<span>Page placement<\/span><select>/);
  assert.match(html, /<option value="section-content" selected="">Teaching content<\/option>/);
  assert.match(html, /<option value="section-practice">Guided practice<\/option>/);
  assert.match(html, /move this block to its end/);
});

test("the placement selector is disabled when no other compatible page exists", () => {
  const html = renderToStaticMarkup(<BlockInspector
    block={createDefaultBlock("video")}
    currentSectionId="section-content"
    compatibleSectionOptions={[
      { sectionId: "section-content", label: "Teaching content" },
    ]}
    onMove={noop}
    onUpdate={noop}
    onUpdateAsset={noop}
    onAttachImage={noop}
    onRemoveImage={noop}
    onClose={noop}
  />);

  assert.match(html, /<select disabled="">/);
  assert.match(html, /only page that accepts this block type/);
});

test("block inspectors expose semantic tone and code presentation controls", () => {
  const callout = createDefaultBlock("callout");
  const calloutHtml = renderToStaticMarkup(<BlockInspector
    block={callout}
    onUpdate={noop}
    onUpdateAsset={noop}
    onAttachImage={noop}
    onRemoveImage={noop}
    onClose={noop}
  />);
  assert.match(calloutHtml, /<label>Tone<select>/);
  assert.match(calloutHtml, /<option value="idea" selected="">Idea<\/option>/);
  assert.match(calloutHtml, /<option value="warning">Important<\/option>/);

  const code = createDefaultBlock("code");
  code.variant = "formula";
  const codeHtml = renderToStaticMarkup(<BlockInspector
    block={code}
    onUpdate={noop}
    onUpdateAsset={noop}
    onAttachImage={noop}
    onRemoveImage={noop}
    onClose={noop}
  />);
  assert.match(codeHtml, /class="block-setting-field"><span>Presentation<\/span><select>/);
  assert.match(codeHtml, /<option value="formula" selected="">Formula<\/option>/);
  assert.match(codeHtml, /class="block-setting-field"><span>Notation label<\/span><input/);
});
