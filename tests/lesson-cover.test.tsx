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
  createDefaultLessonSection,
  resolveLessonHeroPresentation,
  starterLessonDocument,
  validateLessonDocument,
  type LessonDocument,
  type LessonHeroPresentation,
  type LessonOutcomesSection,
  type LessonTitleSection,
} from "../app/lesson-document";
import { createLessonHtmlExport } from "../app/lesson-html-export";
import {
  countLessonEmbeddedImageSourceChars,
  lessonImageReplacementFitsBudget,
} from "../app/editor-workspace";
import { LessonCanvas, getContentPageForBlock, resolveSectionBlocks } from "../app/lesson-editor-canvas";
import { removeOutcomeAndReindexLinks } from "../app/outcomes-section-settings-panel";
import { TitlePageInspector } from "../app/title-page-settings-panel";

type HeroCover = NonNullable<LessonTitleSection["presentation"]["cover"]>;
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
  const titleSection = document.sections.find((section): section is LessonTitleSection => section.type === "title");
  assert.ok(titleSection, "starter lesson should contain a title section");
  const presentation = resolveLessonHeroPresentation(heroPresentation, heroCover);
  titleSection.presentation = {
    ...titleSection.presentation,
    ...presentation,
    cover: { ...heroCover },
  };
  return document;
}

function getTitleSection(document: LessonDocument): LessonTitleSection {
  const section = document.sections.find((candidate): candidate is LessonTitleSection => candidate.type === "title");
  assert.ok(section, "lesson should contain a title section");
  return section;
}

function getOutcomesSection(document: LessonDocument): LessonOutcomesSection {
  const section = document.sections.find((candidate): candidate is LessonOutcomesSection => candidate.type === "outcomes");
  assert.ok(section, "lesson should contain an outcomes section");
  return section;
}

function renderLessonCanvas(
  document: LessonDocument,
  mode: "build" | "preview",
  selectedSectionId?: string,
) {
  const removedInlineMediaProps = {
    onAttachHeroImage: () => undefined,
    onRemoveHeroImage: () => undefined,
  };
  return renderToStaticMarkup(<LessonCanvas
    document={document}
    mode={mode}
    selectedSectionId={selectedSectionId}
    settingsOpen
    onSelectSection={() => undefined}
    onSelectBlock={() => undefined}
    onSetDocument={() => undefined}
    onOpenOutline={() => undefined}
    onOpenSettings={() => undefined}
    onOpenBlockLibrary={() => undefined}
    {...removedInlineMediaProps}
  />);
}

