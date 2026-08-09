import type { LessonDocument } from "./lesson-document";
import { validateLessonDraft } from "./lesson-draft-validation";

export const LESSON_DRAFT_ENVELOPE_VERSION = 1 as const;
export const LESSON_DRAFT_STORAGE_KEY = "blockwise:lesson-draft:v1";

export type LessonDraftEnvelope = {
  envelopeVersion: typeof LESSON_DRAFT_ENVELOPE_VERSION;
  savedAt: string;
  document: LessonDocument;
};

export type LessonParseResult =
  | { ok: true; document: LessonDocument; savedAt?: string }
  | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function readJson(serialized: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(serialized) as unknown };
  } catch (error) {
    return {
      ok: false,
      error: `The JSON could not be read: ${error instanceof Error ? error.message : "invalid syntax"}`,
    };
  }
}

export function parseLessonJson(serialized: string): LessonParseResult {
  const parsed = readJson(serialized);
  if (!parsed.ok) return { ok: false, errors: [parsed.error] };
  const validation = validateLessonDraft(parsed.value);
  return validation.ok
    ? { ok: true, document: validation.document }
    : { ok: false, errors: validation.errors };
}

export function serializeLessonDraft(
  document: LessonDocument,
  savedAt = new Date().toISOString(),
): string {
  const envelope: LessonDraftEnvelope = {
    envelopeVersion: LESSON_DRAFT_ENVELOPE_VERSION,
    savedAt,
    document,
  };
  return JSON.stringify(envelope);
}

export function parseLessonDraft(serialized: string): LessonParseResult {
  const parsed = readJson(serialized);
  if (!parsed.ok) return { ok: false, errors: [parsed.error] };
  if (!isRecord(parsed.value)) return { ok: false, errors: ["The local draft envelope must be an object."] };
  if (parsed.value.envelopeVersion !== LESSON_DRAFT_ENVELOPE_VERSION) {
    return { ok: false, errors: ["This local draft uses an unsupported recovery version."] };
  }
  if (typeof parsed.value.savedAt !== "string" || Number.isNaN(Date.parse(parsed.value.savedAt))) {
    return { ok: false, errors: ["The local draft savedAt value is invalid."] };
  }
  const validation = validateLessonDraft(parsed.value.document);
  return validation.ok
    ? { ok: true, document: validation.document, savedAt: parsed.value.savedAt }
    : { ok: false, errors: validation.errors };
}

export function lessonDownloadName(document: LessonDocument): string {
  const slug = document.title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "lesson";
  return `${slug}.blockwise.json`;
}
