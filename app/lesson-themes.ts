import type { CSSProperties } from "react";
import type { LessonDocument, LessonTheme } from "./lesson-document";

export type LessonThemePresetId = "classroom" | "corporate" | "business" | "studio" | "contrast";

type LessonThemeTokens = {
  text: string;
  muted: string;
  border: string;
  heroSurface: string;
  pageSurface: string;
  calloutSurface: string;
  questionSurface: string;
  focusRing: string;
  ideaAccent: string;
  noteAccent: string;
  warningAccent: string;
  codeSurface: string;
  codeText: string;
  feedbackCorrect: string;
  feedbackIncorrect: string;
  onAccent: string;
  bodyFont: string;
  headingFont: string;
  headingWeight: string;
  headingTracking: string;
  frameRadius: string;
  cardRadius: string;
  borderWidth: string;
  frameShadow: string;
  cardShadow: string;
  blockGap: string;
  controlRadius: string;
};

export type LessonThemePreset = {
  id: LessonThemePresetId;
  label: string;
  description: string;
  theme: LessonTheme;
  tokens: LessonThemeTokens;
};

export const LESSON_THEME_PRESETS: readonly LessonThemePreset[] = [
  {
    id: "classroom",
    label: "Classroom",
    description: "Calm green, warm paper, and an editorial heading voice.",
    theme: {
      name: "Blockwise classroom",
      accent: "#1f6b4f",
      surface: "#ffffff",
    },
    tokens: {
      text: "#18241f",
      muted: "#53605a",
      border: "#ceddd5",
      heroSurface: "linear-gradient(145deg, #173d30 0%, #245f48 62%, #3f7b61 100%)",
      pageSurface: "#f7f1e7",
      calloutSurface: "#f6f2e8",
      questionSurface: "#f3f8f5",
      focusRing: "#e6b75f",
      ideaAccent: "#1f6b4f",
      noteAccent: "#426b82",
      warningAccent: "#a26016",
      codeSurface: "#17231d",
      codeText: "#eef7f2",
      feedbackCorrect: "#247650",
      feedbackIncorrect: "#9b4438",
      onAccent: "#ffffff",
      bodyFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      headingFont: "Georgia, 'Times New Roman', serif",
      headingWeight: "500",
      headingTracking: "-0.025em",
      frameRadius: "20px",
      cardRadius: "16px",
      borderWidth: "1px",
      frameShadow: "0 24px 65px rgba(36, 48, 41, .13)",
      cardShadow: "0 12px 36px rgba(35, 57, 45, .08)",
      blockGap: "34px",
      controlRadius: "10px",
    },
  },
  {
    id: "corporate",
    label: "Corporate green",
    description: "Professional green, clean neutrals, and a disciplined modern rhythm.",
    theme: {
      name: "Blockwise corporate green",
      accent: "#176B57",
      surface: "#ffffff",
    },
    tokens: {
      text: "#17211d",
      muted: "#56645e",
      border: "#d5e0db",
      heroSurface: "linear-gradient(135deg, #123d32 0%, #17634e 100%)",
      pageSurface: "#f1f5f3",
      calloutSurface: "#edf6f2",
      questionSurface: "#f4f8f6",
      focusRing: "#0b6b50",
      ideaAccent: "#176B57",
      noteAccent: "#45697a",
      warningAccent: "#985b16",
      codeSurface: "#15231d",
      codeText: "#f1f7f4",
      feedbackCorrect: "#17623f",
      feedbackIncorrect: "#963e32",
      onAccent: "#ffffff",
      bodyFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      headingFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      headingWeight: "720",
      headingTracking: "-0.03em",
      frameRadius: "16px",
      cardRadius: "12px",
      borderWidth: "1px",
      frameShadow: "0 20px 55px rgba(18, 61, 50, .10)",
      cardShadow: "0 8px 24px rgba(18, 61, 50, .06)",
      blockGap: "32px",
      controlRadius: "8px",
    },
  },
  {
    id: "business",
    label: "Business studies",
    description: "Corporate ink, boardroom teal, and structured report-like rhythm.",
    theme: {
      name: "Blockwise business studies",
      accent: "#00705F",
      surface: "#FFFDF8",
    },
    tokens: {
      text: "#102632",
      muted: "#53636B",
      border: "#BAC7C9",
      heroSurface: "linear-gradient(104deg, #0D1F2A 0%, #142F3A 63%, #00705F 63%, #008A73 100%)",
      pageSurface: "#E8EEF0",
      calloutSurface: "#F4EFE3",
      questionSurface: "#E6F0EE",
      focusRing: "#A5701B",
      ideaAccent: "#00705F",
      noteAccent: "#345D73",
      warningAccent: "#925B11",
      codeSurface: "#0D1F2A",
      codeText: "#F7F4EA",
      feedbackCorrect: "#006847",
      feedbackIncorrect: "#963D36",
      onAccent: "#ffffff",
      bodyFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      headingFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      headingWeight: "620",
      headingTracking: "-0.012em",
      frameRadius: "8px",
      cardRadius: "4px",
      borderWidth: "1px",
      frameShadow: "0 16px 42px rgba(13, 31, 42, .13)",
      cardShadow: "0 4px 12px rgba(13, 31, 42, .06)",
      blockGap: "32px",
      controlRadius: "4px",
    },
  },
  {
    id: "studio",
    label: "Studio",
    description: "Electric blue, clean white, and a crisp modern heading voice.",
    theme: {
      name: "Blockwise studio",
      accent: "#265fca",
      surface: "#ffffff",
    },
    tokens: {
      text: "#17223b",
      muted: "#56627a",
      border: "#ccd7ed",
      heroSurface: "linear-gradient(140deg, #0d1b35 0%, #173c77 58%, #266ce0 100%)",
      pageSurface: "#eef4ff",
      calloutSurface: "#f2f5fb",
      questionSurface: "#eef4ff",
      focusRing: "#5d8ff0",
      ideaAccent: "#265fca",
      noteAccent: "#6757c2",
      warningAccent: "#9a5d18",
      codeSurface: "#111b31",
      codeText: "#f5f8ff",
      feedbackCorrect: "#176548",
      feedbackIncorrect: "#9a3f38",
      onAccent: "#ffffff",
      bodyFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      headingFont: "Inter, ui-sans-serif, system-ui, sans-serif",
      headingWeight: "780",
      headingTracking: "-0.04em",
      frameRadius: "16px",
      cardRadius: "12px",
      borderWidth: "1px",
      frameShadow: "0 22px 70px rgba(29, 53, 101, .16)",
      cardShadow: "0 12px 34px rgba(35, 71, 140, .09)",
      blockGap: "30px",
      controlRadius: "8px",
    },
  },
  {
    id: "contrast",
    label: "High contrast",
    description: "Black, white, and gold with stronger visual boundaries.",
    theme: {
      name: "Blockwise high contrast",
      accent: "#111111",
      surface: "#ffffff",
    },
    tokens: {
      text: "#000000",
      muted: "#292929",
      border: "#595959",
      heroSurface: "#000000",
      pageSurface: "#ffffff",
      calloutSurface: "#fff6ce",
      questionSurface: "#f4f4f4",
      focusRing: "#f0bd00",
      ideaAccent: "#000000",
      noteAccent: "#005fcc",
      warningAccent: "#9a5100",
      codeSurface: "#000000",
      codeText: "#ffffff",
      feedbackCorrect: "#075f2f",
      feedbackIncorrect: "#8b1f18",
      onAccent: "#ffffff",
      bodyFont: "Arial, Helvetica, sans-serif",
      headingFont: "Arial, Helvetica, sans-serif",
      headingWeight: "900",
      headingTracking: "-0.02em",
      frameRadius: "0px",
      cardRadius: "0px",
      borderWidth: "2px",
      frameShadow: "none",
      cardShadow: "none",
      blockGap: "28px",
      controlRadius: "0px",
    },
  },
] as const;

