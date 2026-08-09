import {
  MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS,
  isEmbeddedImageSource,
  isSafeImageSource,
} from "./image-source";

export const LESSON_SCHEMA_VERSION = "1.1" as const;
export const LEGACY_LESSON_SCHEMA_VERSION = "1.0" as const;
export const BLOCK_SCHEMA_VERSION = 1 as const;

export type BlockKind = "text" | "callout" | "image" | "video" | "iframe" | "code" | "question" | "button";
export type InteractionAction = "focus" | "toggle-note" | "open-link" | "open-modal";

export const HERO_COVER_FOCAL_POSITIONS = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;

export const HERO_COVER_OVERLAYS = ["off", "soft", "balanced", "strong"] as const;

export type HeroCoverFocalPosition = typeof HERO_COVER_FOCAL_POSITIONS[number];
export type HeroCoverOverlay = typeof HERO_COVER_OVERLAYS[number];

export type LessonHeroCover = {
  url: string;
  focalPosition: HeroCoverFocalPosition;
  overlay?: HeroCoverOverlay;
  fileName?: string;
};

export type LessonHeroPresentation = {
  overlay: HeroCoverOverlay;
  showPattern: boolean;
  showMotif: boolean;
};

export const DEFAULT_LESSON_HERO_PRESENTATION = {
  overlay: "balanced",
  showPattern: true,
  showMotif: true,
} as const satisfies LessonHeroPresentation;

export function resolveLessonHeroPresentation(
  presentation?: LessonHeroPresentation,
  cover?: LessonHeroCover,
): LessonHeroPresentation {
  return {
    overlay: presentation?.overlay ?? cover?.overlay ?? DEFAULT_LESSON_HERO_PRESENTATION.overlay,
    showPattern: presentation?.showPattern ?? DEFAULT_LESSON_HERO_PRESENTATION.showPattern,
    showMotif: presentation?.showMotif ?? DEFAULT_LESSON_HERO_PRESENTATION.showMotif,
  };
}

export const SECTION_PAGING_MODES = ["scroll", "chunked", "single"] as const;
export const OUTCOMES_IMAGE_PLACEMENTS = ["top", "left", "right", "background"] as const;
export const CONTENT_LAYOUTS = ["flow", "cards", "spotlight"] as const;
export const MAX_SECTION_ITEMS_PER_PAGE = 12;
export const MAX_BUTTON_SYMBOL_LENGTH = 8;

export type SectionPagingMode = typeof SECTION_PAGING_MODES[number];
export type OutcomesImagePlacement = typeof OUTCOMES_IMAGE_PLACEMENTS[number];
export type LessonContentLayout = typeof CONTENT_LAYOUTS[number];

export type LessonOutcomesImage = {
  url: string;
  fileName?: string;
  altText: string;
  placement: OutcomesImagePlacement;
};

export type LessonSyllabusLink = {
  outcomeIndex: number;
  label: string;
  url: string;
};

export type LessonOutcomesPresentation = {
  mode: SectionPagingMode;
  itemsPerPage: number;
  image?: LessonOutcomesImage;
  syllabusLinks?: LessonSyllabusLink[];
};

export type LessonContentPresentation = {
  mode: SectionPagingMode;
  itemsPerPage: number;
  layout: LessonContentLayout;
};

export const DEFAULT_LESSON_OUTCOMES_PRESENTATION = {
  mode: "scroll",
  itemsPerPage: 3,
} as const satisfies LessonOutcomesPresentation;

export const DEFAULT_LESSON_CONTENT_PRESENTATION = {
  mode: "scroll",
  itemsPerPage: 3,
  layout: "flow",
} as const satisfies LessonContentPresentation;

export function resolveLessonOutcomesPresentation(
  presentation?: LessonOutcomesPresentation,
): LessonOutcomesPresentation {
  return {
    mode: presentation?.mode ?? DEFAULT_LESSON_OUTCOMES_PRESENTATION.mode,
    itemsPerPage: presentation?.itemsPerPage ?? DEFAULT_LESSON_OUTCOMES_PRESENTATION.itemsPerPage,
    ...(presentation?.image ? { image: { ...presentation.image } } : {}),
    ...(presentation?.syllabusLinks ? { syllabusLinks: presentation.syllabusLinks.map((link) => ({ ...link })) } : {}),
  };
}

