"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  BLOCK_LIBRARY_GROUPS,
  type BlockDefinition,
} from "./block-registry";
import { INTERACTION_ACTION_OPTIONS } from "./block-interaction-editor";
import {
  type AssetIntent,
  type BlockKind,
  type LessonBlock,
  type LessonTheme,
} from "./lesson-document";
import {
  getLessonThemePreset,
  getLessonThemePresetId,
  LESSON_THEME_PRESETS,
  type LessonThemePresetId,
} from "./lesson-themes";

export type AuthoringTool =
  | "blocks"
  | "design"
  | "assets"
  | "interactions"
  | "pages"
  | "settings";

export interface BlockInsertionDestination {
  sectionId: string;
  sectionTitle: string;
  positionLabel: string;
}

export interface AuthoringContextDrawerProps {
  activeTool: AuthoringTool | null;
  onClose: () => void;
  onInsertBlock: (kind: BlockKind) => void;
  onInsertBlocks: (kinds: readonly BlockKind[]) => void;
  insertionDestination?: BlockInsertionDestination;
  allowedBlockKinds?: readonly BlockKind[];
  onOpenAi: () => void;
  theme: LessonTheme;
  onThemeChange: (presetId: LessonThemePresetId) => void;
  selectedBlock?: LessonBlock;
}

type LibraryTab = "blocks" | "patterns" | "my-blocks";

const TOOL_COPY: Record<
  AuthoringTool,
  { eyebrow: string; title: string; description: string }
> = {
  blocks: {
    eyebrow: "Create",
    title: "Blocks",
    description: "Add a single block, a teaching pattern, or a saved block.",
  },
  design: {
    eyebrow: "Appearance",
    title: "Design",
    description: "Set the lesson theme, typography, and interface tokens.",
  },
  assets: {
    eyebrow: "Media",
    title: "Assets",
    description: "Plan purposeful images, video, and reviewed embeds.",
  },
  interactions: {
    eyebrow: "Behaviour",
    title: "Interactions",
    description: "Choose what learners can reveal, focus, open, or visit.",
  },
  pages: {
    eyebrow: "Structure",
    title: "Pages",
    description: "Select, add, rename, and reorder the pages in this lesson.",
  },
  settings: {
    eyebrow: "Quality",
    title: "Settings",
    description: "Check accessibility, learner controls, and publishing rules.",
  },
};

const LIBRARY_TABS: readonly { id: LibraryTab; label: string }[] = [
  { id: "blocks", label: "Blocks" },
  { id: "patterns", label: "Patterns" },
  { id: "my-blocks", label: "My blocks" },
];

const BLOCK_PATTERNS: readonly {
  id: string;
  label: string;
  description: string;
  kinds: readonly BlockKind[];
}[] = [
  {
    id: "explain-check",
    label: "Explain, emphasise, check",
    description: "A reading block, key idea, and quick mathematics check.",
    kinds: ["text", "callout", "question"],
  },
  {
    id: "visual-walkthrough",
    label: "Visual walkthrough",
    description: "Introduce an idea, show a purposeful image, then add guidance.",
    kinds: ["text", "image", "callout"],
  },
  {
    id: "watch-practise",
    label: "Watch and practise",
    description: "Pair a captioned explanation with a prompt and knowledge check.",
    kinds: ["video", "callout", "question"],
  },
] as const;

const ASSET_INTENT_TEMPLATES = [
  {
    id: "asset-intent-image",
    kind: "image",
    status: "placeholder",
    purpose: "Explain a relationship, process, or worked step visually.",
    description: "Plan the visual before sourcing it, then add meaningful alternative text.",
    aspectRatio: "16:9",
    altTextDraft: "Required before publishing",
  },
  {
    id: "asset-intent-video",
    kind: "video",
    status: "placeholder",
    purpose: "Model a process that benefits from movement or narration.",
    description: "Keep the clip concise and provide captions or a full transcript.",
    aspectRatio: "16:9",
    transcriptRequired: true,
  },
] as const satisfies readonly AssetIntent[];

