"use client";

import { useState } from "react";
import type {
  BlockInteraction,
  InteractionAction,
  LessonBlock,
} from "./lesson-document";
import { normalizeOptionalHttpsUrl } from "./media-authoring";

export type BlockInteractionEditorProps = {
  block: LessonBlock;
  availableBlocks?: readonly LessonBlock[];
  onUpdate: (block: LessonBlock, historyGroup?: string) => void;
};

export const INTERACTION_ACTION_OPTIONS: readonly {
  value: InteractionAction;
  label: string;
  description: string;
}[] = [
  {
    value: "focus",
    label: "Reading focus",
    description: "Dim surrounding content and keep one block in view.",
  },
  {
    value: "toggle-note",
    label: "Highlight a block",
    description: "Show or hide emphasis on a related block.",
  },
  {
    value: "open-link",
    label: "Open external link",
    description: "Open a secure resource in a new browser tab.",
  },
  {
    value: "open-modal",
    label: "Open modal",
    description: "Present another block in a focused dialog.",
  },
] as const;

const DEFAULT_INTERACTION_LABELS: Record<InteractionAction, string> = {
  focus: "Focus this block",
  "toggle-note": "Highlight related note",
  "open-link": "Open resource",
  "open-modal": "Open details",
};

function interactionUsesTarget(action: InteractionAction): boolean {
  return action === "focus" || action === "toggle-note" || action === "open-modal";
}

