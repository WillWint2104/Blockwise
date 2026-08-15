import {
  MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS,
  isEmbeddedImageSource,
  isSafeImageSource,
} from "./image-source";

import {
  BLOCK_SCHEMA_VERSION,
  MAX_BUTTON_SYMBOL_LENGTH,
  type LessonDocument,
  type LessonValidationResult,
  migrateLessonDocument,
  validateLessonDocument,
  validateLessonSections,
} from "./lesson-document";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hasText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const isSecureUrl = (value: unknown) => {
  if (!hasText(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

/**
 * Validates the stable editing structure while allowing unfinished authored
 * content. This is deliberately more permissive than publication readiness so
 * a temporarily blank field never makes an otherwise recoverable draft vanish.
 */
export function validateLessonDraft(input: unknown): LessonValidationResult {
  const ready = validateLessonDocument(input);
  if (ready.ok) return ready;

  const migration = migrateLessonDocument(input);
  if (!migration.ok) return migration;
  const lesson = migration.document;
  const errors: string[] = [];

  if (!hasText(lesson.id)) errors.push("id is required.");
  if (typeof lesson.title !== "string") errors.push("title must be a string.");

  const brief = lesson.brief;
  if (!isRecord(brief)) {
    errors.push("brief is required.");
  } else {
    if (typeof brief.sourceTitle !== "string") errors.push("brief.sourceTitle must be a string.");
    if (typeof brief.sourceSummary !== "string") errors.push("brief.sourceSummary must be a string.");
    if (typeof brief.audience !== "string") errors.push("brief.audience must be a string.");
    if (!Array.isArray(brief.outcomes) || brief.outcomes.some((item) => typeof item !== "string")) errors.push("brief.outcomes must be an array of strings.");
    if (!Number.isInteger(brief.durationMinutes)) errors.push("brief.durationMinutes must be a whole number.");
    if (!Array.isArray(brief.inclusions) || brief.inclusions.some((item) => typeof item !== "string")) errors.push("brief.inclusions must be an array of strings.");
  }

  const theme = lesson.theme;
  if (!isRecord(theme) || typeof theme.name !== "string" || typeof theme.accent !== "string" || typeof theme.surface !== "string") {
    errors.push("theme requires string name, accent, and surface values.");
  }

  let embeddedImageSourceChars = 0;

  const assetIds = new Set<string>();
  const assetKinds = new Map<string, string>();
  if (!Array.isArray(lesson.assets)) {
    errors.push("assets must be an array.");
  } else {
    lesson.assets.forEach((asset, index) => {
      const path = `assets[${index}]`;
      if (!isRecord(asset)) { errors.push(`${path} must be an object.`); return; }
      if (!hasText(asset.id)) errors.push(`${path}.id is required.`);
      else if (assetIds.has(asset.id)) errors.push(`${path}.id must be unique.`);
      else { assetIds.add(asset.id); if (typeof asset.kind === "string") assetKinds.set(asset.id, asset.kind); }
      if (asset.kind !== "image" && asset.kind !== "video") errors.push(`${path}.kind must be image or video.`);
      if (asset.status !== "placeholder" && asset.status !== "ready") errors.push(`${path}.status must be placeholder or ready.`);
      if (typeof asset.purpose !== "string" || typeof asset.description !== "string" || typeof asset.aspectRatio !== "string") errors.push(`${path} requires string purpose, description, and aspectRatio values.`);
      if (asset.url !== undefined && !(asset.kind === "image" ? isSafeImageSource(asset.url) : isSecureUrl(asset.url))) {
        errors.push(asset.kind === "image"
          ? `${path}.url must be a safe PNG, JPEG, WebP upload or credential-free HTTPS URL.`
          : `${path}.url must use credential-free HTTPS.`);
      }
      if (asset.kind === "image" && isEmbeddedImageSource(asset.url)) embeddedImageSourceChars += asset.url.length;
      if (asset.fileName !== undefined && typeof asset.fileName !== "string") errors.push(`${path}.fileName must be a string.`);
      if (asset.altTextDraft !== undefined && typeof asset.altTextDraft !== "string") errors.push(`${path}.altTextDraft must be a string.`);
      if (asset.transcriptRequired !== undefined && typeof asset.transcriptRequired !== "boolean") errors.push(`${path}.transcriptRequired must be a boolean.`);
      if (asset.transcript !== undefined && typeof asset.transcript !== "string") errors.push(`${path}.transcript must be a string.`);
    });
  }

  const blockIds = new Set<string>();
  const interactionTargets: { path: string; targetId: string }[] = [];
  if (!Array.isArray(lesson.blocks)) {
    errors.push("blocks must be an array.");
  } else {
    lesson.blocks.forEach((block, index) => {
      const path = `blocks[${index}]`;
      if (!isRecord(block)) { errors.push(`${path} must be an object.`); return; }
      if (!hasText(block.id)) errors.push(`${path}.id is required.`);
      else if (blockIds.has(block.id)) errors.push(`${path}.id must be unique.`);
      else blockIds.add(block.id);
      if (!["text", "callout", "image", "video", "iframe", "code", "question", "button"].includes(String(block.kind))) errors.push(`${path}.kind is not registered.`);
      if (block.version !== BLOCK_SCHEMA_VERSION) errors.push(`${path}.version must be ${BLOCK_SCHEMA_VERSION}.`);
      if (!hasText(block.variant)) errors.push(`${path}.variant is required.`);
      if (typeof block.title !== "string" || typeof block.body !== "string") errors.push(`${path}.title and body must be strings.`);

      if (block.kind === "button") {
        if (typeof block.label !== "string") errors.push(`${path}.label must be a string.`);
        if (block.symbol !== undefined && (typeof block.symbol !== "string" || Array.from(block.symbol).length > MAX_BUTTON_SYMBOL_LENGTH)) errors.push(`${path}.symbol must contain at most ${MAX_BUTTON_SYMBOL_LENGTH} characters.`);
        if (block.style !== "primary" && block.style !== "secondary" && block.style !== "text") errors.push(`${path}.style must be primary, secondary, or text.`);
        if (block.alignment !== "left" && block.alignment !== "center" && block.alignment !== "right") errors.push(`${path}.alignment must be left, center, or right.`);
      }
      if (block.kind === "callout" && !["idea", "note", "warning"].includes(String(block.tone))) errors.push(`${path}.tone must be idea, note, or warning.`);
      if (block.kind === "image" || block.kind === "video") {
        if (!hasText(block.assetId)) errors.push(`${path}.assetId is required.`);
        else if (!assetIds.has(block.assetId) || assetKinds.get(block.assetId) !== block.kind) errors.push(`${path}.assetId must reference a ${block.kind} asset.`);
      }
      if (block.kind === "iframe") {
        if (typeof block.accessibleTitle !== "string") errors.push(`${path}.accessibleTitle must be a string.`);
        if (block.embedUrl !== undefined && !isSecureUrl(block.embedUrl)) errors.push(`${path}.embedUrl must use HTTPS.`);
        if (block.fallbackUrl !== undefined && !isSecureUrl(block.fallbackUrl)) errors.push(`${path}.fallbackUrl must use HTTPS.`);
      }
      if (block.kind === "code" && (typeof block.language !== "string" || typeof block.source !== "string" || block.runnable !== false)) errors.push(`${path} requires string language/source fields and runnable false.`);

      if (block.kind === "question") {
        if (typeof block.correctFeedback !== "string" || typeof block.incorrectFeedback !== "string") errors.push(`${path} requires string feedback fields.`);
        if (block.reviewStatus !== "draft" && block.reviewStatus !== "reviewed") errors.push(`${path}.reviewStatus must be draft or reviewed.`);
        if (block.questionType === "numeric") {
          if (block.answer !== null && (typeof block.answer !== "number" || !Number.isFinite(block.answer))) errors.push(`${path}.answer must be null or finite.`);
          if (block.tolerance !== null && (typeof block.tolerance !== "number" || !Number.isFinite(block.tolerance))) errors.push(`${path}.tolerance must be null or finite.`);
          if (block.alternativeAnswers !== undefined && (!Array.isArray(block.alternativeAnswers) || block.alternativeAnswers.some((answer) => typeof answer !== "number" || !Number.isFinite(answer)))) errors.push(`${path}.alternativeAnswers must contain only finite numbers.`);
          if ("options" in block || "correctOptionId" in block || "correctOptionIds" in block) errors.push(`${path} mixes numeric and choice fields.`);
        } else if (block.questionType === "single-choice") {
          const optionIds = new Set<string>();
          if (!Array.isArray(block.options)) errors.push(`${path}.options must be an array.`);
          else block.options.forEach((option, optionIndex) => {
            const optionPath = `${path}.options[${optionIndex}]`;
            if (!isRecord(option)) { errors.push(`${optionPath} must be an object.`); return; }
            if (!hasText(option.id)) errors.push(`${optionPath}.id is required.`);
            else if (optionIds.has(option.id)) errors.push(`${optionPath}.id must be unique within the question.`);
            else optionIds.add(option.id);
            if (typeof option.label !== "string") errors.push(`${optionPath}.label must be a string.`);
            if (option.feedback !== undefined && typeof option.feedback !== "string") errors.push(`${optionPath}.feedback must be a string.`);
          });
          if (block.correctOptionId !== null && typeof block.correctOptionId !== "string") errors.push(`${path}.correctOptionId must be null or a string.`);
          else if (typeof block.correctOptionId === "string" && !optionIds.has(block.correctOptionId)) errors.push(`${path}.correctOptionId must reference an existing option.`);
          if ("answer" in block || "tolerance" in block || "alternativeAnswers" in block || "correctOptionIds" in block) errors.push(`${path} mixes fields from incompatible question types.`);
        } else if (block.questionType === "multiple-select") {
          const optionIds = new Set<string>();
          if (!Array.isArray(block.options)) errors.push(`${path}.options must be an array.`);
          else block.options.forEach((option, optionIndex) => {
            const optionPath = `${path}.options[${optionIndex}]`;
            if (!isRecord(option)) { errors.push(`${optionPath} must be an object.`); return; }
            if (!hasText(option.id)) errors.push(`${optionPath}.id is required.`);
            else if (optionIds.has(option.id)) errors.push(`${optionPath}.id must be unique within the question.`);
            else optionIds.add(option.id);
            if (typeof option.label !== "string") errors.push(`${optionPath}.label must be a string.`);
            if (option.feedback !== undefined && typeof option.feedback !== "string") errors.push(`${optionPath}.feedback must be a string.`);
          });
          if (!Array.isArray(block.correctOptionIds)) {
            errors.push(`${path}.correctOptionIds must be an array.`);
          } else {
            const correctOptionIds = new Set<string>();
            block.correctOptionIds.forEach((optionId, optionIndex) => {
              if (typeof optionId !== "string") errors.push(`${path}.correctOptionIds[${optionIndex}] must be a string.`);
              else if (correctOptionIds.has(optionId)) errors.push(`${path}.correctOptionIds must not contain duplicate option ids.`);
              else {
                correctOptionIds.add(optionId);
                if (optionId && !optionIds.has(optionId)) errors.push(`${path}.correctOptionIds[${optionIndex}] must reference an existing option.`);
              }
            });
          }
          if ("answer" in block || "tolerance" in block || "alternativeAnswers" in block || "correctOptionId" in block) errors.push(`${path} mixes fields from incompatible question types.`);
        } else if (block.questionType === "algebraic-expression") {
          if (block.answer !== null && typeof block.answer !== "string") errors.push(`${path}.answer must be null or a string.`);
          if ("options" in block || "correctOptionId" in block || "correctOptionIds" in block || "tolerance" in block || "alternativeAnswers" in block) errors.push(`${path} mixes fields from incompatible question types.`);
        } else errors.push(`${path}.questionType must be numeric, single-choice, multiple-select, or algebraic-expression.`);
      }

      if (block.interactions !== undefined) {
        if (!Array.isArray(block.interactions)) errors.push(`${path}.interactions must be an array.`);
        else {
          const interactionIds = new Set<string>();
          block.interactions.forEach((interaction, interactionIndex) => {
          const interactionPath = `${path}.interactions[${interactionIndex}]`;
          if (!isRecord(interaction)) { errors.push(`${interactionPath} must be an object.`); return; }
          if (!hasText(interaction.id)) errors.push(`${interactionPath}.id is required.`);
          else if (interactionIds.has(interaction.id)) errors.push(`${interactionPath}.id must be unique within the block.`);
          else interactionIds.add(interaction.id);
          if (typeof interaction.label !== "string") errors.push(`${interactionPath}.label must be a string.`);
          if (interaction.trigger !== "click") errors.push(`${interactionPath}.trigger must be click.`);
          if (!["focus", "toggle-note", "open-link", "open-modal"].includes(String(interaction.action))) errors.push(`${interactionPath}.action is not supported.`);
          if (interaction.action === "open-link" && interaction.url !== undefined && !isSecureUrl(interaction.url)) errors.push(`${interactionPath}.url must be a secure URL when provided.`);
          const actionUsesTarget = interaction.action === "focus" || interaction.action === "toggle-note" || interaction.action === "open-modal";
          if (actionUsesTarget && hasText(interaction.targetId)) {
            interactionTargets.push({ path: interactionPath, targetId: interaction.targetId });
          } else if (actionUsesTarget && interaction.targetId !== undefined && typeof interaction.targetId !== "string") {
            errors.push(`${interactionPath}.targetId must be a string when provided.`);
          }
          });
        }
      }
    });
  }
  interactionTargets.forEach(({ path, targetId }) => { if (!blockIds.has(targetId)) errors.push(`${path}.targetId must reference an existing block.`); });

  const sectionValidation = validateLessonSections(lesson.sections, lesson.blocks, brief, "draft");
  errors.push(...sectionValidation.errors);
  const canonicalSectionImageChars = sectionValidation.embeddedImageSources.reduce(
    (total, source) => total + source.length,
    0,
  );
  if (embeddedImageSourceChars + canonicalSectionImageChars > MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS) errors.push("Embedded lesson images exceed the local recovery and portable JSON budget.");

  if (!Array.isArray(lesson.widgets)) errors.push("widgets must be an array.");
  else lesson.widgets.forEach((widget, index) => {
    if (!isRecord(widget) || !hasText(widget.id) || typeof widget.registryKey !== "string" || typeof widget.launchLabel !== "string") errors.push(`widgets[${index}] requires an id plus string registryKey and launchLabel values.`);
  });

  return errors.length ? { ok: false, errors } : { ok: true, document: lesson as LessonDocument };
}