function expectInvalidHeroCover(heroCover: unknown, errorPath: string, label: string) {
  const candidate = structuredClone(starterLessonDocument);
  (getTitleSection(candidate).presentation as unknown as Record<string, unknown>).cover = heroCover;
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
    const candidate = structuredClone(starterLessonDocument);
    const titleSection = getTitleSection(candidate);
    titleSection.presentation = {
      variant: "immersive-hero",
      ...(heroPresentation as LessonHeroPresentation),
    };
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
  const openingTag = html.match(/<header\b[^>]*class="lesson-hero[^"]*"[^>]*>/);
  const start = openingTag?.index ?? -1;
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
    "sections[0].presentation.cover.url",
    "HTTP cover",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, url: "javascript:alert(1)" },
    "sections[0].presentation.cover.url",
    "JavaScript cover",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, url: "https://author:secret@covers.example.com/gradient.jpg" },
    "sections[0].presentation.cover.url",
    "credentialed cover",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, url: "not a URL" },
    "sections[0].presentation.cover.url",
    "malformed cover URL",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, focalPosition: "near-right" },
    "sections[0].presentation.cover.focalPosition",
    "unknown cover focal position",
  );
  expectInvalidHeroCover(
    { ...SAFE_HERO_COVER, overlay: "opaque" },
    "sections[0].presentation.cover.overlay",
    "unknown legacy cover overlay",
  );
  expectInvalidHeroCover(
    { url: SAFE_COVER_URL },
    "sections[0].presentation.cover.focalPosition",
    "missing cover focal position",
  );

  expectInvalidHeroPresentation(
    { overlay: "opaque", showPattern: true, showMotif: true },
    "sections[0].presentation.overlay",
    "unknown presentation overlay",
  );
  expectInvalidHeroPresentation(
    { showPattern: true, showMotif: true },
    "sections[0].presentation.overlay",
    "missing presentation overlay",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showPattern: "yes", showMotif: true },
    "sections[0].presentation.showPattern",
    "non-boolean pattern setting",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showMotif: true },
    "sections[0].presentation.showPattern",
    "missing pattern setting",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showPattern: true, showMotif: null },
    "sections[0].presentation.showMotif",
    "non-boolean motif setting",
  );
  expectInvalidHeroPresentation(
    { overlay: "balanced", showPattern: true },
    "sections[0].presentation.showMotif",
    "missing motif setting",
  );

  const starterTitle = getTitleSection(starterLessonDocument);
  assert.equal(starterTitle.presentation.cover, undefined);
  assert.deepEqual(
    {
      overlay: starterTitle.presentation.overlay,
      showPattern: starterTitle.presentation.showPattern,
      showMotif: starterTitle.presentation.showMotif,
    },
    DEFAULT_LESSON_HERO_PRESENTATION,
  );
  assert.equal(validateLessonDocument(starterLessonDocument).ok, true);
  assert.equal(validateLessonDraft(starterLessonDocument).ok, true);

  const legacyOverlayResolvedIntoSection = lessonWithHero(LEGACY_STRONG_HERO_COVER);
  assert.equal(getTitleSection(legacyOverlayResolvedIntoSection).presentation.overlay, "strong");
  assert.equal(validateLessonDocument(legacyOverlayResolvedIntoSection).ok, true);
  assert.equal(validateLessonDraft(legacyOverlayResolvedIntoSection).ok, true);
});

test("portable JSON and local recovery round-trip canonical title section settings", () => {
  const presentation: HeroPresentation = {
    overlay: "off",
    showPattern: false,
    showMotif: true,
  };
  const document = lessonWithHero(SAFE_HERO_COVER, presentation);
  const portable = parseLessonJson(JSON.stringify(document));
  assert.equal(portable.ok, true);
  if (portable.ok) {
    const title = getTitleSection(portable.document);
    assert.deepEqual(title.presentation.cover, SAFE_HERO_COVER);
    assert.deepEqual(
      {
        overlay: title.presentation.overlay,
        showPattern: title.presentation.showPattern,
        showMotif: title.presentation.showMotif,
      },
      presentation,
    );
  }

  const savedAt = "2026-07-30T02:00:00.000Z";
  const recovered = parseLessonDraft(serializeLessonDraft(document, savedAt));
  assert.equal(recovered.ok, true);
  if (recovered.ok) {
    const title = getTitleSection(recovered.document);
    assert.deepEqual(title.presentation.cover, SAFE_HERO_COVER);
    assert.equal(title.presentation.overlay, presentation.overlay);
    assert.equal(title.presentation.showPattern, presentation.showPattern);
    assert.equal(title.presentation.showMotif, presentation.showMotif);
    assert.equal(recovered.savedAt, savedAt);
  }
});