const DEFAULT_THEME_PRESET = LESSON_THEME_PRESETS[0];

export function getLessonThemePreset(id: LessonThemePresetId): LessonThemePreset {
  return LESSON_THEME_PRESETS.find((preset) => preset.id === id) ?? DEFAULT_THEME_PRESET;
}

export function getLessonThemePresetId(theme: LessonTheme): LessonThemePresetId {
  const matchingName = LESSON_THEME_PRESETS.find((preset) => preset.theme.name === theme.name);
  if (matchingName) return matchingName.id;

  const matchingAccent = LESSON_THEME_PRESETS.find(
    (preset) => preset.theme.accent.toLowerCase() === theme.accent.toLowerCase(),
  );
  return matchingAccent?.id ?? DEFAULT_THEME_PRESET.id;
}

export function applyLessonTheme(
  document: LessonDocument,
  presetId: LessonThemePresetId,
): LessonDocument {
  const preset = getLessonThemePreset(presetId);
  return {
    ...document,
    theme: { ...preset.theme },
  };
}

type LessonThemeStyle = CSSProperties & Record<`--lesson-${string}`, string>;

export function getLessonThemeStyle(theme: LessonTheme): LessonThemeStyle {
  const preset = getLessonThemePreset(getLessonThemePresetId(theme));
  return {
    "--lesson-accent": theme.accent,
    "--lesson-surface": theme.surface,
    "--lesson-text": preset.tokens.text,
    "--lesson-muted": preset.tokens.muted,
    "--lesson-border": preset.tokens.border,
    "--lesson-hero-surface": preset.tokens.heroSurface,
    "--lesson-page-surface": preset.tokens.pageSurface,
    "--lesson-callout-surface": preset.tokens.calloutSurface,
    "--lesson-question-surface": preset.tokens.questionSurface,
    "--lesson-focus-ring": preset.tokens.focusRing,
    "--lesson-idea-accent": preset.tokens.ideaAccent,
    "--lesson-note-accent": preset.tokens.noteAccent,
    "--lesson-warning-accent": preset.tokens.warningAccent,
    "--lesson-code-surface": preset.tokens.codeSurface,
    "--lesson-code-text": preset.tokens.codeText,
    "--lesson-feedback-correct": preset.tokens.feedbackCorrect,
    "--lesson-feedback-incorrect": preset.tokens.feedbackIncorrect,
    "--lesson-on-accent": preset.tokens.onAccent,
    "--lesson-body-font": preset.tokens.bodyFont,
    "--lesson-heading-font": preset.tokens.headingFont,
    "--lesson-heading-weight": preset.tokens.headingWeight,
    "--lesson-heading-tracking": preset.tokens.headingTracking,
    "--lesson-frame-radius": preset.tokens.frameRadius,
    "--lesson-card-radius": preset.tokens.cardRadius,
    "--lesson-border-width": preset.tokens.borderWidth,
    "--lesson-frame-shadow": preset.tokens.frameShadow,
    "--lesson-card-shadow": preset.tokens.cardShadow,
    "--lesson-block-gap": preset.tokens.blockGap,
    "--lesson-control-radius": preset.tokens.controlRadius,
  };
}
