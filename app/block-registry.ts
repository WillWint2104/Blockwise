import {
  BLOCK_SCHEMA_VERSION,
  type BlockKind,
  type LessonBlock,
} from "./lesson-document";

export type BlockCategory =
  | "text-layout"
  | "explain"
  | "media"
  | "interactive"
  | "questions"
  | "tools-widgets"
  | "custom";

export type BlockPreviewKind =
  | "text-lines"
  | "callout-card"
  | "image-frame"
  | "video-player"
  | "embed-frame"
  | "code-panel"
  | "question-field"
  | "button-control";

export interface BlockCategoryDefinition {
  id: BlockCategory;
  label: string;
  description: string;
  order: number;
}

export interface BlockDefinition<TKind extends BlockKind = BlockKind> {
  kind: TKind;
  label: string;
  glyph: string;
  description: string;
  category: BlockCategory;
  defaultVariant: string;
  previewKind: BlockPreviewKind;
}

export const BLOCK_CATEGORIES = [
  {
    id: "text-layout",
    label: "Text & layout",
    description: "Reading, headings, structure, and spacing.",
    order: 10,
  },
  {
    id: "explain",
    label: "Explain",
    description: "Key ideas, examples, prompts, and guided explanation.",
    order: 20,
  },
  {
    id: "media",
    label: "Media",
    description: "Images, video, audio, and visual storytelling.",
    order: 30,
  },
  {
    id: "interactive",
    label: "Interactive",
    description: "Embeds, code, reveals, hotspots, and learner actions.",
    order: 40,
  },
  {
    id: "questions",
    label: "Questions",
    description: "Checks for understanding, practice, and feedback.",
    order: 50,
  },
  {
    id: "tools-widgets",
    label: "Tools & widgets",
    description: "Calculators, probability tools, graphing, and utilities.",
    order: 60,
  },
  {
    id: "custom",
    label: "Custom",
    description: "Author-created and organisation-specific blocks.",
    order: 70,
  },
] as const satisfies readonly BlockCategoryDefinition[];

export const BLOCK_CATEGORY_REGISTRY = {
  "text-layout": BLOCK_CATEGORIES[0],
  explain: BLOCK_CATEGORIES[1],
  media: BLOCK_CATEGORIES[2],
  interactive: BLOCK_CATEGORIES[3],
  questions: BLOCK_CATEGORIES[4],
  "tools-widgets": BLOCK_CATEGORIES[5],
  custom: BLOCK_CATEGORIES[6],
} as const satisfies Record<BlockCategory, BlockCategoryDefinition>;

export type BlockFor<TKind extends BlockKind> = Extract<
  LessonBlock,
  { kind: TKind }
>;

export interface CreateBlockOptions {
  /** Supply an existing ID when restoring or duplicating a known block. */
  id?: string;
  /** Supply a repeatable seed when deterministic AI-authored IDs are useful. */
  idSeed?: string | number;
  title?: string;
}

export const BLOCK_REGISTRY = {
  text: {
    kind: "text",
    label: "Text",
    glyph: "T",
    description: "Structured reading content that can support focus interactions.",
    category: "text-layout",
    defaultVariant: "prose",
    previewKind: "text-lines",
  },
  callout: {
    kind: "callout",
    label: "Callout",
    glyph: "!",
    description: "A key idea, note, warning, or worked-step prompt.",
    category: "explain",
    defaultVariant: "key-idea",
    previewKind: "callout-card",
  },
  image: {
    kind: "image",
    label: "Image",
    glyph: "\u25a7",
    description: "A purposeful visual that can later support focus and hotspots.",
    category: "media",
    defaultVariant: "focus-image",
    previewKind: "image-frame",
  },
  video: {
    kind: "video",
    label: "Video",
    glyph: "\u25b6",
    description: "A lesson video placeholder with a caption and transcript reminder.",
    category: "media",
    defaultVariant: "inline-player",
    previewKind: "video-player",
  },
  iframe: {
    kind: "iframe",
    label: "Embed",
    glyph: "\u2197",
    description: "A reviewed HTTPS activity with an accessible title and fallback.",
    category: "interactive",
    defaultVariant: "responsive",
    previewKind: "embed-frame",
  },
  code: {
    kind: "code",
    label: "Code",
    glyph: "</>",
    description: "A display-only code or formula example that cannot execute.",
    category: "interactive",
    defaultVariant: "display",
    previewKind: "code-panel",
  },
  button: {
    kind: "button",
    label: "Button",
    glyph: "CTA",
    description: "A clear learner action for links, reveals, focus, or modal content.",
    category: "interactive",
    defaultVariant: "action",
    previewKind: "button-control",
  },
  question: {
    kind: "question",
    label: "Math question",
    glyph: "\u221a",
    description: "A reviewed numeric, single-choice, multiple-select, or algebraic check with deterministic feedback.",
    category: "questions",
    defaultVariant: "numeric-check",
    previewKind: "question-field",
  },
} as const satisfies Record<BlockKind, BlockDefinition>;