test("the canonical title section renders safe cover layers in the lesson canvas", () => {
  const safeHtml = renderLessonCanvas(
    lessonWithHero(SAFE_HERO_COVER, STRONG_HERO_PRESENTATION),
    "preview",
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

  const offHtml = renderLessonCanvas(
    lessonWithHero(SAFE_HERO_COVER, { overlay: "off", showPattern: true, showMotif: true }),
    "preview",
  );
  assert.match(offHtml, /<img[^>]*lesson-hero-cover/);
  assert.doesNotMatch(offHtml, /lesson-hero-cover-scrim/);
  assert.match(offHtml, /lesson-hero-pattern/);
  assert.match(offHtml, /lesson-hero-mark/);

  const undecoratedHtml = renderLessonCanvas(
    lessonWithHero(SAFE_HERO_COVER, { overlay: "balanced", showPattern: false, showMotif: false }),
    "preview",
  );
  assert.doesNotMatch(undecoratedHtml, /lesson-hero-pattern/);
  assert.doesNotMatch(undecoratedHtml, /lesson-hero-mark/);

  const legacyHtml = renderLessonCanvas(
    lessonWithHero(LEGACY_STRONG_HERO_COVER),
    "preview",
  );
  assert.match(legacyHtml, /lesson-hero-cover-scrim[^>]*cover-overlay-strong/);
  assert.match(legacyHtml, /lesson-hero-pattern/);
  assert.match(legacyHtml, /lesson-hero-mark/);

  const unsafeHtml = renderLessonCanvas(
    lessonWithHero({ ...SAFE_HERO_COVER, url: "javascript:alert(1)" }, STRONG_HERO_PRESENTATION),
    "preview",
  );
  assert.doesNotMatch(unsafeHtml, /<img[^>]*lesson-hero-cover|background-image:|javascript:/);
});

test("lesson title selection affordance exists only in Build mode", () => {
  const titleSection = getTitleSection(starterLessonDocument);
  const buildHtml = renderLessonCanvas(starterLessonDocument, "build", titleSection.id);
  assert.match(buildHtml, />Title settings<\/button>/);
  assert.match(buildHtml, /aria-pressed="true"/);
  assert.match(buildHtml, /data-section-selected="true"/);

  const previewHtml = renderLessonCanvas(starterLessonDocument, "preview", titleSection.id);
  assert.doesNotMatch(previewHtml, />Title settings<\/button>/);
  assert.doesNotMatch(previewHtml, /data-section-selected=/);
});

test("the selected title canvas stays unobstructed while the inspector owns cover replacement", () => {
  const document = lessonWithHero(SAFE_HERO_COVER, STRONG_HERO_PRESENTATION);
  const titleSection = getTitleSection(document);
  const canvasHtml = renderLessonCanvas(document, "build", titleSection.id);
  assert.doesNotMatch(canvasHtml, /image-attachment-control|data-image-drop-target|type="file"|Replace image|Choose image/);

  const inspectorHtml = renderToStaticMarkup(<TitlePageInspector
    section={titleSection}
    onSectionChange={() => undefined}
    onAttachImage={() => undefined}
    onClose={() => undefined}
  />);
  assert.match(inspectorHtml, /image-attachment-control/);
  assert.match(inspectorHtml, /data-image-drop-target="true"/);
  assert.match(inspectorHtml, /type="file"/);
  assert.match(inspectorHtml, />Replace image<\/button>/);
});

test("the title-page inspector exposes exact image and presentation controls", () => {
  const document = lessonWithHero(SAFE_HERO_COVER, {
    overlay: "off",
    showPattern: false,
    showMotif: true,
  });
  const html = renderToStaticMarkup(
    <TitlePageInspector
      section={getTitleSection(document)}
      onSectionChange={() => undefined}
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

test("standalone export uses canonical title cover settings and scopes CSP", () => {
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

  const unsafeDocument = lessonWithHero(
    { ...SAFE_HERO_COVER, url: "javascript:alert(1)" },
    STRONG_HERO_PRESENTATION,
  );
  const unsafe = createLessonHtmlExport(unsafeDocument);
  assert.doesNotMatch(unsafe.html, /javascript:alert/);
  assert.ok(unsafe.warnings.some((warning) => /cover/i.test(warning)));

  const withoutCover = createLessonHtmlExport(starterLessonDocument);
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
  if (portable.ok) assert.equal(getTitleSection(portable.document).presentation.cover?.fileName, "gradient-cover.png");

  expectInvalidHeroCover(
    { url: EMBEDDED_PNG, focalPosition: "center", fileName: 42 },
    "sections[0].presentation.cover.fileName",
    "non-string upload file name",
  );
  expectInvalidHeroCover(
    { url: "data:image/svg+xml;base64,PHN2Zz4=", focalPosition: "center" },
    "sections[0].presentation.cover.url",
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

test("outcomes keep every learner page mounted while hiding inactive Preview chunks", () => {
  const document = structuredClone(starterLessonDocument);
  document.title = "Chunked outcomes";
  document.brief.outcomes = ["Outcome Alpha", "Outcome Beta", "Outcome Gamma", "Outcome Delta", "Outcome Epsilon"];
  const presentation = {
    variant: "outcome-overview" as const,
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
  const outcomesSection = getOutcomesSection(document);
  outcomesSection.presentation = presentation;

  const buildHtml = renderLessonCanvas(document, "build", outcomesSection.id);
  const outcomesStart = buildHtml.lastIndexOf("<section", buildHtml.indexOf(`data-section-id="${outcomesSection.id}"`));
  const contentStart = buildHtml.lastIndexOf("<section", buildHtml.indexOf('data-section-id="section-content"'));
  const buildOutcomesMarkup = buildHtml.slice(outcomesStart, contentStart);
  assert.equal((buildOutcomesMarkup.match(/class="section-chunk-boundary"/g) ?? []).length, 3);
  for (const outcome of document.brief.outcomes) assert.match(buildHtml, new RegExp(outcome));
  assert.match(buildHtml, /outcomes-image-left/);
  assert.match(buildHtml, /src="https:\/\/images\.example\.com\/outcomes\.jpg"/);
  assert.match(buildHtml, /alt="A coordinate grid prepared for the lesson"/);
  assert.match(buildHtml, /href="https:\/\/curriculum\.example\.com\/ma4"/);
  assert.doesNotMatch(buildHtml, /javascript:|Unsafe destination/);
  const outcomesOpeningTag = buildHtml.match(/<section\b[^>]*class="lesson-section-page lesson-outcomes-page[^>]*>/)?.[0];
  assert.ok(outcomesOpeningTag);
  assert.doesNotMatch(outcomesOpeningTag, /role="button"|tabindex=/i);
  assert.match(buildHtml, />Outcome settings<\/button>/);

  const previewHtml = renderLessonCanvas(document, "preview");
  for (const outcome of document.brief.outcomes) assert.match(previewHtml, new RegExp(outcome));
  const previewChunks = previewHtml.match(/<section class="lesson-outcomes-chunk"[^>]*>/g) ?? [];
  assert.equal(previewChunks.length, 3);
  assert.doesNotMatch(previewChunks[0], /hidden=/);
  assert.match(previewChunks[1], /hidden=""/);
  assert.match(previewChunks[2], /hidden=""/);
  assert.match(previewHtml, /Page 1 of 3/);
  assert.doesNotMatch(previewHtml, /Outcome settings|data-section-selected=/);
});

test("content pacing follows canonical section order and preserves hidden question pages in Preview", () => {
  const template = starterLessonDocument.blocks.find((block) => block.kind === "text");
  const questionTemplate = starterLessonDocument.blocks.find((block) => block.kind === "question");
  assert.ok(template?.kind === "text");
  assert.ok(questionTemplate?.kind === "question");
  const textBlocks = Array.from({ length: 4 }, (_, index) => ({
    ...template,
    id: `runtime-block-${index + 1}`,
    title: `Runtime block ${index + 1}`,
    body: `Runtime body ${index + 1}`,
  }));
  const question = {
    ...questionTemplate,
    id: "runtime-block-5",
    title: "Runtime block 5 question",
    body: "Runtime question body",
  };
  const blocks = [...textBlocks, question];
  const document = structuredClone(starterLessonDocument);
  document.title = "Runtime lesson";
  document.blocks = blocks;
  const contentSection = document.sections.find((section) => section.type === "content");
  assert.ok(contentSection?.type === "content");
  contentSection.presentation = {
    ...contentSection.presentation,
    mode: "chunked",
    itemsPerPage: 2,
    layout: "cards",
  };
  contentSection.blockIds = [
    "runtime-block-3",
    "runtime-block-1",
    "runtime-block-5",
    "runtime-block-2",
    "runtime-block-4",
  ];
  const orderedBlocks = resolveSectionBlocks(document, contentSection);
  assert.deepEqual(orderedBlocks.map((block) => block.id), contentSection.blockIds);

  const buildHtml = renderLessonCanvas(document, "build", contentSection.id);
  const contentStart = buildHtml.lastIndexOf("<section", buildHtml.indexOf(`data-section-id="${contentSection.id}"`));
  const buildContentMarkup = buildHtml.slice(contentStart);
  assert.equal((buildContentMarkup.match(/class="section-chunk-boundary"/g) ?? []).length, 3);
  for (const block of blocks) assert.match(buildHtml, new RegExp(block.title));
  const authoredOrder = contentSection.blockIds.map((blockId) => buildHtml.indexOf(`id="${blockId}"`));
  assert.deepEqual(authoredOrder, [...authoredOrder].sort((left, right) => left - right));
  assert.match(buildHtml, /content-layout-cards/);
  assert.match(buildHtml, /data-paging-mode="chunked"/);
  assert.match(buildHtml, /data-content-layout="cards"/);
  assert.equal((buildContentMarkup.match(/class="lesson-content-chunk lesson-learner-page"/g) ?? []).length, 3);
  assert.match(buildHtml, />Section settings<\/button>/);
  assert.match(buildHtml, /data-section-id="section-content"[^>]*data-section-selected="true"/);
  const contentOpeningTag = buildHtml.match(/<section\b[^>]*class="lesson-teaching-section[^>]*>/)?.[0];
  assert.ok(contentOpeningTag);
  assert.doesNotMatch(contentOpeningTag, /role="button"|tabindex=/i);

  const previewHtml = renderLessonCanvas(document, "preview");
  for (const block of blocks) assert.match(previewHtml, new RegExp(block.title));
  const previewChunks = previewHtml.match(/<section class="lesson-content-chunk lesson-learner-page"[^>]*>[\s\S]*?<\/section>/g) ?? [];
  assert.equal(previewChunks.length, 3);
  assert.match(previewChunks[0], /data-page-index="0"[^>]*data-page-count="3"[^>]*role="group"[^>]*aria-label="Teaching content page 1 of 3"/);
  assert.match(previewChunks[1], /aria-label="Teaching content page 2 of 3"/);
  assert.match(previewChunks[2], /aria-label="Teaching content page 3 of 3"/);
  assert.doesNotMatch(previewChunks[0], /hidden=/);
  assert.match(previewChunks[1], /hidden=""/);
  assert.match(previewChunks[1], /runtime-block-5/);
  assert.match(previewChunks[1], /question-form|question-response/);
  assert.match(previewChunks[2], /hidden=""/);
  assert.match(previewHtml, /Page 1 of 3/);
  assert.match(previewHtml, /role="status" aria-live="polite" aria-atomic="true">Page 1 of 3: Runtime block 3/);
  assert.doesNotMatch(previewHtml, /class="lesson-block-flow"[^>]*aria-live=/);
  assert.doesNotMatch(previewHtml, />Section settings<\/button>|data-section-selected=/);

  assert.equal(getContentPageForBlock(orderedBlocks, "runtime-block-5", contentSection.presentation), 1);
  assert.equal(getContentPageForBlock(orderedBlocks, "missing", contentSection.presentation), null);
});

test("learner blocks expose theme-neutral presentation and accessible context hooks", () => {
  const document = structuredClone(starterLessonDocument);
  const callout = document.blocks.find((block) => block.kind === "callout");
  const formula = document.blocks.find((block) => block.kind === "code" && block.variant === "formula");
  assert.ok(callout?.kind === "callout");
  assert.ok(formula?.kind === "code");

  const html = renderLessonCanvas(document, "preview");
  assert.match(html, new RegExp(`id="${callout.id}"[^>]*data-block-variant="${callout.variant}"[^>]*data-block-tone="${callout.tone}"[^>]*role="note"[^>]*aria-label="Idea: ${callout.title}"`));
  assert.match(html, /class="block-context-label" aria-hidden="true">Idea<\/span>/);
  assert.match(html, new RegExp(`id="${formula.id}"[^>]*data-block-variant="formula"`));
  assert.match(html, new RegExp(`class="formula-display"><figcaption aria-hidden="true">Formula</figcaption><div tabindex="0" aria-labelledby="${formula.id}-heading">`));
  assert.doesNotMatch(html, /role="math"/);
});

test("the canvas renders every persisted section role in its authored order", () => {
  const document = structuredClone(starterLessonDocument);
  const title = getTitleSection(document);
  const outcomes = getOutcomesSection(document);
  const content = document.sections.find((section) => section.type === "content");
  assert.ok(content?.type === "content");
  content.title = "Explain the gradient";

  const questionId = document.blocks.find((block) => block.kind === "question")?.id;
  const calloutId = document.blocks.find((block) => block.kind === "callout")?.id;
  assert.ok(questionId);
  assert.ok(calloutId);
  content.blockIds = content.blockIds.filter((blockId) => blockId !== questionId && blockId !== calloutId);

  const transition = createDefaultLessonSection("transition", "section-transition-runtime");
  transition.title = "From explanation to practice";
  transition.body = "Now apply the gradient rule yourself.";
  const practice = createDefaultLessonSection("practice", "section-practice-runtime");
  practice.title = "Guided practice";
  practice.body = "Calculate before checking your response.";
  practice.blockIds = [questionId];
  const recap = createDefaultLessonSection("recap", "section-recap-runtime");
  recap.title = "Gradient recap";
  recap.body = "Keep rise, run and sign together.";
  recap.blockIds = [calloutId];
  const completion = createDefaultLessonSection("completion", "section-completion-runtime");
  completion.title = "Lesson complete";
  completion.body = "You can now calculate and explain gradient.";
  document.sections = [title, outcomes, transition, content, practice, recap, completion];

  const html = renderLessonCanvas(document, "preview");
  const authoredIds = document.sections.map((section) => section.id);
  const renderedPositions = authoredIds.map((sectionId) => html.indexOf(`data-section-id="${sectionId}"`));
  assert.ok(renderedPositions.every((position) => position >= 0));
  assert.deepEqual(renderedPositions, [...renderedPositions].sort((left, right) => left - right));
  assert.match(html, /lesson-transition-page/);
  assert.match(html, /lesson-practice-section/);
  assert.match(html, /lesson-recap-section/);
  assert.match(html, /lesson-completion-page/);
  assert.match(html, /Section 1 of 7/);
  assert.match(html, /<progress[^>]*value="1"[^>]*max="7"/);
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
  getTitleSection(document).presentation.cover = { url: EMBEDDED_PNG, focalPosition: "center" };
  getOutcomesSection(document).presentation.image = {
    url: EMBEDDED_PNG,
    altText: "Grid",
    placement: "right",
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
  getTitleSection(largeDocument).presentation.cover = { url: largeSource, focalPosition: "center" };
  assert.equal(lessonImageReplacementFitsBudget(largeDocument, largeSource, largeSource), true);
  assert.equal(lessonImageReplacementFitsBudget(largeDocument, undefined, largeSource), false);
});
