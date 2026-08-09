import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  parseLessonDraft,
  parseLessonJson,
  serializeLessonDraft,
} from "../app/lesson-draft-storage";
import { validateLessonDraft } from "../app/lesson-draft-validation";
import { MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS } from "../app/image-source";
import {
  DEFAULT_LESSON_HERO_PRESENTATION,
  HERO_COVER_OVERLAYS,
  resolveLessonHeroPresentation,
  starterLessonDocument,
  validateLessonDocument,
  type LessonDocument,
  type LessonHeroPresentation,
} from "../app/lesson-document";
import { createLessonHtmlExport } from "../app/lesson-html-export";
import {
  countLessonEmbeddedImageSourceChars,
  lessonImageReplacementFitsBudget,
} from "../app/editor-workspace";
import { LessonCanvas, getContentPageForBlock } from "../app/lesson-editor-canvas";
import { LessonSectionPages } from "../app/lesson-section-pages";
import { removeOutcomeAndReindexLinks } from "../app/outcomes-section-settings-panel";
import { TitlePageInspector } from "../app/title-page-settings-panel";

type HeroCover = NonNullable<LessonDocument["heroCover"]>;
type HeroPresentation = LessonHeroPresentation;

const FOCAL_POSITIONS = [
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
const HERO_OVERLAYS = ["off", "soft", "balanced", "strong"] as const;
const SAFE_COVER_URL = "https://covers.example.com/mathematics/gradient-hero.jpg";
const EMBEDDED_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlS8AAAAASUVORK5CYII=";
const SAFE_HERO_COVER: HeroCover = {
  url: SAFE_COVER_URL,
  focalPosition: "bottom-right",
};
const LEGACY_STRONG_HERO_COVER: HeroCover = {
  ...SAFE_HERO_COVER,
  overlay: "strong",
};
const STRONG_HERO_PRESENTATION: HeroPresentation = {
  overlay: "strong",
  showPattern: true,
  showMotif: true,
};

function lessonWithHero(
  heroCover: HeroCover = SAFE_HERO_COVER,
  heroPresentation?: HeroPresentation,
): LessonDocument {
  const document = structuredClone(starterLessonDocument);
  document.heroCover = { ...heroCover };
  if (heroPresentation) document.heroPresentation = { ...heroPresentation };
  return document;
}

function expectInvalidHeroCover(heroCover: unknown, errorPath: string, label: string) {
  const candidate = structuredClone(starterLessonDocument) as unknown as Record<string, unknown>;
  candidate.heroCover = heroCover;
  const result = validateLessonDocument(candidate);
  assert.equal(result.ok, false, label);
  if (!result.ok) {
    assert.ok(
      result.errors.some((error) => error.includes(errorPath)),
      `${label}: expected an error for ${errorPath}, received ${result.errors.join(" | ")}`,
    );
  }
}

function expectInvalidHeroPresentation(
  heroPresentation: unknown,
  errorPath: string,
  label: string,
) {
  for (const [validationLabel, validate] of [
    ["publication", validateLessonDocument],
    ["draft", validateLessonDraft],
  ] as const) {
    const candidate = structuredClone(starterLessonDocument) as unknown as Record<string, unknown>;
    candidate.heroPresentation = heroPresentation;
    const result = validate(candidate);
    assert.equal(result.ok, false, `${label} (${validationLabel})`);
    if (!result.ok) {
      assert.ok(
        result.errors.some((error) => error.includes(errorPath)),
        `${label} (${validationLabel}): expected ${errorPath}, received ${result.errors.join(" | ")}`,
      );
    }
  }
}

function exportedHeroMarkup(html: string) {
  const start = html.indexOf('<header class="lesson-hero');
  const end = html.indexOf("</header>", start);
  assert.ok(start >= 0 && end > start, "expected an exported lesson hero");
  return html.slice(start, end + "</header>".length);
}

test("hero presentation constants and resolver preserve legacy precedence", () => {
  assert.deepEqual(HERO_COVER_OVERLAYS, HERO_OVERLAYS);
  assert.deepEqual(DEFAULT_LESSON_HERO_PRESENTATION, {
    overlay: "balanced",
    showPattern: true,
    showMotif: true,
  });
  assert.deepEqual(resolveLessonHeroPresentation(), DEFAULT_LESSON_HERO_PRESENTATION);
  assert.deepEqual(
    resolveLessonHeroPresentation(undefined, LEGACY_STRONG_HERO_COVER),
    { overlay: "strong", showPattern: true, showMotif: true },
  );
  assert.deepEqual(
    resolveLessonHeroPresentation(
      { overlay: "off", showPattern: false, showMotif: false },
      LEGACY_STRONG_HERO_COVER,
    ),
    { overlay: "off", showPattern: false, showMotif: false },
  );
});

test("publication and draft validation accept the complete hero presentation contract", () => {
  for (const focalPosition of FOCAL_POSITIONS) {
    const document = lessonWithHero({
      url: `${SAFE_COVER_URL}?position=${focalPosition}`,
      focalPosition,
    });
    assert.equal(validateLessonDocument(document).ok, true, focalPosition);
    assert.equal(validateLessonDraft(document).ok, true, `${focalPosition} draft`);
  }

  for (const overlay of HERO_OVERLAYS) {
    const canonical = lessonWithHero(SAFE_HERO_COVER, {
      overlay,
      showPattern: overlay !== "off",
      showMotif: overlay === "strong",
    });
    assert.equal(validateLessonDocument(canonical).ok, true, `${overlay} presentation`);
    assert.equal(validateLessonDraft(canonical).ok, true, `${overlay} presentation draft`);

    const legacy = lessonWithHero({ ...SAFE_HERO_COVER, overlay });
    assert.equal(validateLessonDocument(legacy).ok, true, `${overlay} legacy cover`);
    assert.equal(validateLessonDraft(legacy).ok, true, `${overlay} legacy cover draft`);
  }

  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, url: "http://covers.example.com/gradient.jpg" },
    "heroCover.url",
    "HTTP cover",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, url: "javascript:alert(1)" },
    "heroCover.url",
    "JavaScript cover",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, url: "https://author:secret@covers.example.com/gradient.jpg" },
    "heroCover.url",
    "credentialed cover",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, url: "not a URL" },
    "heroCover.url",
    "malformed cover URL",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, focalPosition: "near-right" },
    "heroCover.focalPosition",
    "unknown cover focal position",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, overlay: "opaque" },
    "heroCover.overlay",
    "unknown legacy cover overlay",
  );
  expectInvalidHeroCover(
    { url: SAFE_COVER_URL },
    "heroCover.focalPosition",
    "missing cover focal position",
  );

  expectInvalidHeroPresentation(
    { overlay: "opaque", showPattern: true, showMotif: true },
    "heroPresentation.overlay",
    "unknown presentation overlay",
  );
  expectInvalidHeroPresentation(
    { showPattern: true, showMotif: true },
    "heroPresentation.overlay",
    "missing presentation overlay",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showPattern: "yes", showMotif: true },
    "heroPresentation.showPattern",
    "non-boolean pattern setting",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showMotif: true },
    "heroPresentation.showPattern",
    "missing pattern setting",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showPattern: true, showMotif: null },
    "heroPresentation.showMotif",
    "non-boolean motif setting",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showPattern: true },
    "heroPresentation.showMotif",
    "missing motif setting",
  );

  assert.equal("heroCover" in starterLessonDocument, false);
  assert.equal("heroPresentation" in starterLessonDocument, false);

  const oldDocument = structuredClone(starterLessonDocument);
  delete oldDocument.heroCover;
  delete oldDocument.heroPresentation;
  assert.equal(validateLessonDocument(oldDocument).ok, true);
  assert.equal(validateLessonDraft(oldDocument).ok, true);

  const legacyDocument = lessonWithHero(LEGACY_STRONG_HERO_COVER);
  assert.equal("heroPresentation" in legacyDocument, false);
  assert.equal(validateLessonDocument(legacyDocument).ok, true);
  assert.equal(validateLessonDraft(legacyDocument).ok, true);
});

