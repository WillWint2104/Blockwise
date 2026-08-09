import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  createLessonHtmlExport,
  lessonHtmlDownloadName,
} from "../app/lesson-html-export";
import {
  BLOCK_SCHEMA_VERSION,
  starterLessonDocument,
  type ButtonBlock,
  type IframeBlock,
  type LessonDocument,
  type SingleChoiceQuestionBlock,
} from "../app/lesson-document";
import {
  LESSON_THEME_PRESETS,
} from "../app/lesson-themes";

const EMBEDDED_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlS8AAAAASUVORK5CYII=";

function completeLesson(): LessonDocument {
  const document = structuredClone(starterLessonDocument);
  document.widgets = [];
  const image = document.assets.find((asset) => asset.kind === "image");
  assert.ok(image);
  image.status = "ready";
  image.url = "https://cdn.example.com/gradient.png";
  image.altTextDraft = "A line graph showing a rise of six over a run of three.";

  const video = document.assets.find((asset) => asset.kind === "video");
  assert.ok(video);
  video.status = "ready";
  video.url = "https://cdn.example.com/gradient.mp4";
  video.transcript = "Choose two points, calculate the rise, then divide by the run.";

  const embed: IframeBlock = {
    id: "block-gradient-embed",
    kind: "iframe",
    version: BLOCK_SCHEMA_VERSION,
    variant: "responsive",
    title: "Explore a graph",
    body: "Move the points and compare the rise and run.",
    accessibleTitle: "Interactive gradient graph",
    embedUrl: "https://activity.example.com/gradient",
    fallbackUrl: "https://activity.example.com/gradient-accessible",
  };
  document.blocks.splice(4, 0, embed);
  return document;
}

test("creates deterministic standalone HTML for every current lesson surface", () => {
  const document = completeLesson();
  const first = createLessonHtmlExport(document);
  const second = createLessonHtmlExport(document);

  assert.equal(first.filename, "gradient-and-change.html");
  assert.equal(lessonHtmlDownloadName(document), first.filename);
  assert.equal(first.html, second.html);
  assert.deepEqual(first.warnings, []);
  assert.match(first.html, /^<!doctype html>/);
  assert.match(first.html, /Content-Security-Policy/);
  assert.doesNotMatch(first.html, /unsafe-inline|unsafe-eval/);
  assert.match(first.html, /img-src https:\/\/cdn\.example\.com/);
  assert.match(first.html, /id="bw-block-1"/);
  const exportedStyle = first.html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? "";
  const exportedScript = first.html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
  assert.ok(first.html.includes(`sha256-${createHash("sha256").update(exportedStyle).digest("base64")}`));
  assert.ok(first.html.includes(`sha256-${createHash("sha256").update(exportedScript).digest("base64")}`));
  assert.match(first.html, /data-block-kind="text"/);
  assert.match(first.html, /data-block-kind="image"/);
  assert.match(first.html, /data-block-kind="video"/);
  assert.match(first.html, /data-block-kind="iframe"/);
  assert.match(first.html, /data-block-kind="code"/);
  assert.match(first.html, /data-block-kind="question"/);
  assert.match(first.html, /src="https:\/\/cdn\.example\.com\/gradient\.png"/);
  assert.match(first.html, /<video[^>]+controls[^>]+playsinline/);
  assert.match(first.html, /Read transcript/);
  assert.match(first.html, /data-question-type="numeric"/);
  assert.match(first.html, /data-focus-control/);
  assert.match(first.html, /reading-progress-bar/);
});

