import assert from "node:assert/strict";
import test from "node:test";
import { starterLessonDocument } from "../app/lesson-document";
import {
  LESSON_THEME_PRESETS,
  applyLessonTheme,
  getLessonThemePreset,
  getLessonThemePresetId,
  getLessonThemeStyle,
} from "../app/lesson-themes";

test("registers corporate green as the starter lesson theme", () => {
  assert.deepEqual(
    LESSON_THEME_PRESETS.map((preset) => preset.id).sort(),
    ["business", "classroom", "contrast", "corporate", "studio"],
  );

  const corporate = getLessonThemePreset("corporate");
  assert.equal(corporate.theme.name, "Blockwise corporate green");
  assert.equal(corporate.theme.accent, "#176B57");
  assert.equal(getLessonThemePresetId(corporate.theme), "corporate");
  assert.deepEqual(starterLessonDocument.theme, corporate.theme);

  const business = getLessonThemePreset("business");
  assert.equal(business.theme.name, "Blockwise business studies");
  assert.equal(business.label, "Business studies");
  assert.equal(business.theme.accent, "#00705F");
  assert.equal(business.tokens.focusRing, "#A5701B");
  assert.equal(getLessonThemePresetId(business.theme), "business");
});

test("theme presets resolve to scoped semantic lesson tokens", () => {
  for (const preset of LESSON_THEME_PRESETS) {
    const style = getLessonThemeStyle(preset.theme);
    assert.equal(getLessonThemePresetId(preset.theme), preset.id);
    assert.equal(style["--lesson-accent"], preset.theme.accent);
    assert.equal(style["--lesson-surface"], preset.theme.surface);
    assert.equal(style["--lesson-text"], preset.tokens.text);
    assert.equal(style["--lesson-muted"], preset.tokens.muted);
    assert.equal(style["--lesson-callout-surface"], preset.tokens.calloutSurface);
    assert.equal(style["--lesson-question-surface"], preset.tokens.questionSurface);
    assert.equal(style["--lesson-focus-ring"], preset.tokens.focusRing);
    assert.equal(style["--lesson-body-font"], preset.tokens.bodyFont);
    assert.equal(style["--lesson-heading-font"], preset.tokens.headingFont);
    assert.equal(style["--lesson-hero-surface"], preset.tokens.heroSurface);
    assert.equal(style["--lesson-page-surface"], preset.tokens.pageSurface);
    assert.equal(style["--lesson-idea-accent"], preset.tokens.ideaAccent);
    assert.equal(style["--lesson-note-accent"], preset.tokens.noteAccent);
    assert.equal(style["--lesson-warning-accent"], preset.tokens.warningAccent);
    assert.equal(style["--lesson-code-surface"], preset.tokens.codeSurface);
    assert.equal(style["--lesson-code-text"], preset.tokens.codeText);
    assert.equal(style["--lesson-feedback-correct"], preset.tokens.feedbackCorrect);
    assert.equal(style["--lesson-feedback-incorrect"], preset.tokens.feedbackIncorrect);
    assert.equal(style["--lesson-on-accent"], preset.tokens.onAccent);
    assert.equal(style["--lesson-heading-weight"], preset.tokens.headingWeight);
    assert.equal(style["--lesson-heading-tracking"], preset.tokens.headingTracking);
    assert.equal(style["--lesson-frame-radius"], preset.tokens.frameRadius);
    assert.equal(style["--lesson-card-radius"], preset.tokens.cardRadius);
    assert.equal(style["--lesson-control-radius"], preset.tokens.controlRadius);
    assert.equal(style["--lesson-border"], preset.tokens.border);
    assert.equal(style["--lesson-border-width"], preset.tokens.borderWidth);
    assert.equal(style["--lesson-frame-shadow"], preset.tokens.frameShadow);
    assert.equal(style["--lesson-card-shadow"], preset.tokens.cardShadow);
    assert.equal(style["--lesson-block-gap"], preset.tokens.blockGap);
  }
});

test("applying a theme changes only the lesson theme contract", () => {
  const original = structuredClone(starterLessonDocument);
  original.theme = { ...getLessonThemePreset("studio").theme };
  const themed = applyLessonTheme(original, "corporate");

  assert.notDeepEqual(themed.theme, original.theme);
  assert.deepEqual(themed.theme, getLessonThemePreset("corporate").theme);
  assert.deepEqual(themed.blocks, original.blocks);
  assert.deepEqual(themed.assets, original.assets);
  assert.deepEqual(themed.widgets, original.widgets);
  assert.deepEqual(themed.brief, original.brief);
  assert.equal(themed.id, original.id);
  assert.equal(themed.schemaVersion, original.schemaVersion);
});