test("portable JSON and local recovery round-trip canonical and legacy hero settings", () => {
  const presentation: HeroPresentation = {
    overlay: "off",
    showPattern: false,
    showMotif: true,
  };
  const document = lessonWithHero(SAFE_HERO_COVER, presentation);
  const portable = parseLessonJson(JSON.stringify(document));
  assert.equal(portable.ok, true);
  if (portable.ok) {
    assert.deepEqual(portable.document.heroCover, SAFE_HERO_COVER);
    assert.deepEqual(portable.document.heroPresentation, presentation);
  }

  const savedAt = "2026-07-30T02:00:00.000Z";
  const recovered = parseLessonDraft(serializeLessonDraft(document, savedAt));
  assert.equal(recovered.ok, true);
  if (recovered.ok) {
    assert.deepEqual(recovered.document.heroCover, SAFE_HERO_COVER);
    assert.deepEqual(recovered.document.heroPresentation, presentation);
    assert.equal(recovered.savedAt, savedAt);
  }

  const legacyDocument = lessonWithHero(LEGACY_STRONG_HERO_COVER);
  const legacyRecovered = parseLessonDraft(serializeLessonDraft(legacyDocument, savedAt));
  assert.equal(legacyRecovered.ok, true);
  if (legacyRecovered.ok) {
    assert.deepEqual(legacyRecovered.document.heroCover, LEGACY_STRONG_HERO_COVER);
    assert.equal("heroPresentation" in legacyRecovered.document, false);
  }

  const oldDocument = structuredClone(starterLessonDocument);
  delete oldDocument.heroCover;
  delete oldDocument.heroPresentation;
  const oldRecovered = parseLessonDraft(serializeLessonDraft(oldDocument, savedAt));
  assert.equal(oldRecovered.ok, true);
  if (oldRecovered.ok) {
    assert.equal("heroCover" in oldRecovered.document, false);
    assert.equal("heroPresentation" in oldRecovered.document, false);
  }
});

