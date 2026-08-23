import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BlockInteractionEditor,
  changeBlockInteractionAction,
  createBlockInteraction,
  reorderBlockInteractions,
  updateBlockInteractionUrl,
} from "../app/block-interaction-editor";
import { createDefaultBlock } from "../app/block-registry";
import { BlockInspector } from "../app/block-settings-panel";
import { AuthoringContextDrawer } from "../app/authoring-context-drawer";
import { starterLessonDocument, type BlockInteraction, type BlockKind } from "../app/lesson-document";

const noop = () => undefined;

test("creates stable, unique self-focus actions for any block", () => {
  const block = createDefaultBlock("text", { id: "block-intro" });
  const first = createBlockInteraction(block);
  block.interactions = [first];
  const second = createBlockInteraction(block);

  assert.deepEqual(first, {
    id: "interaction-block-intro-click",
    trigger: "click",
    action: "focus",
    label: "Focus this block",
  });
  assert.equal(second.id, "interaction-block-intro-click-2");
  assert.equal(second.targetId, undefined);
});

test("changes action without retaining fields that belong to another action", () => {
  const link: BlockInteraction = {
    id: "interaction-source",
    trigger: "click",
    action: "open-link",
    label: "Open resource",
    url: "https://example.com/source",
  };
  const modal = changeBlockInteractionAction(link, "open-modal");
  assert.equal(modal.label, "Open details");
  assert.equal(modal.url, undefined);
  assert.equal(modal.targetId, undefined);

  const custom = changeBlockInteractionAction({
    ...modal,
    label: "Read the worked example",
    targetId: "block-worked-example",
  }, "focus");
  assert.equal(custom.label, "Read the worked example");
  assert.equal(custom.targetId, "block-worked-example");
});

test("accepts only credential-free HTTPS interaction destinations", () => {
  const interaction = createBlockInteraction(createDefaultBlock("text", { id: "block-link" }), "open-link");
  const unsafe = updateBlockInteractionUrl(interaction, "javascript:alert(1)");
  assert.equal(unsafe.ok, false);
  if (!unsafe.ok) assert.match(unsafe.error, /complete HTTPS URL/);

  const credentialed = updateBlockInteractionUrl(interaction, "https://person:secret@example.com/private");
  assert.equal(credentialed.ok, false);

  const safe = updateBlockInteractionUrl(interaction, " https://example.com/resource ");
  assert.equal(safe.ok, true);
  if (safe.ok) assert.equal(safe.interaction.url, "https://example.com/resource");
});

test("reorders actions without mutating the stored array", () => {
  const block = createDefaultBlock("text", { id: "block-order" });
  const first = createBlockInteraction(block, "focus");
  block.interactions = [first];
  const second = createBlockInteraction(block, "open-link");
  const original = [first, second];
  const reordered = reorderBlockInteractions(original, 1, 0);

  assert.deepEqual(original.map((interaction) => interaction.id), [first.id, second.id]);
  assert.deepEqual(reordered.map((interaction) => interaction.id), [second.id, first.id]);
});

test("renders accessible action, label, URL, target, order, and remove controls", () => {
  const block = createDefaultBlock("text", { id: "block-reading", title: "Reading explanation" });
  const target = createDefaultBlock("callout", { id: "block-key-note", title: "Key note" });
  block.interactions = [
    {
      id: "interaction-link",
      trigger: "click",
      action: "open-link",
      label: "Open the source",
      url: "https://example.com/source",
    },
    {
      id: "interaction-note",
      trigger: "click",
      action: "toggle-note",
      label: "Highlight the key note",
      targetId: target.id,
    },
  ];
  const html = renderToStaticMarkup(<BlockInteractionEditor
    block={block}
    availableBlocks={[block, target]}
    onUpdate={noop}
  />);

  assert.match(html, /aria-labelledby="block-reading-interactions-heading"/);
  assert.match(html, /<fieldset class="block-interaction-card"/);
  assert.match(html, /<legend>Action 1: Open external link<\/legend>/);
  assert.match(html, /<label for="interaction-link-label">Learner control label<\/label>/);
  assert.match(html, /type="url" inputMode="url"/);
  assert.match(html, /Only complete HTTPS links without embedded credentials are saved/);
  assert.match(html, /value="block-key-note" selected=""/);
  assert.match(html, /Key note \(callout\)/);
  assert.match(html, /aria-label="Move action 2 up"/);
  assert.match(html, /aria-label="Remove action 2"/);
});

test("the shared editor supports every registered block kind", () => {
  const kinds: BlockKind[] = ["text", "callout", "image", "video", "iframe", "code", "button", "question"];
  for (const kind of kinds) {
    const block = createDefaultBlock(kind, { id: `block-${kind}` });
    const html = renderToStaticMarkup(<BlockInteractionEditor block={block} onUpdate={noop} />);
    assert.match(html, new RegExp(`${block.id}-interactions-heading`));
    assert.match(html, /\+ Add interaction/);
  }
});

test("the non-Button inspector replaces the old inert cards with the shared editor", () => {
  const block = createDefaultBlock("text", { id: "block-inspector" });
  block.interactions = [createBlockInteraction(block)];
  const html = renderToStaticMarkup(<BlockInspector
    block={block}
    availableBlocks={[block]}
    onUpdate={noop}
    onUpdateAsset={noop}
    onAttachImage={noop}
    onRemoveImage={noop}
    onClose={noop}
  />);

  assert.match(html, /aria-labelledby="block-inspector-interactions-heading"/);
  assert.match(html, /Learner control label/);
  assert.doesNotMatch(html, /class="interaction-card"/);
  assert.doesNotMatch(html, /type="checkbox"[^>]*readOnly/);
});

test("the Interact drawer reflects the selected block without fake controls", () => {
  const block = createDefaultBlock("image", { id: "block-interactive-image", title: "Explore the diagram" });
  block.interactions = [createBlockInteraction(block)];
  const html = renderToStaticMarkup(<AuthoringContextDrawer
    activeTool="interactions"
    selectedBlock={block}
    onClose={noop}
    onInsertBlock={noop}
    onInsertBlocks={noop}
    onOpenAi={noop}
    theme={starterLessonDocument.theme}
    onThemeChange={noop}
  />);

  assert.match(html, /Selected image block/);
  assert.match(html, /Explore the diagram/);
  assert.match(html, /1 learner action configured/);
  assert.match(html, /Focus this block/);
  assert.match(html, /Edit labels, destinations, targets, and order in the open Block settings panel/);
  assert.doesNotMatch(html, /Hover.*Planned/);
  assert.doesNotMatch(html, /type="radio"/);
});