test("places title and outcomes outside the continuous block flow", () => {
  const document = completeLesson();
  document.brief.audience = "PRIVATE AUTHORING AUDIENCE NOTE";
  const html = createLessonHtmlExport(document).html;
  const titleIndex = html.indexOf('data-section-type="title"');
  const outcomesIndex = html.indexOf('data-section-type="outcomes"');
  const contentIndex = html.indexOf('data-section-type="content"');
  const firstBlockIndex = html.indexOf("data-lesson-block");

  assert.ok(titleIndex > -1);
  assert.ok(titleIndex < outcomesIndex);
  assert.ok(outcomesIndex < contentIndex);
  assert.ok(contentIndex < firstBlockIndex);
  assert.doesNotMatch(html.slice(titleIndex, outcomesIndex), /data-lesson-block/);
  assert.doesNotMatch(html.slice(outcomesIndex, contentIndex), /data-lesson-block/);
  assert.match(html.slice(contentIndex), /class="lesson-content-flow[^\"]*"[\s\S]*data-lesson-block/);
  assert.match(html, /class="outcome-number" aria-hidden="true"/);
  assert.match(html, /class="theme-corporate"/);
  assert.match(html, /2 learning outcomes/);
  assert.doesNotMatch(html, /Teacher-curated notes|Worked example|PRIVATE AUTHORING AUDIENCE NOTE/);

  for (const preset of LESSON_THEME_PRESETS) {
    const themed = structuredClone(document);
    themed.theme = { ...preset.theme };
    const themedHtml = createLessonHtmlExport(themed).html;
    assert.match(themedHtml, new RegExp(`class="theme-${preset.id}"`));
    assert.match(themedHtml, new RegExp(`${preset.label} theme`));
  }
});

test("exports outcomes imagery, syllabus references, and authored pacing", () => {
  const document = completeLesson();
  document.brief.outcomes.push("Connect gradient to a syllabus outcome.");
  document.outcomesPresentation = {
    mode: "single",
    itemsPerPage: 8,
    image: {
      url: "https://images.example.com/outcomes.jpg",
      altText: "Students comparing the slopes of several straight lines.",
      placement: "right",
    },
    syllabusLinks: [{
      outcomeIndex: 0,
      label: "View syllabus outcome",
      url: "https://curriculum.example.com/mathematics/outcome-1",
    }],
  };
  document.contentPresentation = { mode: "chunked", itemsPerPage: 2, layout: "cards" };

  const lessonExport = createLessonHtmlExport(document);
  assert.deepEqual(lessonExport.warnings, []);
  assert.match(lessonExport.html, /class="lesson-outcomes-section outcomes-image-right"/);
  assert.match(lessonExport.html, /src="https:\/\/images\.example\.com\/outcomes\.jpg"/);
  assert.match(lessonExport.html, /alt="Students comparing the slopes of several straight lines\."/);
  assert.match(lessonExport.html, /href="https:\/\/curriculum\.example\.com\/mathematics\/outcome-1"/);
  assert.match(lessonExport.html, /View syllabus outcome/);
  assert.match(lessonExport.html, /data-deck-mode="single"/);
  assert.match(lessonExport.html, /Learning outcomes page 3 of 3/);
  assert.match(lessonExport.html, /data-content-layout="cards"/);
  assert.match(lessonExport.html, /Lesson content page 4 of 4/);
  assert.match(lessonExport.html, /aria-label="Learning outcomes pages" hidden/);
  assert.match(lessonExport.html, /img-src https:\/\/cdn\.example\.com https:\/\/images\.example\.com/);
});

test("serializes scroll, chunked, and single-item section modes without hiding no-script content", () => {
  const expectedPages = {
    scroll: { outcomes: 1, content: 1 },
    chunked: { outcomes: 2, content: 4 },
    single: { outcomes: 3, content: 7 },
  } as const;

  for (const mode of ["scroll", "chunked", "single"] as const) {
    const document = completeLesson();
    document.brief.outcomes.push("Interpret gradient in context.");
    document.outcomesPresentation = { mode, itemsPerPage: 2 };
    document.contentPresentation = { mode, itemsPerPage: 2, layout: "flow" };
    const html = createLessonHtmlExport(document).html;
    const outcomePages = [...html.matchAll(/aria-label="Learning outcomes page \d+ of \d+"/g)].length;
    const contentPages = [...html.matchAll(/aria-label="Lesson content page \d+ of \d+"/g)].length;
    assert.equal(outcomePages, expectedPages[mode].outcomes);
    assert.equal(contentPages, expectedPages[mode].content);
    assert.match(html, new RegExp(`data-section-type="outcomes" data-paging-mode="${mode}"`));
    assert.match(html, new RegExp(`data-section-type="content" data-paging-mode="${mode}"`));
    assert.doesNotMatch(html, /data-deck-page[^>]* hidden/);
  }
});