/** Ordered block metadata inside each category. */
export const BLOCK_LIBRARY: readonly BlockDefinition[] = [
  BLOCK_REGISTRY.text,
  BLOCK_REGISTRY.callout,
  BLOCK_REGISTRY.image,
  BLOCK_REGISTRY.video,
  BLOCK_REGISTRY.iframe,
  BLOCK_REGISTRY.code,
  BLOCK_REGISTRY.button,
  BLOCK_REGISTRY.question,
];

export interface BlockLibraryGroup extends BlockCategoryDefinition {
  blocks: readonly BlockDefinition[];
}

/** All groups are present, including empty future-facing tools and custom groups. */
export const BLOCK_LIBRARY_GROUPS: readonly BlockLibraryGroup[] =
  BLOCK_CATEGORIES.map((category) => ({
    ...category,
    blocks: BLOCK_LIBRARY.filter((block) => block.category === category.id),
  }));

let fallbackSequence = 0;

function cleanIdPart(value: string | number): string {
  const cleaned = String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return cleaned || "draft";
}

/**
 * Creates a durable string ID. A seed gives deterministic output for AI imports;
 * ordinary editor-created blocks use a dependency-free UUID or time/sequence fallback.
 */
export function createBlockId(
  kind: BlockKind,
  seed?: string | number,
): string {
  if (seed !== undefined) return `block-${kind}-${cleanIdPart(seed)}`;

  const runtimeCrypto = globalThis.crypto;
  if (runtimeCrypto?.randomUUID) {
    return `block-${kind}-${runtimeCrypto.randomUUID()}`;
  }

  fallbackSequence += 1;
  return `block-${kind}-${Date.now().toString(36)}-${fallbackSequence.toString(36)}`;
}

export function getBlockDefinition<TKind extends BlockKind>(
  kind: TKind,
): (typeof BLOCK_REGISTRY)[TKind] {
  return BLOCK_REGISTRY[kind];
}

/**
 * Builds a typed draft. Missing asset records, embed URLs, and reviewed question
 * values remain explicit authoring work so validation can prevent accidental release.
 */
export function createDefaultBlock<TKind extends BlockKind>(
  kind: TKind,
  options: CreateBlockOptions = {},
): BlockFor<TKind> {
  const id = options.id ?? createBlockId(kind, options.idSeed);
  const common = {
    id,
    version: BLOCK_SCHEMA_VERSION,
    variant: BLOCK_REGISTRY[kind].defaultVariant,
  };
  let block: LessonBlock;

  switch (kind) {
    case "text":
      block = {
        ...common,
        kind,
        title: options.title ?? "New text block",
        body: "Add concise teaching content connected to a lesson outcome.",
      };
      break;
    case "callout":
      block = {
        ...common,
        kind,
        title: options.title ?? "Key idea",
        body: "Add a useful explanation, reminder, or worked step.",
        tone: "idea",
      };
      break;
    case "image":
      block = {
        ...common,
        kind,
        title: options.title ?? "Supporting image",
        body:
          "Image placeholder - replace it with an outcome-aligned visual and add alternative text in the asset library.",
        assetId: `asset-${id}`,
      };
      break;
    case "video":
      block = {
        ...common,
        kind,
        title: options.title ?? "Lesson video",
        body:
          "Video placeholder - add a short, outcome-aligned clip with captions or a transcript.",
        assetId: `asset-${id}`,
        caption: "Transcript required before publishing",
      };
      break;
    case "iframe":
      block = {
        ...common,
        kind,
        title: options.title ?? "Embedded activity",
        body:
          "Embed placeholder - add a reviewed HTTPS source and retain an external fallback.",
        accessibleTitle: "Embedded activity - source required",
      };
      break;
    case "code":
      block = {
        ...common,
        kind,
        title: options.title ?? "Code example",
        body: "This display-only block will not execute untrusted code.",
        language: "text",
        source: "Add a reviewed code example here.",
        runnable: false,
      };
      break;
    case "button":
      block = {
        ...common,
        kind,
        title: options.title ?? "Learner action",
        body: "Choose what should happen when a learner activates this button.",
        label: "Continue",
        style: "primary",
        alignment: "left",
      };
      break;
    case "question":
      block = {
        ...common,
        kind,
        title: options.title ?? "Check your understanding",
        body: "Replace this placeholder with a mathematics question tied to a lesson outcome.",
        questionType: "numeric",
        answer: null,
        tolerance: null,
        reviewStatus: "draft",
        correctFeedback: "Correct - explain the reasoning that confirms your answer.",
        incorrectFeedback: "Not quite. Review the worked step and try again.",
      };
      break;
  }

  return block as BlockFor<TKind>;
}