test("lesson section pages render safe cover layers from canonical presentation", () => {
  const safeHtml = renderToStaticMarkup(
    <LessonSectionPages
      title={starterLessonDocument.title}
      brief={starterLessonDocument.brief}
      heroCover={SAFE_HERO_COVER}
      heroPresentation={STRONG_HERO_PRESENTATION}
    />,
  );
  const coverElement = safeHtml.match(/<img[^>]*lesson-hero-cover[^>]*>/)?.[0];
  assert.ok(coverElement, "expected a dedicated hero cover image");
  assert.match(coverElement, new RegExp(`src="${SAFE_COVER_URL}"`));
  assert.match(coverElement, /alt=""/);
  assert.match(coverElement, /aria-hidden="true"/);
  assert.match(coverElement, /cover-position-bottom-right/);
  assert.doesNotMatch(coverElement, /background-image:|style=/);
  assert.match(safeHtml, /lesson-hero-cover-scrim[^>]*cover-overlay-strong/);
  assert.match(safeHtml, /lesson-hero-pattern/);
  assert.match(safeHtml, /lesson-hero-mark/);

  const offHtml = renderToStaticMarkup(
    <LessonSectionPages
      title={starterLessonDocument.title}
      brief={starterLessonDocument.brief}
      heroCover={SAFE_HERO_COVER}
      heroPresentation={{ overlay: "off", showPattern: true, showMotif: true }}
    />,
  );
  assert.match(offHtml, /<img[^>]*lesson-hero-cover/);
  assert.doesNotMatch(offHtml, /lesson-hero-cover-scrim/);
  assert.match(offHtml, /lesson-hero-pattern/);
  assert.match(offHtml, /lesson-hero-mark/);

  const undecoratedHtml = renderToStaticMarkup(
    <LessonSectionPages
      title={starterLessonDocument.title}
      brief={starterLessonDocument.brief}
      heroCover={SAFE_HERO_COVER}
      heroPresentation={{ overlay: "balanced", showPattern: false, showMotif: false }}
    />,
  );
  assert.doesNotMatch(undecoratedHtml, /lesson-hero-pattern/);
  assert.doesNotMatch(undecoratedHtml, /lesson-hero-mark/);

  const legacyHtml = renderToStaticMarkup(
    <LessonSectionPages
      title={starterLessonDocument.title}
      brief={starterLessonDocument.brief}
      heroCover={LEGACY_STRONG_HERO_COVER}
    />,
  );
  assert.match(legacyHtml, /lesson-hero-cover-scrim[^>]*cover-overlay-strong/);
  assert.match(legacyHtml, /lesson-hero-pattern/);
  assert.match(legacyHtml, /lesson-hero-mark/);

  const unsafeHtml = renderToStaticMarkup(
    <LessonSectionPages
      title={starterLessonDocument.title}
      brief={starterLessonDocument.brief}
      heroCover={{ ...SAFE_HERO_COVER, url: "javascript:alert(1)" }}
      heroPresentation={STRONG_HERO_PRESENTATION}
    />,
  );
  assert.doesNotMatch(unsafeHtml, /<img[^>]*lesson-hero-cover|background-image:|javascript:/);
});

