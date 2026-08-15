import type { ButtonBlock, BlockInteraction } from "./lesson-document";
import { normalizeOptionalHttpsUrl } from "./media-authoring";

export type ButtonClickInteraction = BlockInteraction & { trigger: "click" };

export function getButtonClickInteraction(block: ButtonBlock): ButtonClickInteraction | undefined {
  return block.interactions?.find((interaction) => interaction.trigger === "click") as ButtonClickInteraction | undefined;
}

function buttonContents(block: ButtonBlock) {
  const symbol = block.symbol?.trim();
  return <>{symbol && <span className="lesson-button-symbol" aria-hidden="true">{symbol}</span>}<span>{block.label}</span></>;
}

export function ButtonBlockView({
  block,
  mode,
  focusActive = false,
  expanded = false,
  onActivate,
}: {
  block: ButtonBlock;
  mode: "build" | "preview";
  focusActive?: boolean;
  expanded?: boolean;
  onActivate?: (interaction: ButtonClickInteraction, trigger: HTMLElement) => void;
}) {
  const interaction = getButtonClickInteraction(block);
  const action = interaction?.action;
  const targetId = interaction?.targetId?.trim();
  const normalizedExternalUrl = action === "open-link"
    ? normalizeOptionalHttpsUrl(interaction?.url ?? "")
    : undefined;
  const externalUrl = normalizedExternalUrl?.ok ? normalizedExternalUrl.url : undefined;
  const controlClass = `lesson-button lesson-button-${block.style}`;

  let control;
  if (mode === "build") {
    control = <span className={controlClass} data-button-preview="true">{buttonContents(block)}</span>;
  } else if (action === "open-link" && externalUrl) {
    control = <a className={controlClass} href={externalUrl} target="_blank" rel="noopener noreferrer">{buttonContents(block)}</a>;
  } else {
    const ready = Boolean(
      interaction
      && onActivate
      && (action === "focus" || ((action === "toggle-note" || action === "open-modal") && targetId)),
    );
    control = <button
      className={controlClass}
      type="button"
      disabled={!ready}
      aria-pressed={action === "focus"
        ? focusActive
        : action === "toggle-note"
          ? expanded
          : undefined}
      aria-controls={action === "open-modal" && targetId
        ? `lesson-action-dialog-${targetId}`
        : action === "toggle-note" && targetId
          ? targetId
          : undefined}
      aria-haspopup={action === "open-modal" ? "dialog" : undefined}
      onClick={ready && interaction && onActivate
        ? (event) => onActivate(interaction, event.currentTarget)
        : undefined}
    >{buttonContents(block)}</button>;
  }

  return <div
    className={`lesson-button-row align-${block.alignment}`}
    data-button-style={block.style}
    data-button-alignment={block.alignment}
    data-button-action={action ?? "none"}
  >{control}</div>;
}
