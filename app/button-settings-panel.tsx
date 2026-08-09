"use client";

import { useState } from "react";
import { MAX_BUTTON_SYMBOL_LENGTH } from "./lesson-document";
import type {
  BlockInteraction,
  ButtonBlock,
  InteractionAction,
  LessonBlock,
} from "./lesson-document";
import { normalizeOptionalHttpsUrl } from "./media-authoring";

const BUTTON_ACTION_OPTIONS: readonly { value: InteractionAction; label: string }[] = [
  { value: "open-link", label: "Open external link" },
  { value: "focus", label: "Reading focus" },
  { value: "toggle-note", label: "Highlight a block" },
  { value: "open-modal", label: "Open modal" },
];

export function replaceFirstButtonClickInteraction(
  block: ButtonBlock,
  next?: BlockInteraction,
): ButtonBlock {
  const interactions = [...(block.interactions ?? [])];
  const clickIndex = interactions.findIndex((interaction) => interaction.trigger === "click");
  if (clickIndex >= 0) {
    if (next) interactions[clickIndex] = next;
    else interactions.splice(clickIndex, 1);
  } else if (next) {
    interactions.push(next);
  }
  return { ...block, interactions: interactions.length ? interactions : undefined };
}

export function createButtonClickInteraction(
  block: ButtonBlock,
  action: InteractionAction,
  current?: BlockInteraction,
): BlockInteraction {
  const interaction: BlockInteraction = {
    id: current?.id ?? `interaction-${block.id}-click`,
    trigger: "click",
    action,
    label: block.label.trim() || "Button action",
  };
  if (action === "open-link" && current?.action === "open-link" && current.url) {
    interaction.url = current.url;
  }
  if ((action === "focus" || action === "toggle-note" || action === "open-modal") && current?.targetId) {
    interaction.targetId = current.targetId;
  }
  return interaction;
}

function ButtonLinkField({
  value,
  onCommit,
}: {
  value?: string;
  onCommit: (url?: string) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [error, setError] = useState("");
  const commit = () => {
    const result = normalizeOptionalHttpsUrl(draft);
    if (!result.ok) { setError(result.error); return; }
    setError("");
    onCommit(result.url);
  };

  return <div className="button-setting-field">
    <span>HTTPS destination</span>
    <div className="source-commit-row">
      <input
        type="url"
        inputMode="url"
        value={draft}
        placeholder="https://example.com/resource"
        aria-label="HTTPS destination"
        aria-invalid={Boolean(error) || undefined}
        onChange={(event) => { setDraft(event.target.value); setError(""); }}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } }}
      />
      <button type="button" onClick={commit}>Apply</button>
    </div>
    <small>Only credential-free HTTPS links are saved.</small>
    {error && <small className="setting-error">{error}</small>}
  </div>;
}

export function ButtonSettings({
  block,
  availableBlocks = [],
  onUpdate,
}: {
  block: ButtonBlock;
  availableBlocks?: readonly LessonBlock[];
  onUpdate: (block: LessonBlock, historyGroup?: string) => void;
}) {
  const interaction = block.interactions?.find((candidate) => candidate.trigger === "click");
  const targetBlocks = availableBlocks.filter((candidate) => candidate.id !== block.id);
  const updateBlock = (patch: Partial<ButtonBlock>, historyGroup: string) => {
    let updated = { ...block, ...patch };
    if (patch.label !== undefined && interaction) {
      updated = replaceFirstButtonClickInteraction(updated, {
        ...interaction,
        label: patch.label.trim() || "Button action",
      });
    }
    onUpdate(updated, historyGroup);
  };
  const updateInteraction = (next?: BlockInteraction, historyGroup = "button-action") => {
    onUpdate(replaceFirstButtonClickInteraction(block, next), historyGroup);
  };

  return <section className="button-settings" aria-label="Button settings">
    <div className="button-settings-head">
      <span className="field-label">BUTTON</span>
      <small>Visible text is the accessible name.</small>
    </div>
    <label className="button-setting-field">
      <span>Label</span>
      <input value={block.label} onChange={(event) => updateBlock({ label: event.target.value }, "button-label")} />
    </label>
    <label className="button-setting-field">
      <span>Short symbol <small>Optional</small></span>
      <input maxLength={MAX_BUTTON_SYMBOL_LENGTH} value={block.symbol ?? ""} onChange={(event) => updateBlock({ symbol: event.target.value || undefined }, "button-symbol")} />
      <small>Up to {MAX_BUTTON_SYMBOL_LENGTH} characters. Symbols are decorative and hidden from assistive technology.</small>
    </label>
    <div className="button-setting-grid">
      <label className="button-setting-field">
        <span>Style</span>
        <select value={block.style} onChange={(event) => updateBlock({ style: event.target.value as ButtonBlock["style"] }, "button-style")}>
          <option value="primary">Primary</option>
          <option value="secondary">Secondary</option>
          <option value="text">Text</option>
        </select>
      </label>
      <label className="button-setting-field">
        <span>Alignment</span>
        <select value={block.alignment} onChange={(event) => updateBlock({ alignment: event.target.value as ButtonBlock["alignment"] }, "button-alignment")}>
          <option value="left">Left</option>
          <option value="center">Centre</option>
          <option value="right">Right</option>
        </select>
      </label>
    </div>

    <div className="divider" />
    <label className="button-setting-field">
      <span>Click action</span>
      <select
        value={interaction?.action ?? "none"}
        onChange={(event) => {
          const value = event.target.value;
          updateInteraction(value === "none" ? undefined : createButtonClickInteraction(block, value as InteractionAction, interaction));
        }}
      >
        <option value="none">No action yet</option>
        {BUTTON_ACTION_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
      </select>
    </label>

    {interaction?.action === "open-link" && <ButtonLinkField
      key={`${interaction.id}:${interaction.url ?? "empty"}`}
      value={interaction.url}
      onCommit={(url) => updateInteraction({ ...interaction, url }, "button-url")}
    />}
    {(interaction?.action === "focus" || interaction?.action === "toggle-note" || interaction?.action === "open-modal") && <label className="button-setting-field">
      <span>Target block {interaction.action === "focus" && <small>Optional</small>}</span>
      <select
        value={interaction.targetId ?? ""}
        onChange={(event) => updateInteraction({ ...interaction, targetId: event.target.value || undefined }, "button-target")}
      >
        <option value="">
          {interaction.action === "focus" ? "This button" : "Select a block"}
        </option>
        {interaction.targetId && !targetBlocks.some((candidate) => candidate.id === interaction.targetId) && (
          <option value={interaction.targetId}>Missing block ({interaction.targetId})</option>
        )}
        {targetBlocks.map((candidate) => (
          <option value={candidate.id} key={candidate.id}>
            {candidate.title.trim() || "Untitled block"} ({candidate.kind})
          </option>
        ))}
      </select>
      <small>{interaction.action === "focus"
        ? "Choose another block, or leave this set to the button itself."
        : targetBlocks.length
          ? "Choose the lesson block this action should highlight."
          : "Add another lesson block before choosing a target."}</small>
    </label>}
  </section>;
}