export function resolveLessonContentPresentation(
  presentation?: LessonContentPresentation,
): LessonContentPresentation {
  return {
    mode: presentation?.mode ?? DEFAULT_LESSON_CONTENT_PRESENTATION.mode,
    itemsPerPage: presentation?.itemsPerPage ?? DEFAULT_LESSON_CONTENT_PRESENTATION.itemsPerPage,
    layout: presentation?.layout ?? DEFAULT_LESSON_CONTENT_PRESENTATION.layout,
  };
}

export type BlockInteraction = {
  id: string;
  trigger: "click";
  action: InteractionAction;
  label: string;
  targetId?: string;
  url?: string;
};

export type AssetIntent = {
  id: string;
  kind: "image" | "video";
  status: "placeholder" | "ready";
  purpose: string;
  description: string;
  aspectRatio: string;
  altTextDraft?: string;
  transcriptRequired?: boolean;
  transcript?: string;
  url?: string;
  fileName?: string;
};

type BaseBlock = {
  id: string;
  kind: BlockKind;
  version: typeof BLOCK_SCHEMA_VERSION;
  variant: string;
  title: string;
  body: string;
  interactions?: BlockInteraction[];
  locked?: boolean;
};

export type TextBlock = BaseBlock & { kind: "text" };
export type CalloutBlock = BaseBlock & { kind: "callout"; tone: "idea" | "note" | "warning" };
export type ImageBlock = BaseBlock & { kind: "image"; assetId: string };
export type VideoBlock = BaseBlock & { kind: "video"; assetId: string; caption?: string };
export type IframeBlock = BaseBlock & {
  kind: "iframe";
  accessibleTitle: string;
  embedUrl?: string;
  fallbackUrl?: string;
};
export type CodeBlock = BaseBlock & {
  kind: "code";
  language: string;
  source: string;
  runnable: false;
};
export type ButtonBlock = BaseBlock & {
  kind: "button";
  label: string;
  symbol?: string;
  style: "primary" | "secondary" | "text";
  alignment: "left" | "center" | "right";
};

export type QuestionOption = {
  id: string;
  label: string;
  feedback?: string;
};

type QuestionFeedback = {
  kind: "question";
  correctFeedback: string;
  incorrectFeedback: string;
  reviewStatus: "draft" | "reviewed";
};

export type NumericQuestionBlock = BaseBlock & QuestionFeedback & {
  questionType: "numeric";
  answer: number | null;
  tolerance: number | null;
  alternativeAnswers?: number[];
};

export type SingleChoiceQuestionBlock = BaseBlock & QuestionFeedback & {
  questionType: "single-choice";
  options: QuestionOption[];
  correctOptionId: string | null;
};

export type QuestionBlock =
  | NumericQuestionBlock
  | SingleChoiceQuestionBlock;

export type LessonBlock =
  | TextBlock
  | CalloutBlock
  | ImageBlock
  | VideoBlock
  | IframeBlock
  | CodeBlock
  | QuestionBlock
  | ButtonBlock;

export type LessonBrief = {
  sourceTitle: string;
  sourceSummary: string;
  audience: string;
  outcomes: string[];
  durationMinutes: number;
  inclusions: string[];
};

export type LessonTheme = {
  name: string;
  accent: string;
  surface: string;
};

export type LessonWidgetReference = {
  id: string;
  registryKey: string;
  launchLabel: string;
};

export type LessonDocument = {
  schemaVersion: typeof LESSON_SCHEMA_VERSION;
  id: string;
  title: string;
  brief: LessonBrief;
  theme: LessonTheme;
  heroCover?: LessonHeroCover;
  heroPresentation?: LessonHeroPresentation;
  outcomesPresentation?: LessonOutcomesPresentation;
  contentPresentation?: LessonContentPresentation;
  blocks: LessonBlock[];
  assets: AssetIntent[];
  widgets: LessonWidgetReference[];
};