function createInteractionId(block: LessonBlock): string {
  const existingIds = new Set((block.interactions ?? []).map((interaction) => interaction.id));
  const base = `interaction-${block.id}-click`;
  if (!existingIds.has(base)) return base;
  let suffix = 2;
  while (existingIds.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export function createBlockInteraction(
  block: LessonBlock,
  action: InteractionAction = "focus",
): BlockInteraction {
  return {
    id: createInteractionId(block),
    trigger: "click",
    action,
    label: block.kind === "button"
      ? block.label.trim() || DEFAULT_INTERACTION_LABELS[action]
      : DEFAULT_INTERACTION_LABELS[action],
  };
}

export function changeBlockInteractionAction(
  interaction: BlockInteraction,
  action: InteractionAction,
): BlockInteraction {
  const labelWasDefault = interaction.label === DEFAULT_INTERACTION_LABELS[interaction.action];
  const next: BlockInteraction = {
    id: interaction.id,
    trigger: "click",
    action,
    label: labelWasDefault ? DEFAULT_INTERACTION_LABELS[action] : interaction.label,
  };
  if (action === "open-link" && interaction.action === "open-link" && interaction.url) {
    next.url = interaction.url;
  }
  if (interactionUsesTarget(action) && interaction.targetId) {
    next.targetId = interaction.targetId;
  }
  return next;
}

export function updateBlockInteractionUrl(
  interaction: BlockInteraction,
  rawUrl: string,
): { ok: true; interaction: BlockInteraction } | { ok: false; error: string } {
  const result = normalizeOptionalHttpsUrl(rawUrl);
  if (!result.ok) return result;
  return {
    ok: true,
    interaction: { ...interaction, url: result.url },
  };
}

export function reorderBlockInteractions(
  interactions: readonly BlockInteraction[],
  fromIndex: number,
  toIndex: number,
): BlockInteraction[] {
  if (
    fromIndex < 0
    || toIndex < 0
    || fromIndex >= interactions.length
    || toIndex >= interactions.length
    || fromIndex === toIndex
  ) return [...interactions];
  const next = [...interactions];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function SecureInteractionLinkField({
  interaction,
  onCommit,
}: {
  interaction: BlockInteraction;
  onCommit: (interaction: BlockInteraction) => void;
}) {
  const [draft, setDraft] = useState(interaction.url ?? "");
  const [error, setError] = useState("");
  const commit = () => {
    const result = updateBlockInteractionUrl(interaction, draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError("");
    onCommit(result.interaction);
  };

  return <div className="block-interaction-field">
    <label htmlFor={`${interaction.id}-url`}>HTTPS destination</label>
    <div className="source-commit-row">
      <input
        id={`${interaction.id}-url`}
        type="url"
        inputMode="url"
        value={draft}
        placeholder="https://example.com/resource"
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={`${interaction.id}-url-help${error ? ` ${interaction.id}-url-error` : ""}`}
        onChange={(event) => {
          setDraft(event.target.value);
          setError("");
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
        }}
      />
      <button type="button" onClick={commit}>Apply</button>
    </div>
    <small id={`${interaction.id}-url-help`}>Only complete HTTPS links without embedded credentials are saved.</small>
    {error && <small className="setting-error" id={`${interaction.id}-url-error`} role="alert">{error}</small>}
  </div>;
}

function InteractionTargetField({
  block,
  interaction,
  availableBlocks,
  onChange,
}: {
  block: LessonBlock;
  interaction: BlockInteraction;
  availableBlocks: readonly LessonBlock[];
  onChange: (targetId?: string) => void;
}) {
  const optionalSelfTarget = interaction.action === "focus";
  const targetBlocks = availableBlocks.filter((candidate) => candidate.id !== block.id);
  const targetIsMissing = Boolean(
    interaction.targetId
      && interaction.targetId !== block.id
      && !targetBlocks.some((candidate) => candidate.id === interaction.targetId),
  );
  const helpId = `${interaction.id}-target-help`;

  return <div className="block-interaction-field">
    <label htmlFor={`${interaction.id}-target`}>
      Target block {optionalSelfTarget && <small>Optional</small>}
    </label>
    <select
      id={`${interaction.id}-target`}
      value={interaction.targetId ?? ""}
      aria-describedby={helpId}
      onChange={(event) => onChange(event.target.value || undefined)}
    >
      <option value="">{optionalSelfTarget ? "This block (default)" : "Select a block"}</option>
      {interaction.targetId === block.id && <option value={block.id}>This block</option>}
      {targetIsMissing && <option value={interaction.targetId}>Missing block ({interaction.targetId})</option>}
      {targetBlocks.map((candidate) => <option value={candidate.id} key={candidate.id}>
        {candidate.title.trim() || "Untitled block"} ({candidate.kind})
      </option>)}
    </select>
    <small id={helpId}>{optionalSelfTarget
      ? "Leave this set to the current block, or focus a different block."
      : targetBlocks.length
        ? "Choose the lesson block this action should present."
        : "Add another lesson block before choosing a target."}</small>
  </div>;
}

export function BlockInteractionEditor({
  block,
  availableBlocks = [],
  onUpdate,
}: BlockInteractionEditorProps) {
  const interactions = block.interactions ?? [];
  const updateInteractions = (next: BlockInteraction[], historyGroup: string) => {
    onUpdate({ ...block, interactions: next.length ? next : undefined } as LessonBlock, historyGroup);
  };
  const updateInteraction = (index: number, next: BlockInteraction, historyGroup: string) => {
    updateInteractions(interactions.map((interaction, candidateIndex) => (
      candidateIndex === index ? next : interaction
    )), historyGroup);
  };
  const moveInteraction = (index: number, direction: -1 | 1) => {
    const destination = index + direction;
    if (destination < 0 || destination >= interactions.length) return;
    updateInteractions(reorderBlockInteractions(interactions, index, destination), "interaction-order");
  };

  return <section className="block-interaction-editor" aria-labelledby={`${block.id}-interactions-heading`}>
    <div className="block-interaction-editor-head">
      <span>
        <strong id={`${block.id}-interactions-heading`}>Interactions</strong>
        <small>Actions appear as accessible learner controls in Preview and published lessons.</small>
      </span>
      <em>{interactions.length}</em>
    </div>

    {interactions.length === 0
      ? <div className="empty-interactions">
        <strong>No interaction yet</strong>
        <small>Add a click action without changing the block content.</small>
      </div>
      : <div className="block-interaction-list">
        {interactions.map((interaction, index) => {
          const actionOption = INTERACTION_ACTION_OPTIONS.find((option) => option.value === interaction.action);
          return <fieldset className="block-interaction-card" key={interaction.id}>
            <legend>Action {index + 1}: {actionOption?.label ?? interaction.action}</legend>
            <div className="block-interaction-order">
              <span>On click</span>
              <button
                type="button"
                disabled={index === 0}
                aria-label={`Move action ${index + 1} up`}
                onClick={() => moveInteraction(index, -1)}
              >Up</button>
              <button
                type="button"
                disabled={index === interactions.length - 1}
                aria-label={`Move action ${index + 1} down`}
                onClick={() => moveInteraction(index, 1)}
              >Down</button>
              <button
                type="button"
                className="remove"
                aria-label={`Remove action ${index + 1}`}
                onClick={() => updateInteractions(
                  interactions.filter((candidate) => candidate.id !== interaction.id),
                  "interaction-remove",
                )}
              >Remove</button>
            </div>

            <div className="block-interaction-field">
              <label htmlFor={`${interaction.id}-action`}>Action</label>
              <select
                id={`${interaction.id}-action`}
                value={interaction.action}
                aria-describedby={`${interaction.id}-action-help`}
                onChange={(event) => updateInteraction(
                  index,
                  changeBlockInteractionAction(interaction, event.target.value as InteractionAction),
                  `interaction:${interaction.id}:action`,
                )}
              >
                {INTERACTION_ACTION_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
              </select>
              <small id={`${interaction.id}-action-help`}>{actionOption?.description}</small>
            </div>

            <div className="block-interaction-field">
              <label htmlFor={`${interaction.id}-label`}>Learner control label</label>
              <input
                id={`${interaction.id}-label`}
                value={interaction.label}
                onChange={(event) => updateInteraction(
                  index,
                  { ...interaction, label: event.target.value },
                  `interaction:${interaction.id}:label`,
                )}
              />
              <small>Use a short action phrase that makes sense out of context.</small>
            </div>

            {interaction.action === "open-link" && <SecureInteractionLinkField
              key={`${interaction.id}:${interaction.url ?? "empty"}`}
              interaction={interaction}
              onCommit={(next) => updateInteraction(index, next, `interaction:${interaction.id}:url`)}
            />}
            {interactionUsesTarget(interaction.action) && <InteractionTargetField
              block={block}
              interaction={interaction}
              availableBlocks={availableBlocks}
              onChange={(targetId) => updateInteraction(
                index,
                { ...interaction, targetId },
                `interaction:${interaction.id}:target`,
              )}
            />}
          </fieldset>;
        })}
      </div>}

    <button
      className="secondary-button block-interaction-add"
      type="button"
      onClick={() => updateInteractions(
        [...interactions, createBlockInteraction(block)],
        "interaction-add",
      )}
    >+ Add interaction</button>
    {block.kind === "button" && interactions.length > 1 && <p className="block-interaction-help">
      The first action is the Button block&apos;s primary click action.
    </p>}
  </section>;
}
