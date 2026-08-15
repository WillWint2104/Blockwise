import type { BlockInteraction, LessonBlock } from "./lesson-document";
import { normalizeOptionalHttpsUrl } from "./media-authoring";

export type ResolvedBlockInteraction = {
  interaction: BlockInteraction;
  label: string;
  ready: boolean;
  targetId?: string;
  externalUrl?: string;
};

function fallbackInteractionLabel(block: LessonBlock, interaction: BlockInteraction): string {
  if (interaction.action === "focus") return `Focus on ${block.title}`;
  if (interaction.action === "toggle-note") return `Highlight ${block.title}`;
  if (interaction.action === "open-modal") return `Open ${block.title}`;
  return `Open link from ${block.title}`;
}

/**
 * Resolves the same safety and target rules used by the learner runtime without
 * allowing an incomplete draft interaction to become an unsafe control.
 */
export function resolveBlockInteraction(
  block: LessonBlock,
  interaction: BlockInteraction,
  availableBlockIds: ReadonlySet<string>,
): ResolvedBlockInteraction {
  const label = interaction.label.trim() || fallbackInteractionLabel(block, interaction);

  if (interaction.action === "open-link") {
    const normalized = normalizeOptionalHttpsUrl(interaction.url ?? "");
    const externalUrl = normalized.ok ? normalized.url : undefined;
    return { interaction, label, externalUrl, ready: Boolean(externalUrl) };
  }

  const requestedTargetId = interaction.targetId?.trim();
  const targetId = interaction.action === "focus"
    ? requestedTargetId || block.id
    : requestedTargetId;

  return {
    interaction,
    label,
    targetId,
    ready: Boolean(targetId && availableBlockIds.has(targetId)),
  };
}

export function BlockInteractionControls({
  block,
  availableBlockIds,
  focusedBlockId,
  highlightedBlockIds,
  onActivate,
}: {
  block: LessonBlock;
  availableBlockIds: ReadonlySet<string>;
  focusedBlockId: string | null;
  highlightedBlockIds: ReadonlySet<string>;
  onActivate: (interaction: BlockInteraction, trigger: HTMLElement) => void;
}) {
  // A Button block's first click interaction is already represented by its
  // authored, styled control. Rendering chips as well would create duplicate
  // learner actions.
  if (block.kind === "button") return null;

  const interactions = (block.interactions ?? [])
    .filter((interaction) => interaction.trigger === "click")
    .map((interaction) => resolveBlockInteraction(block, interaction, availableBlockIds));
  if (!interactions.length) return null;

  return <div
    className="block-interaction-controls"
    role="group"
    aria-label={`Interactions for ${block.title}`}
  >
    {interactions.map(({ interaction, label, ready, targetId, externalUrl }) => {
      const sharedProps = {
        className: "interaction-hint",
        "data-interaction-id": interaction.id,
        "data-lesson-action": interaction.action,
        "data-action-target": targetId,
      };

      if (interaction.action === "open-link" && externalUrl) {
        return <a
          {...sharedProps}
          key={interaction.id}
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
        >{label}<span className="sr-only"> (opens in a new tab)</span></a>;
      }

      const pressed = interaction.action === "focus"
        ? focusedBlockId === targetId
        : interaction.action === "toggle-note"
          ? Boolean(targetId && highlightedBlockIds.has(targetId))
          : undefined;
      const controlledId = interaction.action === "toggle-note"
        ? targetId
        : interaction.action === "open-modal" && targetId
          ? `lesson-action-dialog-${targetId}`
          : undefined;

      return <button
        {...sharedProps}
        key={interaction.id}
        type="button"
        disabled={!ready}
        aria-pressed={pressed}
        aria-controls={controlledId}
        aria-haspopup={interaction.action === "open-modal" ? "dialog" : undefined}
        onClick={ready ? (event) => onActivate(interaction, event.currentTarget) : undefined}
      >{label}</button>;
    })}
  </div>;
}
