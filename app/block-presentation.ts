import type { CalloutBlock, QuestionBlock } from "./lesson-document";

export const DEFAULT_MEDIA_ASPECT_RATIO = "16 / 9";
export const MEDIA_ASPECT_RATIO_PRESETS = {
  "16-9": "16 / 9",
  "4-3": "4 / 3",
  "3-2": "3 / 2",
  "1-1": "1 / 1",
  "9-16": "9 / 16",
} as const;

export type MediaAspectRatioPreset = keyof typeof MEDIA_ASPECT_RATIO_PRESETS;
export type MediaAspectRatioPresentation = {
  key: MediaAspectRatioPreset | "custom";
  normalized: string;
  width: number;
  height: number;
};

const CALLOUT_PRESENTATION = {
  idea: { label: "Idea", mark: "i" },
  note: { label: "Note", mark: "N" },
  warning: { label: "Important", mark: "!" },
} as const satisfies Record<CalloutBlock["tone"], { label: string; mark: string }>;

export function getCalloutPresentation(tone: CalloutBlock["tone"]) {
  return CALLOUT_PRESENTATION[tone];
}

export function getQuestionTypeLabel(questionType: QuestionBlock["questionType"]): string {
  if (questionType === "numeric") return "Numeric response";
  if (questionType === "single-choice") return "Single choice";
  if (questionType === "multiple-select") return "Multiple select";
  return "Algebraic expression";
}

export function normalizeBlockVariant(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return normalized || "default";
}

export function normalizeMediaAspectRatio(value?: string): string {
  const match = value?.trim().match(/^(\d{1,4}(?:\.\d{1,3})?)\s*[:/]\s*(\d{1,4}(?:\.\d{1,3})?)$/);
  if (!match) return DEFAULT_MEDIA_ASPECT_RATIO;
  const width = Number(match[1]);
  const height = Number(match[2]);
  const ratio = width / height;
  if (!Number.isFinite(ratio) || width <= 0 || height <= 0 || ratio < 0.25 || ratio > 5) {
    return DEFAULT_MEDIA_ASPECT_RATIO;
  }
  return `${width} / ${height}`;
}

export function getMediaAspectRatioPreset(value?: string): MediaAspectRatioPreset {
  const presentation = getMediaAspectRatioPresentation(value);
  return presentation.key === "custom" ? "16-9" : presentation.key;
}

export function getMediaAspectRatioPresentation(value?: string): MediaAspectRatioPresentation {
  const normalized = normalizeMediaAspectRatio(value);
  const [widthText, heightText] = normalized.split("/").map((part) => part.trim());
  const width = Number(widthText);
  const height = Number(heightText);
  const ratio = width / height;
  const matching = (Object.entries(MEDIA_ASPECT_RATIO_PRESETS) as Array<[MediaAspectRatioPreset, string]>)
    .find(([, presetRatio]) => {
      const [presetWidth, presetHeight] = presetRatio.split("/").map((part) => Number(part.trim()));
      return Math.abs((presetWidth / presetHeight) - ratio) < 0.000001;
    });
  if (matching) {
    const [presetWidth, presetHeight] = matching[1].split("/").map((part) => Number(part.trim()));
    return { key: matching[0], normalized: matching[1], width: presetWidth, height: presetHeight };
  }
  return { key: "custom", normalized, width, height };
}
