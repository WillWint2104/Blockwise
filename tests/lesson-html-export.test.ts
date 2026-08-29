import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  createLessonHtmlExport,
  lessonHtmlDownloadName,
} from "../app/lesson-html-export";
import {
  BLOCK_SCHEMA_VERSION,
  createDefaultLessonSection,
  starterLessonDocument,
  type AlgebraicExpressionQuestionBlock,
  type ButtonBlock,
  type IframeBlock,
  type LessonDocument,
  type MultipleSelectQuestionBlock,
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
  const contentSection = document.sections.find((section) => section.type === "content");
  assert.ok(contentSection?.type === "content");
  contentSection.blockIds.splice(4, 0, embed.id);
  return document;
}

function outcomesSection(document: LessonDocument) {
  const section = document.sections.find((candidate) => candidate.type === "outcomes");
  assert.ok(section?.type === "outcomes");
  return section;
}

function contentSection(document: LessonDocument) {
  const section = document.sections.find((candidate) => candidate.type === "content");
  assert.ok(section?.type === "content");
  return section;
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
  assert.match(first.html, /data-block-kind="callout" data-block-variant="key-idea" data-block-tone="idea" role="note" aria-label="Idea: Key idea"/);
  assert.match(first.html, /data-block-kind="code" data-block-variant="formula"/);
  assert.match(first.html, /class="block-context-label" aria-hidden="true">Equation<\/span>/);
  assert.match(first.html, /class="formula-display"><figcaption aria-hidden="true">Formula<\/figcaption><div tabindex="0" aria-labelledby="bw-block-\d+-heading">/);
  assert.match(first.html, /class="section-deck-page lesson-content-page lesson-learner-page"[^>]*data-page-index="0"[^>]*data-page-count="\d+"[^>]*role="group"/);
  assert.match(first.html, /src="https:\/\/cdn\.example\.com\/gradient\.png"/);
  assert.match(first.html, /class="media-stage" data-media-ratio="16-9"/);
  assert.match(first.html, /<video[^>]+controls[^>]+playsinline/);
  assert.match(first.html, /Read transcript/);
  assert.match(first.html, /data-question-type="numeric"/);
  assert.match(first.html, /class="block-interaction-row" role="group"/);
  assert.match(first.html, /body\.theme-business\{--accent:#00705F;[^}]*--surface:#FFFDF8;[^}]*--focus:#A5701B/);
  assert.match(first.html, /\.theme-business \.lesson-hero-pattern\{[^}]*mask-image:linear-gradient/);
  assert.match(first.html, /\.theme-business \.lesson-outcomes-section\{border-top:4px solid var\(--focus\);background:var\(--outcomes-bg\)\}/);
  assert.match(first.html, /\.theme-business \.lesson-content-flow \.block-heading\{font-weight:620\}/);
  assert.match(first.html, /\.theme-business \.lesson-learner-page\{border-top:3px solid var\(--accent\);border-radius:4px\}/);
  assert.match(first.html, /\.theme-business \.lesson-content-flow \.lesson-block\.question\{[^}]*box-shadow:inset 0 3px 0 var\(--focus\)\}/);
  assert.match(first.html, /\.theme-business \.lesson-content-flow \.lesson-block\.is-focused\{[^}]*border-color:var\(--focus\);background:var\(--surface\)/);
  assert.match(first.html, /\.theme-business \.content-intro\{background:#fff!important;color:#000\}/);
  assert.match(first.html, /data-lesson-action="focus"[^>]+data-action-target="bw-block-1"[^>]+aria-pressed="false"/);
  assert.match(first.html, /reading-progress-bar/);
  assert.ok(first.html.indexOf("See rise and run") < first.html.indexOf('src="https://cdn.example.com/gradient.png"'), "media copy precedes the visual stage");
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

test("exports every persisted section in stored order with deterministic learner navigation", () => {
  const document = completeLesson();
  const title = document.sections.find((section) => section.type === "title");
  const outcomes = outcomesSection(document);
  const content = contentSection(document);
  assert.ok(title?.type === "title");
  title.title = "A visible persisted title";
  content.title = "Explain the idea";
  content.body = "Read the model before moving into practice.";
  content.blockIds = ["block-gradient-video", "block-gradient-intro"];

  const transition = createDefaultLessonSection("transition", "section-transition");
  transition.title = "Now try it yourself";
  transition.body = "Use the next examples to apply the gradient rule.";
  const practice = createDefaultLessonSection("practice", "section-practice");
  practice.title = "Guided gradient practice";
  practice.body = "Use the graph and question together.";
  const crossSectionButton: ButtonBlock = {
    id: "button-cross-section-note",
    kind: "button",
    version: BLOCK_SCHEMA_VERSION,
    variant: "action",
    title: "Reveal the recap note",
    body: "Highlight the key idea in the recap section.",
    label: "Reveal recap note",
    style: "secondary",
    alignment: "left",
    interactions: [{
      id: "interaction-cross-section-note",
      trigger: "click",
      action: "toggle-note",
      label: "Reveal recap note",
      targetId: "block-key-idea",
    }],
  };
  document.blocks.push(crossSectionButton);
  practice.blockIds = [crossSectionButton.id, "block-gradient-embed", "block-gradient-rule", "block-gradient-check"];
  const recap = createDefaultLessonSection("recap", "section-recap");
  recap.title = "Gradient recap";
  recap.body = "Keep the sign and subtraction order in mind.";
  recap.blockIds = ["block-key-idea", "block-gradient-image"];
  const completion = createDefaultLessonSection("completion", "section-completion");
  completion.title = "Lesson complete";
  completion.body = "You can now calculate and explain a gradient.";
  document.sections = [title, outcomes, transition, practice, content, recap, completion];

  const lessonExport = createLessonHtmlExport(document);
  assert.deepEqual(lessonExport.warnings, []);
  const expected = ["title", "outcomes", "transition", "practice", "content", "recap", "completion"];
  let previousIndex = -1;
  expected.forEach((type, index) => {
    const sectionIndex = lessonExport.html.indexOf(`id="bw-section-${index + 1}"`);
    assert.ok(sectionIndex > previousIndex, `${type} follows stored section order`);
    const sectionTag = lessonExport.html.slice(sectionIndex, lessonExport.html.indexOf(">", sectionIndex) + 1);
    assert.match(sectionTag, new RegExp(`data-section-type="${type}"`));
    previousIndex = sectionIndex;
  });
  assert.match(lessonExport.html, /<h1 id="bw-section-1-title">A visible persisted title<\/h1>/);
  assert.match(lessonExport.html, /href="#bw-section-2">Start lesson/);
  assert.match(lessonExport.html, /class="lesson-transition-section"/);
  assert.match(lessonExport.html, /class="lesson-content-section lesson-practice-section"/);
  assert.match(lessonExport.html, /class="lesson-content-section lesson-recap-section"/);
  assert.match(lessonExport.html, /class="lesson-completion-section"/);
  assert.equal((lessonExport.html.match(/<a [^>]*data-section-nav-link/g) ?? []).length, 7);
  assert.match(lessonExport.html, /data-section-progress max="7" value="1"/);
  assert.match(lessonExport.html, /data-section-nav-toggle aria-expanded="true"/);
  assert.match(lessonExport.html, /data-lesson-action="toggle-note" data-action-target="bw-block-2"/);
  assert.ok(lessonExport.html.indexOf('id="bw-block-4"') < lessonExport.html.indexOf('id="bw-block-1"'), "blockIds control render order");
  assert.doesNotMatch(lessonExport.html, /data-deck-page[^>]* hidden/);
});

test("omits invalid section membership safely and grants CSP sources only to rendered blocks", () => {
  const document = completeLesson();
  const content = contentSection(document);
  const image = document.assets.find((asset) => asset.kind === "image");
  assert.ok(image);
  image.url = "https://unused.example.com/orphan.png";
  image.status = "ready";
  content.blockIds = content.blockIds.filter((blockId) => blockId !== "block-gradient-image" && blockId !== "block-gradient-video");
  content.blockIds.push("block-gradient-intro", "missing-block");
  const recap = createDefaultLessonSection("recap", "section-invalid-recap");
  recap.title = "Invalid draft recap";
  recap.body = "This draft is intentionally malformed.";
  recap.blockIds = ["block-gradient-video"];
  document.sections.push(recap);

  const lessonExport = createLessonHtmlExport(document);
  assert.ok(lessonExport.warnings.some((warning) => warning.includes("duplicate section block reference")));
  assert.ok(lessonExport.warnings.some((warning) => warning.includes("missing or invalid")));
  assert.ok(lessonExport.warnings.some((warning) => warning.includes("not allowed by its section")));
  assert.ok(lessonExport.warnings.some((warning) => warning.includes("not assigned to a learner section")));
  assert.equal((lessonExport.html.match(/id="bw-block-1"/g) ?? []).length, 1);
  assert.doesNotMatch(lessonExport.html, /unused\.example\.com/);
});

test("exports outcomes imagery, syllabus references, and authored pacing", () => {
  const document = completeLesson();
  document.brief.outcomes.push("Connect gradient to a syllabus outcome.");
  outcomesSection(document).presentation = {
    variant: "outcome-overview",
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
  contentSection(document).presentation = { variant: "editorial-flow", mode: "chunked", itemsPerPage: 2, layout: "cards" };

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
  assert.match(lessonExport.html, /Teaching content page 4 of 4/);
  assert.match(lessonExport.html, /aria-label="Learning outcomes pages" hidden/);
  assert.match(lessonExport.html, /img-src https:\/\/cdn\.example\.com https:\/\/images\.example\.com/);
});

test("ignores legacy top-level presentation fields after section migration", () => {
  const document = completeLesson();
  const legacyFields = document as unknown as Record<string, unknown>;
  outcomesSection(document).presentation = {
    variant: "outcome-overview",
    mode: "scroll",
    itemsPerPage: 3,
  };
  contentSection(document).presentation = {
    variant: "editorial-flow",
    mode: "scroll",
    itemsPerPage: 3,
    layout: "flow",
  };
  legacyFields.heroCover = {
    url: "https://legacy.example.com/cover.jpg",
    focalPosition: "center",
  };
  legacyFields.heroPresentation = {
    overlay: "strong",
    showPattern: false,
    showMotif: false,
  };
  legacyFields.outcomesPresentation = {
    mode: "single",
    itemsPerPage: 1,
    image: {
      url: "https://legacy.example.com/outcomes.jpg",
      altText: "Legacy outcomes art",
      placement: "right",
    },
  };
  legacyFields.contentPresentation = {
    mode: "single",
    itemsPerPage: 1,
    layout: "cards",
  };

  const lessonExport = createLessonHtmlExport(document);
  assert.doesNotMatch(lessonExport.html, /legacy\.example\.com/);
  assert.match(lessonExport.html, /data-section-type="outcomes" data-paging-mode="scroll"/);
  assert.match(lessonExport.html, /data-section-type="content" data-paging-mode="scroll" data-content-layout="flow"/);
  assert.doesNotMatch(lessonExport.html, /class="lesson-hero[^\"]* has-cover/);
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
    outcomesSection(document).presentation = { variant: "outcome-overview", mode, itemsPerPage: 2 };
    contentSection(document).presentation = { variant: "editorial-flow", mode, itemsPerPage: 2, layout: "flow" };
    const html = createLessonHtmlExport(document).html;
    const outcomePages = [...html.matchAll(/aria-label="Learning outcomes page \d+ of \d+"/g)].length;
    const contentPages = [...html.matchAll(/aria-label="Teaching content page \d+ of \d+"/g)].length;
    const learnerPageShells = [...html.matchAll(/class="section-deck-page lesson-content-page lesson-learner-page"/g)].length;
    assert.equal(outcomePages, expectedPages[mode].outcomes);
    assert.equal(contentPages, expectedPages[mode].content);
    assert.equal(learnerPageShells, expectedPages[mode].content);
    assert.match(html, new RegExp(`data-section-type="outcomes" data-paging-mode="${mode}"`));
    assert.match(html, new RegExp(`data-section-type="content" data-paging-mode="${mode}"`));
    assert.match(html, new RegExp(`data-section-type="content"[^>]*data-page-count="${expectedPages[mode].content}"`));
    assert.equal([...html.matchAll(new RegExp(`class="section-deck-page lesson-content-page lesson-learner-page"[^>]*data-page-count="${expectedPages[mode].content}"`, "g"))].length, expectedPages[mode].content);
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
  contentSection(document).blockIds.push("button-link", "button-focus", "button-note", "button-modal");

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

test("exports every authored non-button interaction in order with secure accessible controls", () => {
  const document = completeLesson();
  const text = document.blocks.find((block) => block.id === "block-gradient-intro");
  assert.ok(text?.kind === "text");
  text.interactions = [
    { id: "generic-focus", trigger: "click", action: "focus", label: "Focus this explanation" },
    { id: "generic-link", trigger: "click", action: "open-link", label: "Open syllabus", url: "https://curriculum.example.com/gradient" },
    { id: "generic-note", trigger: "click", action: "toggle-note", label: "Highlight recap", targetId: "block-key-idea" },
    { id: "generic-modal", trigger: "click", action: "open-modal", label: "Open recap detail", targetId: "block-key-idea" },
  ];

  const content = contentSection(document);
  content.blockIds = content.blockIds.filter((blockId) => blockId !== "block-key-idea");
  const recap = createDefaultLessonSection("recap", "section-interaction-recap");
  recap.title = "Interaction recap";
  recap.body = "A target on another lesson page.";
  recap.blockIds = ["block-key-idea"];
  document.sections.push(recap);

  const lessonExport = createLessonHtmlExport(document);
  assert.deepEqual(lessonExport.warnings, []);
  assert.match(lessonExport.html, /role="group" aria-label="Actions for Understanding linear relationships"/);
  assert.match(lessonExport.html, /data-lesson-action="focus"[^>]+data-interaction-id="generic-focus"[^>]+data-action-target="bw-block-1"[^>]+aria-pressed="false"/);
  assert.match(lessonExport.html, /data-lesson-action="open-link"[^>]+data-interaction-id="generic-link"[^>]+href="https:\/\/curriculum\.example\.com\/gradient"[^>]+rel="noopener noreferrer" referrerpolicy="no-referrer"/);
  assert.match(lessonExport.html, /data-lesson-action="toggle-note"[^>]+data-interaction-id="generic-note"[^>]+data-action-target="bw-block-2"[^>]+aria-controls="bw-block-2"[^>]+aria-pressed="false"/);
  assert.match(lessonExport.html, /data-lesson-action="open-modal"[^>]+data-interaction-id="generic-modal"[^>]+data-action-target="bw-block-2"[^>]+aria-controls="lesson-modal"[^>]+aria-haspopup="dialog"/);
  const authoredOrder = ["generic-focus", "generic-link", "generic-note", "generic-modal"]
    .map((interactionId) => lessonExport.html.indexOf(`data-interaction-id="${interactionId}"`));
  assert.ok(authoredOrder.every((index) => index > -1));
  assert.deepEqual([...authoredOrder].sort((left, right) => left - right), authoredOrder);
  assert.match(lessonExport.html, /showContainingDeckPage\(target\)/);
  assert.match(lessonExport.html, /target\.scrollIntoView\(\{behavior:"smooth",block:"nearest"\}\)/);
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
  const displayCode = {
    ...code,
    id: "block-safe-display-code",
    variant: "display",
    title: "Display sample",
    source: "const gradient = rise / run;",
  };
  document.blocks.push(displayCode);
  contentSection(document).blockIds.push(displayCode.id);

  const html = createLessonHtmlExport(document).html;
  assert.doesNotMatch(html, /id="lesson-attack"/);
  assert.doesNotMatch(html, /id=theme-attack/);
  assert.doesNotMatch(html, /id="code-attack"/);
  assert.match(html, /&lt;\/title&gt;&lt;script id=&quot;lesson-attack&quot;&gt;/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /&lt;\/code&gt;&lt;script id=&quot;code-attack&quot;&gt;/);
  assert.match(html, /data-block-variant="display"[^>]*>[\s\S]*?class="code-example"[\s\S]*?<pre tabindex="0"><code>const gradient = rise \/ run;<\/code><\/pre>/);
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
  contentSection(document).blockIds.push(choice.id);

  const html = createLessonHtmlExport(document).html;
  assert.match(html, /data-question-type="single-choice"/);
  assert.match(html, /data-correct-option="positive"/);
  assert.match(html, /data-option-feedback="negative"/);
  assert.match(html, /A negative gradient falls from left to right\./);
  assert.match(html, /Choose one answer before checking\./);
});

test("serializes reviewed multiple-select and exact algebraic grading without eval", () => {
  const document = completeLesson();
  const multiple: MultipleSelectQuestionBlock = {
    id: "block-multiple-select-test",
    kind: "question",
    version: BLOCK_SCHEMA_VERSION,
    variant: "multiple-select",
    title: "Select equivalent gradients",
    body: "Which expressions have the same value as six divided by three?",
    questionType: "multiple-select",
    options: [
      { id: "two", label: "2" },
      { id: "four-halves", label: "4/2" },
      { id: "negative-two", label: "-2", feedback: "Check the sign of the quotient." },
    ],
    correctOptionIds: ["two", "four-halves"],
    reviewStatus: "reviewed",
    correctFeedback: "Correct — both expressions equal 2.",
    incorrectFeedback: "Select every expression equal to 2.",
  };
  const algebraic: AlgebraicExpressionQuestionBlock = {
    id: "block-algebraic-test",
    kind: "question",
    version: BLOCK_SCHEMA_VERSION,
    variant: "algebraic-expression",
    title: "Write an equivalent expression",
    body: "Expand 2(x + 3).",
    questionType: "algebraic-expression",
    answer: "2x + 6",
    reviewStatus: "reviewed",
    correctFeedback: "Correct — the factor multiplies both terms.",
    incorrectFeedback: "Distribute 2 across both terms.",
  };
  document.blocks.push(multiple, algebraic);
  contentSection(document).blockIds.push(multiple.id, algebraic.id);

  const html = createLessonHtmlExport(document).html;
  assert.match(html, /data-question-type="multiple-select"/);
  assert.match(html, /type="checkbox" name="response"/);
  assert.match(html, /data-correct-options="\[&quot;two&quot;,&quot;four-halves&quot;\]"/);
  assert.match(html, /Choose at least one answer before checking\./);
  assert.match(html, /data-option-feedback="negative-two"/);
  assert.match(html, /data-question-type="algebraic-expression"/);
  assert.match(html, /data-answer-expression="2x \+ 6"/);
  assert.match(html, /data-answer-canonical="2\*x\+6"/);
  assert.match(html, /Equivalent expressions are accepted/);
  assert.match(html, /parseAlgebraicExpression/);
  assert.doesNotMatch(html, /\beval\s*\(|new Function\s*\(/);
});

test("the embedded algebra parser matches Preview canonicalization and rejects code", () => {
  const html = createLessonHtmlExport(completeLesson()).html;
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
  const start = script.indexOf("var algebraLimits=");
  const end = script.indexOf("function feedback", start);
  assert.ok(start >= 0 && end > start);
  const sandbox: Record<string, unknown> = {};
  runInNewContext(`${script.slice(start, end)}
    result = [
      parseAlgebraicExpression("(x + 1)(x - 1)"),
      parseAlgebraicExpression("x^2 - 1"),
      parseAlgebraicExpression("x;globalThis.compromised=true")
    ];`, sandbox, { timeout: 1_000 });

  assert.equal(JSON.stringify(sandbox.result), JSON.stringify(["x^2-1", "x^2-1", null]));
  assert.equal(sandbox.compromised, undefined);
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
  text.interactions = [{ id: "open-link-test", trigger: "click", action: "open-link", label: "Open source", url: "javascript:alert(1)" }];
  const unsafeInteraction = createLessonHtmlExport(unsupported);
  assert.ok(unsafeInteraction.warnings.some((warning) => warning.includes("block interaction") && warning.includes("incomplete or unsafe")));
  assert.doesNotMatch(unsafeInteraction.html, /href="javascript:/);
  assert.match(unsafeInteraction.html, /data-interaction-id="open-link-test" disabled>Open source<\/button>/);
});

test("inlines uploaded image data and grants only the required CSP image source", () => {
  const document = completeLesson();
  const image = document.assets.find((asset) => asset.kind === "image");
  assert.ok(image);
  image.url = EMBEDDED_PNG;
  image.fileName = "gradient.png";
  const title = document.sections.find((section) => section.type === "title");
  assert.ok(title?.type === "title");
  title.presentation.cover = {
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

test("exports custom media proportions through safe structural markup", () => {
  const document = completeLesson();
  const image = document.assets.find((asset) => asset.kind === "image");
  assert.ok(image);
  image.aspectRatio = "2:1";

  const html = createLessonHtmlExport(document).html;
  assert.match(html, /class="media-stage" data-media-ratio="custom"><svg class="media-ratio-spacer" viewBox="0 0 2 1" width="2" height="1" aria-hidden="true" focusable="false"><\/svg><img/);
  assert.doesNotMatch(html, /data-media-ratio="custom"[^>]*style=/);
  assert.match(html, /style-src-attr &#39;none&#39;/);
});