test("lesson title selection affordance exists only in Build mode", () => {
  const buildHtml = renderToStaticMarkup(
    <LessonSectionPages
      title={starterLessonDocument.title}
      brief={starterLessonDocument.brief}
      mode="build"
      heroSelected
      onSelectHero={() => undefined}
      heroPresentation={DEFAULT_LESSON_HERO_PRESENTATION}
    />,
  );
  assert.match(buildHtml, /data-section-select="hero"/);
  assert.match(buildHtml, /aria-pressed="true"/);
  assert.match(buildHtml, /data-section-selected="true"/);

  const previewHtml = renderToStaticMarkup(
    <LessonSectionPages
      title={starterLessonDocument.title}
      brief={starterLessonDocument.brief}
      mode="preview"
      heroSelected
      onSelectHero={() => undefined}
      heroPresentation={DEFAULT_LESSON_HERO_PRESENTATION}
    />,
  );
  assert.doesNotMatch(previewHtml, /data-section-select="hero"/);
  assert.doesNotMatch(previewHtml, /data-section-selected=/);
  assert.doesNotMatch(previewHtml, /aria-pressed=/);
});

test("the title-page inspector exposes exact image and presentation controls", () => {
  const html = renderToStaticMarkup(
    <TitlePageInspector
      title={starterLessonDocument.title}
      heroCover={SAFE_HERO_COVER}
      heroPresentation={{ overlay: "off", showPattern: false, showMotif: true }}
      onTitleChange={() => undefined}
      onHeroCoverChange={() => undefined}
      onHeroPresentationChange={() => undefined}
      onClose={() => undefined}
    />,
  );

  for (const label of [
    "Image URL",
    "Focal position",
    "Gradient",
    "Show theme pattern",
    "Show decorative motif",
  ]) {
    assert.match(html, new RegExp(label, "i"));
  }

  const urlInput = html.match(/<input[^>]*type="url"[^>]*>/)?.[0];
  assert.ok(urlInput, "expected a URL input for the lesson cover");
  assert.ok(urlInput.includes(SAFE_COVER_URL));

  for (const focalPosition of FOCAL_POSITIONS) {
    assert.match(html, new RegExp(`<option value="${focalPosition}"`));
  }
  assert.match(html, /<option value="bottom-right" selected=""/);

  for (const overlay of HERO_OVERLAYS) {
    assert.match(html, new RegExp(`<option value="${overlay}"`));
  }
  assert.match(html, /<option value="off" selected=""/);
  assert.match(html, /<button[^>]*>Apply image<\/button>/);
  assert.match(html, /<button[^>]*>Remove image<\/button>/);
});

