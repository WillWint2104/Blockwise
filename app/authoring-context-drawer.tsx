"use client";

import {
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  BLOCK_LIBRARY_GROUPS,
  type BlockDefinition,
} from "./block-registry";
import {
  type AssetIntent,
  type BlockKind,
  type InteractionAction,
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
  | "course"
  | "settings";

export interface AuthoringContextDrawerProps {
  activeTool: AuthoringTool | null;
  onClose: () => void;
  onInsertBlock: (kind: BlockKind) => void;
  onOpenAi: () => void;
  theme: LessonTheme;
  onThemeChange: (presetId: LessonThemePresetId) => void;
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
  course: {
    eyebrow: "Structure",
    title: "Course",
    description: "Review readiness and move into course-level management.",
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

const INTERACTION_OPTIONS = [
  {
    action: "focus",
    label: "Reading focus",
    description: "Bring one block forward and dim surrounding content.",
    destination: "This block",
  },
  {
    action: "toggle-note",
    label: "Reveal a note",
    description: "Show or hide supporting content from a learner-controlled trigger.",
    destination: "Target block",
  },
  {
    action: "open-modal",
    label: "Open a window",
    description: "Present deeper content in a focused, dismissible dialog.",
    destination: "Target block",
  },
  {
    action: "open-link",
    label: "Open a link",
    description: "Visit a reviewed HTTPS resource with a clear destination label.",
    destination: "Secure URL",
  },
] as const satisfies readonly {
  action: InteractionAction;
  label: string;
  description: string;
  destination: string;
}[];

const PLANNED_INTERACTIONS = [
  "Tooltip",
  "Play audio",
  "Scroll to anchor",
  "Drag and drop",
] as const;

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
  onOpenAi,
}: Pick<AuthoringContextDrawerProps, "onInsertBlock" | "onOpenAi">) {
  const [activeTab, setActiveTab] = useState<LibraryTab>("blocks");
  const [query, setQuery] = useState("");
  const idPrefix = useId();
  const normalizedQuery = query.trim().toLocaleLowerCase();

  const filteredGroups = useMemo(
    () =>
      BLOCK_LIBRARY_GROUPS.map((group) => {
        const categoryMatches = `${group.label} ${group.description}`
          .toLocaleLowerCase()
          .includes(normalizedQuery);
        const blocks = group.blocks.filter((definition) =>
          categoryMatches
            ? true
            : `${definition.label} ${definition.description} ${definition.kind}`
                .toLocaleLowerCase()
                .includes(normalizedQuery),
        );
        return { ...group, blocks };
      }).filter((group) => group.blocks.length > 0),
    [normalizedQuery],
  );

  const filteredPatterns = useMemo(
    () =>
      BLOCK_PATTERNS.filter((pattern) =>
        `${pattern.label} ${pattern.description}`
          .toLocaleLowerCase()
          .includes(normalizedQuery),
      ),
    [normalizedQuery],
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
                  onClick={() => pattern.kinds.forEach(onInsertBlock)}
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
              Configured blocks you save for reuse will appear here for you and your
              organisation.
            </p>
            <button type="button" onClick={() => onInsertBlock("callout")}>
              Start with a reusable callout
            </button>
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
}: Pick<AuthoringContextDrawerProps, "onInsertBlock">) {
  return (
    <div className="assets-context">
      <section className="asset-intent-section">
        <div className="context-section-heading">
          <h3>Start with intent</h3>
          <p>Describe the learning purpose before choosing media.</p>
        </div>
        <div className="asset-intent-list">
          {ASSET_INTENT_TEMPLATES.map((intent) => (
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

      <section className="embed-intent-card">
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
      </section>

      <section className="asset-upload-guidance">
        <span aria-hidden="true">+</span>
        <div>
          <strong>Attach files from the image block</strong>
          <small>Add or select an image block, then choose a file or drop it directly onto the selected image.</small>
        </div>
        <button type="button" onClick={() => onInsertBlock("image")}>Add image block</button>
      </section>
    </div>
  );
}

function InteractionsContext() {
  const fieldName = useId();

  return (
    <form className="interactions-context" onSubmit={(event) => event.preventDefault()}>
      <fieldset className="interaction-trigger-fieldset">
        <legend>Trigger</legend>
        <div className="segmented-control">
          <label>
            <input
              type="radio"
              name={`${fieldName}-trigger`}
              value="click"
              defaultChecked
            />
            Click or tap
          </label>
          <label>
            <input type="radio" name={`${fieldName}-trigger`} value="hover" disabled />
            Hover
            <small>Planned</small>
          </label>
        </div>
      </fieldset>

      <fieldset className="interaction-type-fieldset">
        <legend>Interaction type</legend>
        <div className="interaction-option-list">
          {INTERACTION_OPTIONS.map((option, index) => (
            <label className="interaction-option-card" key={option.action}>
              <input
                type="radio"
                name={`${fieldName}-interaction`}
                value={option.action}
                defaultChecked={index === 0}
              />
              <span className={`interaction-type-mark interaction-type-${option.action}`} aria-hidden="true" />
              <span>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
                <em>{option.destination}</em>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <section className="planned-interactions" aria-labelledby={`${fieldName}-planned-title`}>
        <div className="context-section-heading">
          <h3 id={`${fieldName}-planned-title`}>Next interaction set</h3>
          <p>Useful Genially-style behaviours reserved for the versioned action registry.</p>
        </div>
        <ul>
          {PLANNED_INTERACTIONS.map((label) => (
            <li key={label}>
              <span>{label}</span>
              <small>Planned</small>
            </li>
          ))}
        </ul>
      </section>

      <label className="interaction-accessibility-check">
        <input type="checkbox" defaultChecked />
        <span>
          <strong>Include keyboard activation</strong>
          <small>Click interactions also respond to Enter and Space.</small>
        </span>
      </label>
    </form>
  );
}

function CourseContext() {
  return (
    <div className="course-context">
      <section className="course-readiness-card">
        <div className="course-readiness-heading">
          <span>
            <small>Authoring readiness</small>
            <strong>6 of 8 lessons ready</strong>
          </span>
          <b>75%</b>
        </div>
        <progress value={6} max={8} aria-label="Six of eight lessons ready">
          75%
        </progress>
        <p>Two lessons still need a reviewed knowledge check and media accessibility.</p>
      </section>

      <section className="course-summary-card">
        <h3>Linear relationships</h3>
        <dl>
          <div>
            <dt>Sections</dt>
            <dd>3</dd>
          </div>
          <div>
            <dt>Lessons</dt>
            <dd>8</dd>
          </div>
          <div>
            <dt>Estimated time</dt>
            <dd>1 hr 35 min</dd>
          </div>
        </dl>
      </section>

      <nav className="course-management-links" aria-label="Course management">
        <a className="primary-course-link" href="#course-structure">
          <span>
            <strong>Manage course structure</strong>
            <small>Add, rename, group, and reorder sections and lessons.</small>
          </span>
          <span aria-hidden="true">Open</span>
        </a>
        <a href="#learning-outcomes">Review learning outcomes</a>
        <a href="#course-navigation">Configure learner navigation</a>
      </nav>
    </div>
  );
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
  onOpenAi,
  theme,
  onThemeChange,
}: Pick<
  AuthoringContextDrawerProps,
  "activeTool" | "onInsertBlock" | "onOpenAi" | "theme" | "onThemeChange"
> & { activeTool: AuthoringTool }) {
  switch (activeTool) {
    case "blocks":
      return <BlocksContext onInsertBlock={onInsertBlock} onOpenAi={onOpenAi} />;
    case "design":
      return <DesignContext theme={theme} onThemeChange={onThemeChange} />;
    case "assets":
      return <AssetsContext onInsertBlock={onInsertBlock} />;
    case "interactions":
      return <InteractionsContext />;
    case "course":
      return <CourseContext />;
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
  onOpenAi,
  theme,
  onThemeChange,
}: AuthoringContextDrawerProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (activeTool === null) return;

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
          onOpenAi={onOpenAi}
          theme={theme}
          onThemeChange={onThemeChange}
        />
      </div>
    </aside>
  );
}