export type LessonValidationResult =
  | { ok: true; document: LessonDocument }
  | { ok: false; errors: string[] };

export type LessonReadinessResult =
  | { ready: true; document: LessonDocument; errors: [] }
  | { ready: false; document?: LessonDocument; errors: string[] };

export type LessonMigrationResult =
  | { ok: true; document: Record<string, unknown>; migratedFrom?: typeof LEGACY_LESSON_SCHEMA_VERSION }
  | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const hasText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isOneOf = <T extends string>(options: readonly T[], value: unknown): value is T =>
  typeof value === "string" && options.includes(value as T);
const isSecureUrl = (value: unknown) => {
  if (!hasText(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

export function migrateLessonDocument(input: unknown): LessonMigrationResult {
  if (!isRecord(input)) return { ok: false, errors: ["Lesson JSON must be an object."] };
  if (input.schemaVersion === LESSON_SCHEMA_VERSION) {
    return { ok: true, document: { ...input } };
  }
  if (input.schemaVersion === LEGACY_LESSON_SCHEMA_VERSION) {
    const legacyBlocks = Array.isArray(input.blocks) ? input.blocks : [];
    const unsupportedQuestion = legacyBlocks.find((block) => isRecord(block) && block.kind === "question" && block.questionType !== "numeric");
    if (unsupportedQuestion) {
      return { ok: false, errors: ["Schema 1.0 supports only numeric question blocks."] };
    }
    const blocks = Array.isArray(input.blocks)
      ? input.blocks.map((block) => isRecord(block) && block.kind === "question"
        ? { ...block, reviewStatus: "reviewed" }
        : block)
      : input.blocks;
    return {
      ok: true,
      document: { ...input, schemaVersion: LESSON_SCHEMA_VERSION, blocks },
      migratedFrom: LEGACY_LESSON_SCHEMA_VERSION,
    };
  }
  return { ok: false, errors: [`schemaVersion must be "${LESSON_SCHEMA_VERSION}" or migratable from "${LEGACY_LESSON_SCHEMA_VERSION}".`] };
}

export function validateLessonDocument(input: unknown): LessonValidationResult {
  const errors: string[] = [];
  const migration = migrateLessonDocument(input);
  if (!migration.ok) return migration;
  const lesson = migration.document;

  if (!hasText(lesson.id)) errors.push("id is required.");
  if (!hasText(lesson.title)) errors.push("title is required.");

  const brief = lesson.brief;
  if (!isRecord(brief)) {
    errors.push("brief is required.");
  } else {
    if (!hasText(brief.sourceTitle)) errors.push("brief.sourceTitle is required.");
    if (!hasText(brief.sourceSummary) || brief.sourceSummary.trim().length < 40) errors.push("brief.sourceSummary must contain at least 40 characters of curated source content.");
    if (!hasText(brief.audience)) errors.push("brief.audience is required.");
    if (!Array.isArray(brief.outcomes) || brief.outcomes.length === 0 || brief.outcomes.some((item) => !hasText(item))) errors.push("brief.outcomes must contain at least one clear learning outcome.");
    if (!Number.isInteger(brief.durationMinutes) || Number(brief.durationMinutes) < 1 || Number(brief.durationMinutes) > 240) errors.push("brief.durationMinutes must be a whole number from 1 to 240.");
    if (!Array.isArray(brief.inclusions) || brief.inclusions.length === 0 || brief.inclusions.some((item) => !hasText(item))) errors.push("brief.inclusions must contain at least one required lesson inclusion.");
  }

  const theme = lesson.theme;
  if (!isRecord(theme) || !hasText(theme.name) || !hasText(theme.accent) || !hasText(theme.surface)) errors.push("theme requires name, accent, and surface values.");

  let embeddedImageSourceChars = 0;
  const heroCover = lesson.heroCover;
  if (heroCover !== undefined) {
    if (!isRecord(heroCover)) {
      errors.push("heroCover must be an object.");
    } else {
      if (!isSafeImageSource(heroCover.url)) errors.push("heroCover.url must be a safe PNG, JPEG, WebP upload or credential-free HTTPS URL.");
      if (isEmbeddedImageSource(heroCover.url)) embeddedImageSourceChars += heroCover.url.length;
      if (!isOneOf(HERO_COVER_FOCAL_POSITIONS, heroCover.focalPosition)) errors.push("heroCover.focalPosition must be one of " + HERO_COVER_FOCAL_POSITIONS.join(", ") + ".");
      if (heroCover.overlay !== undefined && !isOneOf(HERO_COVER_OVERLAYS, heroCover.overlay)) errors.push("heroCover.overlay must be one of " + HERO_COVER_OVERLAYS.join(", ") + ".");
      if (heroCover.fileName !== undefined && typeof heroCover.fileName !== "string") errors.push("heroCover.fileName must be a string.");
    }
  }

  const heroPresentation = lesson.heroPresentation;
  if (heroPresentation !== undefined) {
    if (!isRecord(heroPresentation)) {
      errors.push("heroPresentation must be an object.");
    } else {
      if (!isOneOf(HERO_COVER_OVERLAYS, heroPresentation.overlay)) errors.push("heroPresentation.overlay must be one of " + HERO_COVER_OVERLAYS.join(", ") + ".");
      if (typeof heroPresentation.showPattern !== "boolean") errors.push("heroPresentation.showPattern must be a boolean.");
      if (typeof heroPresentation.showMotif !== "boolean") errors.push("heroPresentation.showMotif must be a boolean.");
    }
  }

  const outcomeCount = isRecord(brief) && Array.isArray(brief.outcomes) ? brief.outcomes.length : 0;
  const outcomesPresentation = lesson.outcomesPresentation;
  if (outcomesPresentation !== undefined) {
    if (!isRecord(outcomesPresentation)) {
      errors.push("outcomesPresentation must be an object.");
    } else {
      if (!isOneOf(SECTION_PAGING_MODES, outcomesPresentation.mode)) errors.push("outcomesPresentation.mode must be scroll, chunked, or single.");
      if (!Number.isInteger(outcomesPresentation.itemsPerPage) || Number(outcomesPresentation.itemsPerPage) < 1 || Number(outcomesPresentation.itemsPerPage) > MAX_SECTION_ITEMS_PER_PAGE) errors.push(`outcomesPresentation.itemsPerPage must be a whole number from 1 to ${MAX_SECTION_ITEMS_PER_PAGE}.`);
      if (outcomesPresentation.image !== undefined) {
        if (!isRecord(outcomesPresentation.image)) {
          errors.push("outcomesPresentation.image must be an object.");
        } else {
          const image = outcomesPresentation.image;
          if (!isSafeImageSource(image.url)) errors.push("outcomesPresentation.image.url must be a safe PNG, JPEG, WebP upload or credential-free HTTPS URL.");
          if (isEmbeddedImageSource(image.url)) embeddedImageSourceChars += image.url.length;
          if (!hasText(image.altText)) errors.push("outcomesPresentation.image.altText is required.");
          if (!isOneOf(OUTCOMES_IMAGE_PLACEMENTS, image.placement)) errors.push("outcomesPresentation.image.placement must be top, left, right, or background.");
          if (image.fileName !== undefined && typeof image.fileName !== "string") errors.push("outcomesPresentation.image.fileName must be a string.");
        }
      }
      if (outcomesPresentation.syllabusLinks !== undefined) {
        if (!Array.isArray(outcomesPresentation.syllabusLinks)) {
          errors.push("outcomesPresentation.syllabusLinks must be an array.");
        } else outcomesPresentation.syllabusLinks.forEach((link, index) => {
          const path = `outcomesPresentation.syllabusLinks[${index}]`;
          if (!isRecord(link)) { errors.push(`${path} must be an object.`); return; }
          if (!Number.isInteger(link.outcomeIndex) || Number(link.outcomeIndex) < 0 || Number(link.outcomeIndex) >= outcomeCount) errors.push(`${path}.outcomeIndex must reference an existing outcome.`);
          if (!hasText(link.label)) errors.push(`${path}.label is required.`);
          if (!isSecureUrl(link.url)) errors.push(`${path}.url must be a secure credential-free HTTPS URL.`);
        });
      }
    }
  }

  const contentPresentation = lesson.contentPresentation;
  if (contentPresentation !== undefined) {
    if (!isRecord(contentPresentation)) {
      errors.push("contentPresentation must be an object.");
    } else {
      if (!isOneOf(SECTION_PAGING_MODES, contentPresentation.mode)) errors.push("contentPresentation.mode must be scroll, chunked, or single.");
      if (!Number.isInteger(contentPresentation.itemsPerPage) || Number(contentPresentation.itemsPerPage) < 1 || Number(contentPresentation.itemsPerPage) > MAX_SECTION_ITEMS_PER_PAGE) errors.push(`contentPresentation.itemsPerPage must be a whole number from 1 to ${MAX_SECTION_ITEMS_PER_PAGE}.`);
      if (!isOneOf(CONTENT_LAYOUTS, contentPresentation.layout)) errors.push("contentPresentation.layout must be flow, cards, or spotlight.");
    }
  }

  const assets = lesson.assets;
  const assetIds = new Set<string>();
  const assetKinds = new Map<string, string>();
  if (!Array.isArray(assets)) {
    errors.push("assets must be an array (it may be empty).");
  } else {
    assets.forEach((asset, index) => {
      const path = `assets[${index}]`;
      if (!isRecord(asset)) { errors.push(`${path} must be an object.`); return; }
      if (!hasText(asset.id)) errors.push(`${path}.id is required.`);
      else if (assetIds.has(asset.id)) errors.push(`${path}.id must be unique.`);
      else { assetIds.add(asset.id); if (hasText(asset.kind)) assetKinds.set(asset.id, asset.kind); }
      if (asset.kind !== "image" && asset.kind !== "video") errors.push(`${path}.kind must be image or video.`);
      if (asset.status !== "placeholder" && asset.status !== "ready") errors.push(`${path}.status must be placeholder or ready.`);
      if (!hasText(asset.purpose)) errors.push(`${path}.purpose is required.`);
      if (!hasText(asset.description)) errors.push(`${path}.description is required.`);
      if (!hasText(asset.aspectRatio)) errors.push(`${path}.aspectRatio is required.`);
      const assetSourceIsSafe = asset.kind === "image"
        ? isSafeImageSource(asset.url)
        : isSecureUrl(asset.url);
      if (asset.status === "ready" && !assetSourceIsSafe) errors.push(`${path}.url must be a safe source when the asset is ready.`);
      if (asset.url !== undefined && !assetSourceIsSafe) errors.push(asset.kind === "image"
        ? `${path}.url must be a safe PNG, JPEG, WebP upload or credential-free HTTPS URL.`
        : `${path}.url must use credential-free HTTPS.`);
      if (asset.kind === "image" && isEmbeddedImageSource(asset.url)) embeddedImageSourceChars += asset.url.length;
      if (asset.fileName !== undefined && typeof asset.fileName !== "string") errors.push(`${path}.fileName must be a string.`);
      if (asset.transcript !== undefined && typeof asset.transcript !== "string") errors.push(`${path}.transcript must be a string.`);
      if (asset.kind === "image" && !hasText(asset.altTextDraft)) errors.push(`${path}.altTextDraft is required for images.`);
      if (asset.kind === "video" && asset.transcriptRequired !== true) errors.push(`${path}.transcriptRequired must be true for videos.`);
      if (asset.kind === "video" && asset.status === "ready" && asset.transcriptRequired === true && !hasText(asset.transcript)) errors.push(`${path}.transcript is required when the video is ready.`);
    });
  }

  if (embeddedImageSourceChars > MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS) errors.push("Embedded lesson images exceed the local recovery and portable JSON budget.");

  const blocks = lesson.blocks;
  const blockIds = new Set<string>();
  const interactionTargets: { path: string; targetId: string }[] = [];
  if (!Array.isArray(blocks) || blocks.length === 0) {
    errors.push("blocks must contain at least one authored block.");
  } else {
    blocks.forEach((block, index) => {
      const path = `blocks[${index}]`;
      if (!isRecord(block)) { errors.push(`${path} must be an object.`); return; }
      if (!hasText(block.id)) errors.push(`${path}.id is required.`);
      else if (blockIds.has(block.id)) errors.push(`${path}.id must be unique.`);
      else blockIds.add(block.id);
      if (!["text", "callout", "image", "video", "iframe", "code", "question", "button"].includes(String(block.kind))) errors.push(`${path}.kind is not registered.`);
      if (block.version !== BLOCK_SCHEMA_VERSION) errors.push(`${path}.version must be ${BLOCK_SCHEMA_VERSION}.`);
      if (!hasText(block.variant)) errors.push(`${path}.variant is required.`);
      if (!hasText(block.title)) errors.push(`${path}.title is required.`);
      if (!hasText(block.body)) errors.push(`${path}.body is required.`);

      if (block.kind === "button") {
        if (!hasText(block.label)) errors.push(`${path}.label is required.`);
        if (block.symbol !== undefined && (typeof block.symbol !== "string" || Array.from(block.symbol).length > MAX_BUTTON_SYMBOL_LENGTH)) errors.push(`${path}.symbol must contain at most ${MAX_BUTTON_SYMBOL_LENGTH} characters.`);
        if (block.style !== "primary" && block.style !== "secondary" && block.style !== "text") errors.push(`${path}.style must be primary, secondary, or text.`);
        if (block.alignment !== "left" && block.alignment !== "center" && block.alignment !== "right") errors.push(`${path}.alignment must be left, center, or right.`);
      }
      if (block.kind === "callout" && !["idea", "note", "warning"].includes(String(block.tone))) errors.push(`${path}.tone must be idea, note, or warning.`);
      if (block.kind === "image" || block.kind === "video") {
        if (!hasText(block.assetId)) errors.push(`${path}.assetId is required.`);
        else if (!assetIds.has(block.assetId)) errors.push(`${path}.assetId must reference an asset.`);
        else if (assetKinds.get(block.assetId) !== block.kind) errors.push(`${path}.assetId must reference a ${block.kind} asset.`);
      }
      if (block.kind === "iframe") {
        if (!hasText(block.accessibleTitle)) errors.push(`${path}.accessibleTitle is required.`);
        if (block.embedUrl !== undefined && !isSecureUrl(block.embedUrl)) errors.push(`${path}.embedUrl must use HTTPS.`);
        if (block.fallbackUrl !== undefined && !isSecureUrl(block.fallbackUrl)) errors.push(`${path}.fallbackUrl must use HTTPS.`);
      }
      if (block.kind === "code") {
        if (!hasText(block.language)) errors.push(`${path}.language is required.`);
        if (!hasText(block.source)) errors.push(`${path}.source is required.`);
        if (block.runnable !== false) errors.push(`${path}.runnable must be false until a sandboxed runtime is configured.`);
      }
      if (block.kind === "question") {
        if (!hasText(block.correctFeedback) || !hasText(block.incorrectFeedback)) errors.push(`${path} requires correctFeedback and incorrectFeedback.`);
        if (block.reviewStatus !== "reviewed") errors.push(`${path}.reviewStatus must be reviewed before publishing.`);
        if (block.questionType === "numeric") {
          if (typeof block.answer !== "number" || !Number.isFinite(block.answer)) errors.push(`${path}.answer must be a finite number.`);
          if (typeof block.tolerance !== "number" || !Number.isFinite(block.tolerance) || block.tolerance < 0) errors.push(`${path}.tolerance must be a finite number zero or greater.`);
          if (block.alternativeAnswers !== undefined && (!Array.isArray(block.alternativeAnswers) || block.alternativeAnswers.some((answer) => typeof answer !== "number" || !Number.isFinite(answer)))) errors.push(`${path}.alternativeAnswers must contain only finite numbers.`);
          if ("options" in block || "correctOptionId" in block) errors.push(`${path} contains fields from an incompatible choice question.`);
        } else if (block.questionType === "single-choice") {
          const optionIds = new Set<string>();
          if (!Array.isArray(block.options) || block.options.length < 2 || block.options.length > 8) {
            errors.push(`${path}.options must contain from 2 to 8 choices.`);
          } else {
            block.options.forEach((option, optionIndex) => {
              const optionPath = `${path}.options[${optionIndex}]`;
              if (!isRecord(option)) { errors.push(`${optionPath} must be an object.`); return; }
              if (!hasText(option.id)) errors.push(`${optionPath}.id is required.`);
              else if (optionIds.has(option.id)) errors.push(`${optionPath}.id must be unique within the question.`);
              else optionIds.add(option.id);
              if (!hasText(option.label)) errors.push(`${optionPath}.label is required.`);
              if (option.feedback !== undefined && typeof option.feedback !== "string") errors.push(`${optionPath}.feedback must be a string.`);
            });
          }
          if (!hasText(block.correctOptionId) || !optionIds.has(block.correctOptionId)) errors.push(`${path}.correctOptionId must reference an existing option.`);
          if ("answer" in block || "tolerance" in block || "alternativeAnswers" in block) errors.push(`${path} contains fields from an incompatible numeric question.`);
        } else {
          errors.push(`${path}.questionType must be numeric or single-choice.`);
        }
      }

      if (block.interactions !== undefined) {
        if (!Array.isArray(block.interactions)) errors.push(`${path}.interactions must be an array.`);
        else block.interactions.forEach((interaction, interactionIndex) => {
          const interactionPath = `${path}.interactions[${interactionIndex}]`;
          if (!isRecord(interaction)) { errors.push(`${interactionPath} must be an object.`); return; }
          if (!hasText(interaction.id) || !hasText(interaction.label)) errors.push(`${interactionPath} requires id and label.`);
          if (interaction.trigger !== "click") errors.push(`${interactionPath}.trigger must be click.`);
          if (!["focus", "toggle-note", "open-link", "open-modal"].includes(String(interaction.action))) errors.push(`${interactionPath}.action is not supported.`);
          if (interaction.action === "open-link" && !isSecureUrl(interaction.url)) errors.push(`${interactionPath}.url must be a secure URL.`);
          const targetIsRequired = interaction.action === "toggle-note" || interaction.action === "open-modal";
          const optionalFocusTargetWasProvided = interaction.action === "focus" && interaction.targetId !== undefined;
          if ((targetIsRequired || optionalFocusTargetWasProvided) && hasText(interaction.targetId)) {
            interactionTargets.push({ path: interactionPath, targetId: interaction.targetId });
          } else if (targetIsRequired) {
            errors.push(`${interactionPath}.targetId is required for ${interaction.action}.`);
          } else if (optionalFocusTargetWasProvided) {
            errors.push(`${interactionPath}.targetId must be omitted or reference a block.`);
          }
        });
      }
    });
  }
  interactionTargets.forEach(({ path, targetId }) => { if (!blockIds.has(targetId)) errors.push(`${path}.targetId must reference an existing block.`); });

  if (!Array.isArray(lesson.widgets)) errors.push("widgets must be an array (it may be empty).");
  else lesson.widgets.forEach((widget, index) => {
    if (!isRecord(widget) || !hasText(widget.id) || !hasText(widget.registryKey) || !hasText(widget.launchLabel)) errors.push(`widgets[${index}] requires id, registryKey, and launchLabel.`);
  });

  return errors.length ? { ok: false, errors } : { ok: true, document: lesson as LessonDocument };
}

export function validateLessonReadiness(input: unknown): LessonReadinessResult {
  const validation = validateLessonDocument(input);
  return validation.ok
    ? { ready: true, document: validation.document, errors: [] }
    : { ready: false, errors: validation.errors };
}

export const starterLessonDocument: LessonDocument = {
  schemaVersion: LESSON_SCHEMA_VERSION,
  id: "lesson-gradient-and-change",
  title: "Gradient and change",
  brief: {
    sourceTitle: "Teacher-curated notes: linear relationships",
    sourceSummary: "A gradient describes the constant rate of change in a linear relationship. It is calculated by dividing the change in the vertical coordinate by the change in the horizontal coordinate.",
    audience: "Year 8 mathematics students who can plot ordered pairs and subtract integers.",
    outcomes: [
      "Explain gradient as a constant rate of change.",
      "Calculate the gradient between two points on a straight line.",
    ],
    durationMinutes: 20,
    inclusions: ["Worked example", "Visual placeholder", "Short video placeholder", "Numeric knowledge check"],
  },
  theme: { name: "Blockwise corporate green", accent: "#176B57", surface: "#ffffff" },
  outcomesPresentation: { mode: "chunked", itemsPerPage: 2 },
  contentPresentation: { mode: "chunked", itemsPerPage: 3, layout: "flow" },
  assets: [
    {
      id: "asset-gradient-graph",
      kind: "image",
      status: "placeholder",
      purpose: "Show the rise and run between two labelled points.",
      description: "A clean coordinate grid with points (1, 3) and (4, 9), plus horizontal run and vertical rise guides.",
      aspectRatio: "16:9",
      altTextDraft: "Coordinate grid showing a line through (1, 3) and (4, 9), with a run of 3 and rise of 6.",
    },
    {
      id: "asset-gradient-video",
      kind: "video",
      status: "placeholder",
      purpose: "Model one complete gradient calculation in under two minutes.",
      description: "Teacher explanation that identifies two points, calculates rise and run, and checks the sign of the result.",
      aspectRatio: "16:9",
      transcriptRequired: true,
    },
  ],
  blocks: [
    {
      id: "block-gradient-intro",
      kind: "text",
      version: BLOCK_SCHEMA_VERSION,
      variant: "reading",
      title: "Understanding linear relationships",
      body: "A linear relationship describes how one quantity changes at a constant rate in relation to another.",
      interactions: [{ id: "interaction-focus-intro", trigger: "click", action: "focus", label: "Focus this explanation" }],
    },
    {
      id: "block-key-idea",
      kind: "callout",
      version: BLOCK_SCHEMA_VERSION,
      variant: "key-idea",
      tone: "idea",
      title: "Key idea",
      body: "The gradient tells us how steep a line is. A positive gradient rises from left to right; a negative gradient falls.",
    },
    {
      id: "block-gradient-image",
      kind: "image",
      version: BLOCK_SCHEMA_VERSION,
      variant: "focus-image",
      title: "See rise and run",
      body: "Replace this structured placeholder with the final graph when the lesson is curated.",
      assetId: "asset-gradient-graph",
    },
    {
      id: "block-gradient-video",
      kind: "video",
      version: BLOCK_SCHEMA_VERSION,
      variant: "explainer",
      title: "Watch the worked example",
      body: "A concise explanation will be placed here. A transcript is required before publishing.",
      assetId: "asset-gradient-video",
      caption: "Calculating gradient from two points",
    },
    {
      id: "block-gradient-rule",
      kind: "code",
      version: BLOCK_SCHEMA_VERSION,
      variant: "formula",
      title: "Gradient rule",
      body: "Use the same subtraction order for the numerator and denominator.",
      language: "text",
      source: "gradient = (y2 - y1) / (x2 - x1)",
      runnable: false,
    },
    {
      id: "block-gradient-check",
      kind: "question",
      version: BLOCK_SCHEMA_VERSION,
      variant: "numeric-check",
      title: "Quick check",
      body: "A line passes through (1, 3) and (4, 9). What is its gradient?",
      questionType: "numeric",
      answer: 2,
      tolerance: 0,
      reviewStatus: "reviewed",
      correctFeedback: "Correct — the rise is 6 and the run is 3, so the gradient is 2.",
      incorrectFeedback: "Not quite. Divide the change in y by the change in x.",
    },
  ],
  widgets: [{ id: "widget-calculator", registryKey: "calculator", launchLabel: "Calculator" }],
};