test("standalone export resolves off, decoration toggles, legacy overlays, and CSP", () => {
  const visible = createLessonHtmlExport(
    lessonWithHero(SAFE_HERO_COVER, STRONG_HERO_PRESENTATION),
  );
  const visibleHero = exportedHeroMarkup(visible.html);
  assert.match(visibleHero, new RegExp(SAFE_COVER_URL));
  assert.match(visibleHero, /lesson-hero-cover-scrim[^>]*cover-overlay-strong/);
  assert.match(visibleHero, /lesson-hero-pattern/);
  assert.match(visibleHero, /lesson-hero-mark/);
  assert.match(visible.html, /img-src https:\/\/covers\.example\.com(?: |;)/);
  assert.equal(visible.warnings.some((warning) => /cover/i.test(warning)), false);

  const off = createLessonHtmlExport(
    lessonWithHero(SAFE_HERO_COVER, {
      overlay: "off",
      showPattern: false,
      showMotif: false,
    }),
  );
  const offHero = exportedHeroMarkup(off.html);
  assert.match(offHero, new RegExp(SAFE_COVER_URL));
  assert.doesNotMatch(offHero, /lesson-hero-cover-scrim/);
  assert.doesNotMatch(offHero, /lesson-hero-pattern/);
  assert.doesNotMatch(offHero, /lesson-hero-mark/);
  assert.match(off.html, /img-src https:\/\/covers\.example\.com(?: |;)/);

  const legacy = createLessonHtmlExport(lessonWithHero(LEGACY_STRONG_HERO_COVER));
  const legacyHero = exportedHeroMarkup(legacy.html);
  assert.match(legacyHero, /lesson-hero-cover-scrim[^>]*cover-overlay-strong/);
  assert.match(legacyHero, /lesson-hero-pattern/);
  assert.match(legacyHero, /lesson-hero-mark/);

  const unsafeDocument = lessonWithHero(
    { ...SAFE_HERO_COVER, url: "javascript:alert(1)" },
    STRONG_HERO_PRESENTATION,
  );
  const unsafe = createLessonHtmlExport(unsafeDocument);
  assert.doesNotMatch(unsafe.html, /javascript:alert/);
  assert.ok(unsafe.warnings.some((warning) => /cover/i.test(warning)));

  const oldDocument = structuredClone(starterLessonDocument);
  delete oldDocument.heroCover;
  delete oldDocument.heroPresentation;
  const withoutCover = createLessonHtmlExport(oldDocument);
  assert.equal(withoutCover.warnings.some((warning) => /cover/i.test(warning)), false);
});

test("uploaded covers validate, retain file metadata, and obey the lesson recovery budget", () => {
  const uploaded = lessonWithHero({
    url: EMBEDDED_PNG,
    focalPosition: "center",
    fileName: "gradient-cover.png",
  });
  assert.equal(validateLessonDocument(uploaded).ok, true);
  assert.equal(validateLessonDraft(uploaded).ok, true);

  const portable = parseLessonJson(JSON.stringify(uploaded));
  assert.equal(portable.ok, true);
  if (portable.ok) assert.equal(portable.document.heroCover?.fileName, "gradient-cover.png");

  expectInvalidHeroCover(
    { url: EMBEDDED_PNG, focalPosition: "center", fileName: 42 },
    "heroCover.fileName",
    "non-string upload file name",
  );
  expectInvalidHeroCover(
    { url: "data:image/svg+xml;base64,PHN2Zz4=", focalPosition: "center" },
    "heroCover.url",
    "SVG upload",
  );

  const padded = Buffer.alloc(1_450_000);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(padded);
  const largeSource = `data:image/png;base64,${padded.toString("base64")}`;
  assert.ok(largeSource.length * 2 > MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS);
  const overBudget = lessonWithHero({ url: largeSource, focalPosition: "center", fileName: "cover.png" });
  const imageAsset = overBudget.assets.find((asset) => asset.kind === "image");
  assert.ok(imageAsset);
  imageAsset.status = "ready";
  imageAsset.url = largeSource;
  imageAsset.fileName = "graph.png";
  const publication = validateLessonDocument(overBudget);
  assert.equal(publication.ok, false);
  if (!publication.ok) assert.ok(publication.errors.some((error) => error.includes("portable JSON budget")));
  const draft = validateLessonDraft(overBudget);
  assert.equal(draft.ok, false);
  if (!draft.ok) assert.ok(draft.errors.some((error) => error.includes("portable JSON budget")));
});