test("exports secure reusable buttons for links, focus, note reveals, and accessible modals", () => {
  const document = completeLesson();
  const makeButton = (
    id: string,
    label: string,
    action: "open-link" | "focus" | "toggle-note" | "open-modal",
    targetId?: string,
    url?: string,
  ): ButtonBlock => ({
    id,
    kind: "button",
    version: BLOCK_SCHEMA_VERSION,
    variant: "action",
    title: label,
    body: `Use ${label.toLowerCase()} to continue this lesson.`,
    label,
    symbol: "\u2192",
    style: action === "open-link" ? "primary" : "secondary",
    alignment: "center",
    interactions: [{
      id: `${id}-click`,
      trigger: "click",
      action,
      label,
      ...(targetId ? { targetId } : {}),
      ...(url ? { url } : {}),
    }],
  });
  document.blocks.push(
    makeButton("button-link", "Open syllabus", "open-link", undefined, "https://curriculum.example.com/outcome"),
    makeButton("button-focus", "Focus explanation", "focus", "block-gradient-intro"),
    makeButton("button-note", "Show key idea", "toggle-note", "block-key-idea"),
    makeButton("button-modal", "Open graph detail", "open-modal", "block-gradient-image"),
  );

  const lessonExport = createLessonHtmlExport(document);
  assert.equal(lessonExport.warnings.some((warning) => warning.includes("button block")), false);
  assert.match(lessonExport.html, /data-block-kind="button"/);
  assert.match(lessonExport.html, /data-button-style="primary"/);
  assert.match(lessonExport.html, /href="https:\/\/curriculum\.example\.com\/outcome" target="_blank" rel="noopener noreferrer"/);
  assert.match(lessonExport.html, /data-lesson-action="focus" data-action-target="bw-block-1"/);
  assert.match(lessonExport.html, /data-lesson-action="toggle-note" data-action-target="bw-block-2" aria-controls="bw-block-2" aria-pressed="false"/);
  assert.match(lessonExport.html, /data-lesson-action="open-modal" data-action-target="bw-block-3" aria-controls="lesson-modal" aria-haspopup="dialog"/);
  assert.match(lessonExport.html, /<dialog id="lesson-modal"[^>]+aria-labelledby="lesson-modal-title"/);
  assert.match(lessonExport.html, /data-modal-close>Close<\/button>/);
  assert.match(lessonExport.html, /classList\.toggle\("is-highlighted-note",highlighted\)/);
  assert.match(lessonExport.html, /Note highlighted:/);
  assert.match(lessonExport.html, /if\(nextPage!==active&&focused\)\{clearFocus\(\);\}/);
  assert.match(lessonExport.html, /var pageChanged=control\.closest\("\[data-deck-page\]"\)!==target\.closest\("\[data-deck-page\]"\)/);
  assert.match(lessonExport.html, /typeof modal\.showModal==="function"/);
  const modalSource = lessonExport.html.match(/function openModal\(target,control\)\{([\s\S]*?)\n  \}\n  if\(modal\)/)?.[1] ?? "";
  assert.ok(modalSource);
  assert.doesNotMatch(modalSource, /showContainingDeckPage/);

  const unsafe = structuredClone(document);
  const linkButton = unsafe.blocks.find((block) => block.id === "button-link");
  assert.ok(linkButton?.kind === "button");
  linkButton.interactions![0].url = "javascript:alert(1)";
  const unsafeExport = createLessonHtmlExport(unsafe);
  assert.doesNotMatch(unsafeExport.html, /href="javascript:/);
  assert.ok(unsafeExport.warnings.some((warning) => warning.includes("button block")));
});

test("exports embeds with a fixed sandbox and safe external fallback", () => {
  const document = completeLesson();
  const html = createLessonHtmlExport(document).html;

  assert.match(html, /<iframe src="https:\/\/activity\.example\.com\/gradient"/);
  assert.match(html, /title="Interactive gradient graph"/);
  assert.match(html, /sandbox="allow-forms allow-pointer-lock allow-presentation allow-scripts"/);
  assert.doesNotMatch(html, /allow-same-origin/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /referrerpolicy="no-referrer"/);

  const embed = document.blocks.find((block) => block.kind === "iframe");
  assert.ok(embed && embed.kind === "iframe");
  embed.embedUrl = "javascript:alert(1)";
  const unsafe = createLessonHtmlExport(document);
  assert.doesNotMatch(unsafe.html, /src="javascript:/);
  assert.match(unsafe.html, /Embedded activity unavailable/);
  assert.ok(unsafe.warnings.some((warning) => warning.includes("embed block")));
});

test("escapes authored text and display-only code without weakening theme CSS", () => {
  const document = completeLesson();
  document.title = '</title><script id="lesson-attack">alert(1)</script>';
  document.brief.sourceSummary = "PRIVATE SOURCE NOTES MUST NOT BE EXPORTED";
  document.theme.accent = "red;</style><script id=theme-attack>alert(1)</script>";
  const text = document.blocks.find((block) => block.kind === "text");
  assert.ok(text && text.kind === "text");
  text.body = '<img src=x onerror="alert(1)">';
  const code = document.blocks.find((block) => block.kind === "code");
  assert.ok(code && code.kind === "code");
  code.source = '</code><script id="code-attack">alert(1)</script>';

  const html = createLessonHtmlExport(document).html;
  assert.doesNotMatch(html, /id="lesson-attack"/);
  assert.doesNotMatch(html, /id=theme-attack/);
  assert.doesNotMatch(html, /id="code-attack"/);
  assert.match(html, /&lt;\/title&gt;&lt;script id=&quot;lesson-attack&quot;&gt;/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /&lt;\/code&gt;&lt;script id=&quot;code-attack&quot;&gt;/);
  assert.match(html, /--accent:#176[Bb]57/);
});

test("serializes reviewed single-choice grading and targeted feedback", () => {
  const document = completeLesson();
  const choice: SingleChoiceQuestionBlock = {
    id: "block-choice-test",
    kind: "question",
    version: BLOCK_SCHEMA_VERSION,
    variant: "single-choice",
    title: "Choose the positive gradient",
    body: "Which value represents a line rising from left to right?",
    questionType: "single-choice",
    options: [
      { id: "negative", label: "-2", feedback: "A negative gradient falls from left to right." },
      { id: "positive", label: "2" },
    ],
    correctOptionId: "positive",
    reviewStatus: "reviewed",
    correctFeedback: "Correct — a positive gradient rises.",
    incorrectFeedback: "Review the sign of the gradient.",
  };
  document.blocks.push(choice);

  const html = createLessonHtmlExport(document).html;
  assert.match(html, /data-question-type="single-choice"/);
  assert.match(html, /data-correct-option="positive"/);
  assert.match(html, /data-option-feedback="negative"/);
  assert.match(html, /A negative gradient falls from left to right\./);
  assert.match(html, /Choose one answer before checking\./);
});

test("reports unfinished content and widget companion requirements before publishing", () => {
  const lessonExport = createLessonHtmlExport(starterLessonDocument);
  assert.ok(lessonExport.warnings.some((warning) => warning.includes("media block")));
  assert.ok(lessonExport.warnings.some((warning) => warning.includes("Widget companion")));
  assert.match(lessonExport.html, /Image placeholder/);
  assert.match(lessonExport.html, /Video placeholder/);

  const unsupported = completeLesson();
  const text = unsupported.blocks.find((block) => block.kind === "text");
  assert.ok(text);
  text.interactions = [{ id: "open-link-test", trigger: "click", action: "open-link", label: "Open source", url: "https://example.com" }];
  assert.ok(createLessonHtmlExport(unsupported).warnings.some((warning) => warning.includes("not implemented")));
});

test("inlines uploaded image data and grants only the required CSP image source", () => {
  const document = completeLesson();
  const image = document.assets.find((asset) => asset.kind === "image");
  assert.ok(image);
  image.url = EMBEDDED_PNG;
  image.fileName = "gradient.png";
  document.heroCover = {
    url: EMBEDDED_PNG,
    focalPosition: "center",
    fileName: "cover.png",
  };

  const lessonExport = createLessonHtmlExport(document);
  assert.equal(lessonExport.warnings.some((warning) => /image|media block/i.test(warning)), false);
  assert.ok(lessonExport.html.includes(`src="${EMBEDDED_PNG}"`));
  assert.match(lessonExport.html, /img-src data:;/);
  assert.doesNotMatch(lessonExport.html, /img-src[^;]*\bnull\b/);
  assert.match(lessonExport.html, /media-src https:\/\/cdn\.example\.com/);

  const video = document.assets.find((asset) => asset.kind === "video");
  assert.ok(video);
  video.url = EMBEDDED_PNG;
  const unsafeVideo = createLessonHtmlExport(document);
  assert.doesNotMatch(unsafeVideo.html, /<video src="data:image/);
  assert.ok(unsafeVideo.warnings.some((warning) => warning.includes("media block")));
});