function BlockAnatomyPreview({
  definition,
}: {
  definition: BlockDefinition;
}) {
  const commonProps = {
    className: `block-anatomy-preview preview-${definition.previewKind}`,
    "data-preview-kind": definition.previewKind,
    role: "img",
    "aria-label": `${definition.label} block layout preview`,
  } as const;

  let anatomy: ReactNode;

  switch (definition.previewKind) {
    case "text-lines":
      anatomy = (
        <span className="preview-text-anatomy" aria-hidden="true">
          <span className="preview-line preview-line-heading" />
          <span className="preview-line preview-line-long" />
          <span className="preview-line preview-line-medium" />
        </span>
      );
      break;
    case "callout-card":
      anatomy = (
        <span className="preview-callout-anatomy" aria-hidden="true">
          <span className="preview-callout-accent" />
          <span className="preview-callout-copy">
            <span className="preview-line preview-line-short" />
            <span className="preview-line preview-line-medium" />
          </span>
        </span>
      );
      break;
    case "image-frame":
      anatomy = (
        <span className="preview-image-anatomy" aria-hidden="true">
          <span className="preview-image-surface">
            <span className="preview-image-sun" />
            <span className="preview-image-horizon" />
          </span>
          <span className="preview-line preview-caption-line" />
        </span>
      );
      break;
    case "video-player":
      anatomy = (
        <span className="preview-video-anatomy" aria-hidden="true">
          <span className="preview-video-screen">
            <span className="preview-play-button">Play</span>
          </span>
          <span className="preview-video-timeline" />
        </span>
      );
      break;
    case "embed-frame":
      anatomy = (
        <span className="preview-embed-anatomy" aria-hidden="true">
          <span className="preview-browser-bar">
            <span />
            <span />
            <span />
          </span>
          <span className="preview-embed-body">
            <span className="preview-line preview-line-long" />
            <span className="preview-line preview-line-short" />
          </span>
        </span>
      );
      break;
    case "code-panel":
      anatomy = (
        <span className="preview-code-anatomy" aria-hidden="true">
          <span className="preview-code-line preview-code-line-one" />
          <span className="preview-code-line preview-code-line-two" />
          <span className="preview-code-line preview-code-line-three" />
        </span>
      );
      break;
    case "question-field":
      anatomy = (
        <span className="preview-question-anatomy" aria-hidden="true">
          <span className="preview-line preview-line-long" />
          <span className="preview-answer-field" />
          <span className="preview-check-button" />
        </span>
      );
      break;
    case "button-control":
      anatomy = (
        <span className="preview-button-anatomy" aria-hidden="true">
          <span className="preview-line preview-line-medium" />
          <span className="preview-action-button"><span>Action</span><i>{"\u2192"}</i></span>
        </span>
      );
      break;
    default: {
      const unhandledPreview: never = definition.previewKind;
      anatomy = unhandledPreview;
    }
  }

  return <span {...commonProps}>{anatomy}</span>;
}

function EmptyLibraryResult({ children }: { children: ReactNode }) {
  return (
    <div className="authoring-empty-state" role="status">
      <span className="authoring-empty-state-mark" aria-hidden="true">
        Search
      </span>
      <p>{children}</p>
    </div>
  );
}