test("outcomes render every authored chunk in Build and one learner page in Preview", () => {
  const brief = {
    ...starterLessonDocument.brief,
    outcomes: ["Outcome Alpha", "Outcome Beta", "Outcome Gamma", "Outcome Delta", "Outcome Epsilon"],
  };
  const presentation = {
    mode: "chunked" as const,
    itemsPerPage: 2,
    image: {
      url: "https://images.example.com/outcomes.jpg",
      altText: "A coordinate grid prepared for the lesson",
      placement: "left" as const,
    },
    syllabusLinks: [
      { outcomeIndex: 0, label: "View MA4 syllabus outcome", url: "https://curriculum.example.com/ma4" },
      { outcomeIndex: 1, label: "Unsafe destination", url: "javascript:alert(1)" },
    ],
  };

  const buildHtml = renderToStaticMarkup(<LessonSectionPages
    title="Chunked outcomes"
    brief={brief}
    outcomesPresentation={presentation}
    mode="build"
    selectedSection="outcomes"
    onSelectSection={() => undefined}
  />);
  assert.equal((buildHtml.match(/class="section-chunk-boundary"/g) ?? []).length, 3);
  for (const outcome of brief.outcomes) assert.match(buildHtml, new RegExp(outcome));
  assert.match(buildHtml, /outcomes-image-left/);
  assert.match(buildHtml, /src="https:\/\/images\.example\.com\/outcomes\.jpg"/);
  assert.match(buildHtml, /alt="A coordinate grid prepared for the lesson"/);
  assert.match(buildHtml, /href="https:\/\/curriculum\.example\.com\/ma4"/);
  assert.doesNotMatch(buildHtml, /javascript:|Unsafe destination/);
  const outcomesOpeningTag = buildHtml.match(/<section class="lesson-section-page lesson-outcomes-page[^>]*>/)?.[0];
  assert.ok(outcomesOpeningTag);
  assert.doesNotMatch(outcomesOpeningTag, /role="button"|tabindex=/i);
  assert.match(buildHtml, />Outcome settings<\/button>/);

  const previewHtml = renderToStaticMarkup(<LessonSectionPages
    title="Chunked outcomes"
    brief={brief}
    outcomesPresentation={presentation}
    mode="preview"
  />);
  assert.match(previewHtml, /Outcome Alpha/);
  assert.match(previewHtml, /Outcome Beta/);
  assert.doesNotMatch(previewHtml, /Outcome Gamma|Outcome Delta|Outcome Epsilon/);
  assert.match(previewHtml, /Page 1 of 3/);
  assert.doesNotMatch(previewHtml, /Outcome settings|data-section-select="outcomes"/);
});

test("content pacing keeps every block editable in Build and limits Preview to the active page", () => {
  const template = starterLessonDocument.blocks.find((block) => block.kind === "text");
  assert.ok(template?.kind === "text");
  const blocks = Array.from({ length: 5 }, (_, index) => ({
    ...template,
    id: `runtime-block-${index + 1}`,
    title: `Runtime block ${index + 1}`,
    body: `Runtime body ${index + 1}`,
  }));
  const commonProps = {
    title: "Runtime lesson",
    blocks,
    assets: starterLessonDocument.assets,
    brief: starterLessonDocument.brief,
    theme: starterLessonDocument.theme,
    contentPresentation: { mode: "chunked" as const, itemsPerPage: 2, layout: "cards" as const },
    currentLesson: 3,
    settingsOpen: true,
    onSelectSection: () => undefined,
    onSelectBlock: () => undefined,
    onSetBlocks: () => undefined,
    onSelectLesson: () => undefined,
    onOpenOutline: () => undefined,
    onOpenSettings: () => undefined,
    onOpenBlockLibrary: () => undefined,
  };

  const buildHtml = renderToStaticMarkup(<LessonCanvas {...commonProps} mode="build" selectedSection="content" />);
  assert.equal((buildHtml.match(/class="section-chunk-boundary"/g) ?? []).length, 3);
  for (const block of blocks) assert.match(buildHtml, new RegExp(block.title));
  assert.match(buildHtml, /content-layout-cards/);
  assert.match(buildHtml, />Section settings<\/button>/);
  const contentOpeningTag = buildHtml.match(/<section class="lesson-teaching-section[^>]*>/)?.[0];
  assert.ok(contentOpeningTag);
  assert.doesNotMatch(contentOpeningTag, /role="button"|tabindex=/i);

  const previewHtml = renderToStaticMarkup(<LessonCanvas {...commonProps} mode="preview" />);
  assert.match(previewHtml, /Runtime block 1/);
  assert.match(previewHtml, /Runtime block 2/);
  assert.doesNotMatch(previewHtml, /Runtime block 3|Runtime block 4|Runtime block 5/);
  assert.match(previewHtml, /Page 1 of 3/);
  assert.doesNotMatch(previewHtml, />Section settings<\/button>|data-section-select="content"/);

  assert.equal(getContentPageForBlock(blocks, "runtime-block-5", commonProps.contentPresentation), 2);
  assert.equal(getContentPageForBlock(blocks, "missing", commonProps.contentPresentation), null);
});

test("removing an outcome reindexes its syllabus links in the same structure update", () => {
  const outcomes = ["First", "Second", "Third"];
  const presentation = {
    mode: "scroll" as const,
    itemsPerPage: 3,
    syllabusLinks: [
      { outcomeIndex: 0, label: "First syllabus", url: "https://example.com/first" },
      { outcomeIndex: 1, label: "Second syllabus", url: "https://example.com/second" },
      { outcomeIndex: 2, label: "Third syllabus", url: "https://example.com/third" },
    ],
  };
  const next = removeOutcomeAndReindexLinks(outcomes, presentation, 1);
  assert.deepEqual(next.outcomes, ["First", "Third"]);
  assert.deepEqual(next.presentation.syllabusLinks, [
    { outcomeIndex: 0, label: "First syllabus", url: "https://example.com/first" },
    { outcomeIndex: 1, label: "Third syllabus", url: "https://example.com/third" },
  ]);
  assert.equal(presentation.syllabusLinks[2].outcomeIndex, 2, "the original authoring state remains untouched");
});

test("authoring image replacement budget counts hero, outcomes, and image blocks", () => {
  const document = structuredClone(starterLessonDocument);
  document.heroCover = { url: EMBEDDED_PNG, focalPosition: "center" };
  document.outcomesPresentation = {
    mode: "scroll",
    itemsPerPage: 3,
    image: { url: EMBEDDED_PNG, altText: "Grid", placement: "right" },
  };
  const imageAsset = document.assets.find((asset) => asset.kind === "image");
  assert.ok(imageAsset);
  imageAsset.status = "ready";
  imageAsset.url = EMBEDDED_PNG;
  assert.equal(countLessonEmbeddedImageSourceChars(document), EMBEDDED_PNG.length * 3);

  const padded = Buffer.alloc(1_450_000);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(padded);
  const largeSource = `data:image/png;base64,${padded.toString("base64")}`;
  const largeDocument = structuredClone(starterLessonDocument);
  largeDocument.heroCover = { url: largeSource, focalPosition: "center" };
  assert.equal(lessonImageReplacementFitsBudget(largeDocument, largeSource, largeSource), true);
  assert.equal(lessonImageReplacementFitsBudget(largeDocument, undefined, largeSource), false);
});