function BlocksContext({
  onInsertBlock,
  onInsertBlocks,
  insertionDestination,
  allowedBlockKinds,
  onOpenAi,
}: Pick<
  AuthoringContextDrawerProps,
  "onInsertBlock" | "onInsertBlocks" | "insertionDestination" | "allowedBlockKinds" | "onOpenAi"
>) {
  const [activeTab, setActiveTab] = useState<LibraryTab>("blocks");
  const [query, setQuery] = useState("");
  const idPrefix = useId();
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const allowedKinds = useMemo(
    () => allowedBlockKinds ? new Set(allowedBlockKinds) : undefined,
    [allowedBlockKinds],
  );

  const filteredGroups = useMemo(
    () =>
      BLOCK_LIBRARY_GROUPS.map((group) => {
        const categoryMatches = `${group.label} ${group.description}`
          .toLocaleLowerCase()
          .includes(normalizedQuery);
        const blocks = group.blocks.filter((definition) => {
          if (allowedKinds && !allowedKinds.has(definition.kind)) return false;
          return categoryMatches
            ? true
            : `${definition.label} ${definition.description} ${definition.kind}`
                .toLocaleLowerCase()
                .includes(normalizedQuery);
        });
        return { ...group, blocks };
      }).filter((group) => group.blocks.length > 0),
    [allowedKinds, normalizedQuery],
  );

  const filteredPatterns = useMemo(
    () =>
      BLOCK_PATTERNS.filter((pattern) => {
        if (allowedKinds && !pattern.kinds.every((kind) => allowedKinds.has(kind))) return false;
        return `${pattern.label} ${pattern.description}`
          .toLocaleLowerCase()
          .includes(normalizedQuery);
      }),
    [allowedKinds, normalizedQuery],
  );

  const selectAdjacentTab = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % LIBRARY_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + LIBRARY_TABS.length) % LIBRARY_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = LIBRARY_TABS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    setActiveTab(LIBRARY_TABS[nextIndex].id);
    const tabButtons = event.currentTarget.parentElement?.querySelectorAll("button");
    (tabButtons?.item(nextIndex) as HTMLButtonElement | undefined)?.focus();
  };

  const panelId = `${idPrefix}-library-panel`;

  return (
    <div className="blocks-context">
      {insertionDestination && (
        <section
          className="block-insertion-destination"
          aria-label="Block insertion destination"
          data-section-id={insertionDestination.sectionId}
        >
          <span className="block-insertion-destination-mark" aria-hidden="true">+</span>
          <span className="block-insertion-destination-copy">
            <small>Adding to</small>
            <strong>{insertionDestination.sectionTitle}</strong>
            <span>{insertionDestination.positionLabel}</span>
          </span>
        </section>
      )}

      <button className="authoring-ai-action" type="button" onClick={onOpenAi}>
        <span className="authoring-ai-mark" aria-hidden="true">
          AI
        </span>
        <span>
          <strong>Draft with AI</strong>
          <small>Start from outcomes and reviewed source material.</small>
        </span>
      </button>

      <div className="block-library-search">
        <label htmlFor={`${idPrefix}-search`}>Search the block library</label>
        <div className="block-search-field">
          <span aria-hidden="true">Search</span>
          <input
            id={`${idPrefix}-search`}
            type="search"
            data-authoring-initial-focus="true"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search blocks and patterns"
            aria-controls={panelId}
          />
          {query && (
            <button
              type="button"
              className="clear-block-search"
              onClick={() => setQuery("")}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="block-library-tabs" role="tablist" aria-label="Block library">
        {LIBRARY_TABS.map((tab, index) => (
          <button
            key={tab.id}
            id={`${idPrefix}-${tab.id}-tab`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={panelId}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={activeTab === tab.id ? "active" : undefined}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(event) => selectAdjacentTab(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        id={panelId}
        className="block-library-panel"
        role="tabpanel"
        aria-labelledby={`${idPrefix}-${activeTab}-tab`}
      >
        {activeTab === "blocks" && (
          <div className="registered-block-groups">
            {filteredGroups.map((group) => (
              <section className="registered-block-group" key={group.id}>
                <header className="block-category-heading">
                  <h3>{group.label}</h3>
                  <p>{group.description}</p>
                </header>
                <div className="registered-block-grid">
                  {group.blocks.map((definition) => (
                    <button
                      className="registered-block-card"
                      type="button"
                      key={definition.kind}
                      onClick={() => onInsertBlock(definition.kind)}
                    >
                      <BlockAnatomyPreview definition={definition} />
                      <span className="registered-block-copy">
                        <span className="registered-block-title">
                          <span className="registered-block-glyph" aria-hidden="true">
                            {definition.glyph}
                          </span>
                          <strong>{definition.label}</strong>
                        </span>
                        <small>{definition.description}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
            {filteredGroups.length === 0 && (
              <EmptyLibraryResult>
                No registered blocks match &ldquo;{query}&rdquo;.
              </EmptyLibraryResult>
            )}
          </div>
        )}

        {activeTab === "patterns" && (
          <div className="block-pattern-list">
            {filteredPatterns.map((pattern) => (
              <article className="block-pattern-card" key={pattern.id}>
                <div className="block-pattern-anatomy" aria-hidden="true">
                  {pattern.kinds.map((kind, index) => (
                    <span className={`pattern-step pattern-step-${kind}`} key={`${kind}-${index}`} />
                  ))}
                </div>
                <div className="block-pattern-copy">
                  <h3>{pattern.label}</h3>
                  <p>{pattern.description}</p>
                  <span>{pattern.kinds.length} blocks</span>
                </div>
                <button
                  type="button"
                  aria-label={`Insert ${pattern.label} pattern (${pattern.kinds.length} blocks)`}
                  onClick={() => onInsertBlocks(pattern.kinds)}
                >
                  Insert pattern
                </button>
              </article>
            ))}
            {filteredPatterns.length === 0 && (
              <EmptyLibraryResult>
                No teaching patterns match &ldquo;{query}&rdquo;.
              </EmptyLibraryResult>
            )}
          </div>
        )}

        {activeTab === "my-blocks" && (
          <div className="saved-blocks-empty">
            <div className="saved-blocks-example" aria-hidden="true">
              <span className="saved-blocks-star">Saved</span>
              <span className="preview-line preview-line-heading" />
              <span className="preview-line preview-line-medium" />
            </div>
            <h3>No saved blocks yet</h3>
            <p>
              Reusable block saving is not available in this build. When it is ready,
              reviewed blocks will appear here for you and your organisation.
            </p>
            <span className="saved-blocks-coming-soon">Coming soon</span>
          </div>
        )}
      </div>
    </div>
  );
}

function DesignContext({
  theme,
  onThemeChange,
}: Pick<AuthoringContextDrawerProps, "theme" | "onThemeChange">) {
  const inputName = useId();
  const activePreset = getLessonThemePresetId(theme);
  const activeTheme = getLessonThemePreset(activePreset);
  const headingStyle = activeTheme.tokens.headingFont.startsWith("Georgia")
    ? "editorial-serif"
    : activeTheme.tokens.headingFont.startsWith("Arial")
      ? "system"
      : "humanist-sans";
  const blockGap = Number.parseFloat(activeTheme.tokens.blockGap);
  const cardRadius = Number.parseFloat(activeTheme.tokens.cardRadius);
  const contentDensity = blockGap <= 28 ? "compact" : blockGap >= 34 ? "spacious" : "comfortable";
  const cornerStyle = cardRadius === 0 ? "square" : cardRadius >= 16 ? "rounded" : "soft";

  return (
    <form className="design-context" onSubmit={(event) => event.preventDefault()}>
      <section className="theme-layer-card">
        <span className="theme-layer-mark" aria-hidden="true">Theme</span>
        <div>
          <strong>One visual layer, stable blocks</strong>
          <p>Theme tokens style the learner lesson. They cannot change a block&apos;s anatomy or behaviour.</p>
        </div>
      </section>
      <fieldset className="theme-preset-group">
        <legend>Lesson theme</legend>
        <div className="theme-preset-grid">
          {LESSON_THEME_PRESETS.map((preset) => {
            const swatchStyle = {
              "--theme-swatch-accent": preset.theme.accent,
              "--theme-swatch-page": preset.tokens.pageSurface,
              "--theme-swatch-text": preset.tokens.text,
            } as CSSProperties & Record<`--theme-swatch-${string}`, string>;
            return <label className="theme-preset-card" key={preset.id}>
              <input
                type="radio"
                name={`${inputName}-theme`}
                value={preset.id}
                checked={activePreset === preset.id}
                onChange={() => onThemeChange(preset.id)}
              />
              <span className="theme-preset-swatch" style={swatchStyle} aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <strong>{preset.label}</strong>
              <small>{preset.description}</small>
            </label>;
          })}
        </div>
      </fieldset>

      <section className="context-help-text design-title-page-guidance">
        <strong>Title page treatment</strong>
        <p>Select the title page on the canvas to edit its title, cover image, gradient, pattern and motif.</p>
      </section>

      <fieldset className="design-token-group" disabled>
        <legend>Theme-managed tokens</legend>
        <div className="design-token-list">
          <label>
            <span>Accent</span>
            <input type="color" value={activeTheme.theme.accent} readOnly />
            <code>{activeTheme.theme.accent}</code>
          </label>
          <label>
            <span>Surface</span>
            <input type="color" value={activeTheme.theme.surface} readOnly />
            <code>{activeTheme.theme.surface}</code>
          </label>
          <label>
            <span>Text</span>
            <input type="color" value={activeTheme.tokens.text} readOnly />
            <code>{activeTheme.tokens.text}</code>
          </label>
        </div>
      </fieldset>

      <div className="design-control-grid">
        <label>
          <span>Heading type</span>
          <select value={headingStyle} disabled>
            <option value="editorial-serif">Editorial serif</option>
            <option value="humanist-sans">Humanist sans</option>
            <option value="system">System</option>
          </select>
        </label>
        <label>
          <span>Content density</span>
          <select value={contentDensity} disabled>
            <option value="compact">Compact</option>
            <option value="comfortable">Comfortable</option>
            <option value="spacious">Spacious</option>
          </select>
        </label>
        <label>
          <span>Corner style</span>
          <select value={cornerStyle} disabled>
            <option value="square">Square</option>
            <option value="soft">Soft</option>
            <option value="rounded">Rounded</option>
          </select>
        </label>
      </div>
      <p className="context-help-text">
        These tokens apply across the lesson. Per-block styling stays unavailable so registered blocks remain consistent.
      </p>
      <section className="protected-block-contract">
        <div>
          <span aria-hidden="true">Lock</span>
          <strong>Protected block standard</strong>
        </div>
        <ul>
          <li>Block anatomy and content order</li>
          <li>Readable spacing and responsive layout</li>
          <li>Interaction targets and accessibility</li>
        </ul>
        <p>Future theme controls must preserve these guarantees before they are added here.</p>
      </section>
    </form>
  );
}

function AssetsContext({
  onInsertBlock,
  allowedBlockKinds,
}: Pick<AuthoringContextDrawerProps, "onInsertBlock" | "allowedBlockKinds">) {
  const isAllowed = (kind: BlockKind) => !allowedBlockKinds || allowedBlockKinds.includes(kind);
  return (
    <div className="assets-context">
      <section className="asset-intent-section">
        <div className="context-section-heading">
          <h3>Start with intent</h3>
          <p>Describe the learning purpose before choosing media.</p>
        </div>
        <div className="asset-intent-list">
          {ASSET_INTENT_TEMPLATES.filter((intent) => isAllowed(intent.kind)).map((intent) => (
            <article className={`asset-intent-card asset-intent-${intent.kind}`} key={intent.id}>
              <span className="asset-intent-preview" aria-hidden="true">
                {intent.kind === "image" ? "Image" : "Video"}
              </span>
              <div>
                <h4>{intent.kind === "image" ? "Purposeful image" : "Short lesson video"}</h4>
                <p>{intent.purpose}</p>
                <dl>
                  <div>
                    <dt>Frame</dt>
                    <dd>{intent.aspectRatio}</dd>
                  </div>
                  <div>
                    <dt>Required</dt>
                    <dd>{intent.kind === "image" ? "Alt text" : "Transcript"}</dd>
                  </div>
                </dl>
              </div>
              <button type="button" onClick={() => onInsertBlock(intent.kind)}>
                Add {intent.kind}
              </button>
            </article>
          ))}
        </div>
      </section>

      {isAllowed("iframe") && <section className="embed-intent-card">
        <span className="embed-intent-mark" aria-hidden="true">
          Embed
        </span>
        <div>
          <h3>Reviewed web embed</h3>
          <p>Use an HTTPS source, accessible title, and external fallback link.</p>
        </div>
        <button type="button" onClick={() => onInsertBlock("iframe")}>
          Add embed
        </button>
      </section>}

      {isAllowed("image") && <section className="asset-upload-guidance">
        <span aria-hidden="true">+</span>
        <div>
          <strong>Attach files from the image block</strong>
          <small>Add or select an image block, then choose a file or drop it directly onto the selected image.</small>
        </div>
        <button type="button" onClick={() => onInsertBlock("image")}>Add image block</button>
      </section>}
    </div>
  );
}

function InteractionsContext({ selectedBlock }: { selectedBlock?: LessonBlock }) {
  const interactions = selectedBlock?.interactions ?? [];

  return <div className="interactions-context">
    {selectedBlock ? <section className="interaction-context-selection" aria-labelledby="selected-interaction-block">
      <span className="interaction-context-kind" aria-hidden="true">{selectedBlock.kind.slice(0, 1).toUpperCase()}</span>
      <div>
        <small>Selected {selectedBlock.kind} block</small>
        <h3 id="selected-interaction-block">{selectedBlock.kind === "button" ? selectedBlock.label : selectedBlock.title}</h3>
        <p>{interactions.length
          ? `${interactions.length} learner ${interactions.length === 1 ? "action" : "actions"} configured.`
          : "No learner actions configured yet."}</p>
      </div>
    </section> : <section className="interaction-context-empty">
      <span aria-hidden="true">+</span>
      <div>
        <h3>Select a block</h3>
        <p>Choose a text, image, question, media, callout, code, embed, or button block to author its learner actions.</p>
      </div>
    </section>}

    {selectedBlock && <section className="configured-interactions" aria-labelledby="configured-interactions-title">
      <div className="context-section-heading">
        <h3 id="configured-interactions-title">Configured actions</h3>
        <p>Edit labels, destinations, targets, and order in the open Block settings panel.</p>
      </div>
      {interactions.length ? <ol>
        {interactions.map((interaction) => <li key={interaction.id}>
          <span>{INTERACTION_ACTION_OPTIONS.find((option) => option.value === interaction.action)?.label ?? interaction.action}</span>
          <small>{interaction.label || "Label required"}</small>
        </li>)}
      </ol> : <p className="interaction-context-guidance">Use <strong>Add interaction</strong> in Block settings. Each action becomes an explicit keyboard-accessible learner control.</p>}
    </section>}

    <section className="interaction-capability-list" aria-labelledby="interaction-capabilities-title">
      <div className="context-section-heading">
        <h3 id="interaction-capabilities-title">Available actions</h3>
        <p>These behaviors work in Preview and the published lesson package.</p>
      </div>
      <ul>
        {INTERACTION_ACTION_OPTIONS.map((option) => <li key={option.value}>
          <span className={`interaction-type-mark interaction-type-${option.value}`} aria-hidden="true" />
          <span><strong>{option.label}</strong><small>{option.description}</small></span>
        </li>)}
      </ul>
    </section>
  </div>;
}

function SettingsContext() {
  return (
    <form className="settings-context" onSubmit={(event) => event.preventDefault()}>
      <section className="settings-readiness-summary">
        <span>
          <small>Publishing checklist</small>
          <strong>4 of 6 checks complete</strong>
        </span>
        <progress value={4} max={6} aria-label="Four of six publishing checks complete">
          67%
        </progress>
      </section>

      <fieldset className="publishing-checklist">
        <legend>Required before publishing</legend>
        <label>
          <input type="checkbox" defaultChecked />
          <span>
            <strong>Learning outcomes are defined</strong>
            <small>Every lesson has a measurable purpose.</small>
          </span>
        </label>
        <label>
          <input type="checkbox" defaultChecked />
          <span>
            <strong>Images have alternative text</strong>
            <small>Decorative images can be marked to be ignored.</small>
          </span>
        </label>
        <label>
          <input type="checkbox" />
          <span>
            <strong>Video has captions or a transcript</strong>
            <small>One video asset still needs a transcript.</small>
          </span>
        </label>
        <label>
          <input type="checkbox" defaultChecked />
          <span>
            <strong>External links explain their destination</strong>
            <small>Links use HTTPS and retain an accessible label.</small>
          </span>
        </label>
        <label>
          <input type="checkbox" />
          <span>
            <strong>Motion has been reviewed</strong>
            <small>Remove unnecessary animation and respect reduced-motion settings.</small>
          </span>
        </label>
        <label>
          <input type="checkbox" defaultChecked />
          <span>
            <strong>Questions include useful feedback</strong>
            <small>Correct and retry messages guide the learner.</small>
          </span>
        </label>
      </fieldset>

      <fieldset className="learner-setting-list">
        <legend>Learner controls</legend>
        <label>
          <span>
            <strong>Show course progress</strong>
            <small>Display progress by lesson and section.</small>
          </span>
          <input type="checkbox" defaultChecked />
        </label>
        <label>
          <span>
            <strong>Resume last location</strong>
            <small>Return learners to their most recent lesson.</small>
          </span>
          <input type="checkbox" defaultChecked />
        </label>
        <label>
          <span>
            <strong>Allow content zoom</strong>
            <small>Keep text and media usable at 200% zoom.</small>
          </span>
          <input type="checkbox" defaultChecked />
        </label>
      </fieldset>
    </form>
  );
}

function ContextContent({
  activeTool,
  onInsertBlock,
  onInsertBlocks,
  insertionDestination,
  allowedBlockKinds,
  onOpenAi,
  theme,
  onThemeChange,
  selectedBlock,
}: Pick<
  AuthoringContextDrawerProps,
  "activeTool" | "onInsertBlock" | "onInsertBlocks" | "insertionDestination" | "allowedBlockKinds" | "onOpenAi" | "theme" | "onThemeChange" | "selectedBlock"
> & { activeTool: AuthoringTool }) {
  switch (activeTool) {
    case "blocks":
      return <BlocksContext onInsertBlock={onInsertBlock} onInsertBlocks={onInsertBlocks} insertionDestination={insertionDestination} allowedBlockKinds={allowedBlockKinds} onOpenAi={onOpenAi} />;
    case "design":
      return <DesignContext theme={theme} onThemeChange={onThemeChange} />;
    case "assets":
      return <AssetsContext onInsertBlock={onInsertBlock} allowedBlockKinds={allowedBlockKinds} />;
    case "interactions":
      return <InteractionsContext selectedBlock={selectedBlock} />;
    case "pages":
      return null;
    case "settings":
      return <SettingsContext />;
    default: {
      const unhandledTool: never = activeTool;
      return unhandledTool;
    }
  }
}

export function AuthoringContextDrawer({
  activeTool,
  onClose,
  onInsertBlock,
  onInsertBlocks,
  insertionDestination,
  allowedBlockKinds,
  onOpenAi,
  theme,
  onThemeChange,
  selectedBlock,
}: AuthoringContextDrawerProps) {
  const titleId = useId();
  const descriptionId = useId();
  const drawerRef = useRef<HTMLElement>(null);
  const invokerRef = useRef<HTMLElement | null>(null);
  const drawerOpenRef = useRef(false);

  useEffect(() => {
    if (activeTool === null || activeTool === "pages") {
      if (!drawerOpenRef.current) return;

      drawerOpenRef.current = false;
      const invoker = invokerRef.current;
      invokerRef.current = null;
      const activeElement = document.activeElement;
      const focusAlreadyOutside = activeElement instanceof HTMLElement
        && activeElement !== document.body
        && activeElement !== document.documentElement
        && !drawerRef.current?.contains(activeElement);
      if (!focusAlreadyOutside && invoker?.isConnected) invoker.focus({ preventScroll: true });
      return;
    }

    const drawer = drawerRef.current;
    const activeElement = document.activeElement;
    const externalInvoker =
      activeElement instanceof HTMLElement &&
      activeElement !== document.body &&
      activeElement !== document.documentElement &&
      !drawer?.contains(activeElement)
        ? activeElement
        : null;
    if (!drawerOpenRef.current) {
      invokerRef.current = externalInvoker;
      drawerOpenRef.current = true;
    } else if (externalInvoker) {
      invokerRef.current = externalInvoker;
    }

    drawer
      ?.querySelector<HTMLElement>("[data-authoring-initial-focus='true']")
      ?.focus({ preventScroll: true });
  }, [activeTool]);

  useEffect(() => () => {
    if (!drawerOpenRef.current) return;

    drawerOpenRef.current = false;
    const invoker = invokerRef.current;
    invokerRef.current = null;
    const activeElement = document.activeElement;
    const focusAlreadyOutside = activeElement instanceof HTMLElement
      && activeElement !== document.body
      && activeElement !== document.documentElement
      && !drawerRef.current?.contains(activeElement);
    if (!focusAlreadyOutside && invoker?.isConnected) invoker.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (activeTool === null || activeTool === "pages") return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [activeTool, onClose]);

  if (activeTool === null) return null;

  const copy = TOOL_COPY[activeTool];

  return (
    <aside
      ref={drawerRef}
      className={`authoring-context-drawer authoring-context-${activeTool}`}
      data-active-tool={activeTool}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <header className="authoring-context-header">
        <div className="authoring-context-heading">
          <span className="authoring-context-eyebrow">{copy.eyebrow}</span>
          <h2 id={titleId}>{copy.title}</h2>
          <p id={descriptionId}>{copy.description}</p>
        </div>
        <button
          className="authoring-context-close"
          type="button"
          data-authoring-initial-focus={
            activeTool === "blocks" || activeTool === "pages" ? undefined : "true"
          }
          onClick={onClose}
          aria-label={`Close ${copy.title.toLocaleLowerCase()} drawer`}
        >
          <span aria-hidden="true">Close</span>
        </button>
      </header>
      <div className="authoring-context-body">
        <ContextContent
          activeTool={activeTool}
          onInsertBlock={onInsertBlock}
          onInsertBlocks={onInsertBlocks}
          insertionDestination={insertionDestination}
          allowedBlockKinds={allowedBlockKinds}
          onOpenAi={onOpenAi}
          theme={theme}
          onThemeChange={onThemeChange}
          selectedBlock={selectedBlock}
        />
      </div>
    </aside>
  );
}
