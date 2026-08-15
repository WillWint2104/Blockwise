import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ContentSectionInspector,
  updateContentSectionPresentation,
} from "../app/content-section-settings-panel";
import { createDefaultLessonSection } from "../app/lesson-document";
import {
  OutcomesSectionInspector,
  updateOutcomesSectionPresentation,
} from "../app/outcomes-section-settings-panel";
import {
  SimpleSectionInspector,
  updateSimpleSectionCopy,
} from "../app/simple-section-settings-panel";
import {
  TitlePageInspector,
  updateTitleSectionPresentation,
} from "../app/title-page-settings-panel";

const noop = () => undefined;

test("content inspector edits canonical content-family copy and uses its presentation", () => {
  const section = createDefaultLessonSection("practice", "section-practice-inspector");
  section.title = "Try these relationships";
  section.body = "Apply the gradient method before checking each response.";
  section.blockIds = ["question-one", "question-two", "question-three"];
  section.presentation = {
    ...section.presentation,
    mode: "chunked",
    itemsPerPage: 2,
    layout: "cards",
  };

  const html = renderToStaticMarkup(<ContentSectionInspector
    section={section}
    onSectionChange={noop}
    blockCount={99}
    presentation={{ mode: "scroll", itemsPerPage: 8, layout: "flow" }}
    onPresentationChange={noop}
    onClose={noop}
  />);

  assert.match(html, /<strong>Practice<\/strong>/);
  assert.match(html, /Section title/);
  assert.match(html, /value="Try these relationships"/);
  assert.match(html, /Apply the gradient method before checking each response\./);
  assert.match(html, /<strong>3<\/strong><small>blocks<\/small>/, "the canonical section takes precedence over legacy values");
  assert.match(html, /<input[^>]*checked=""[^>]*value="chunked"/);
  assert.match(html, /<input[^>]*checked=""[^>]*value="cards"/);

  const updated = updateContentSectionPresentation(section, { mode: "single", itemsPerPage: 1 });
  assert.equal(updated.presentation.variant, "guided-practice");
  assert.equal(updated.presentation.layout, "cards");
  assert.equal(updated.presentation.mode, "single");
  assert.equal(section.presentation.mode, "chunked", "the helper does not mutate authoring state");
});

test("outcomes inspector exposes the canonical section title and preserves its variant", () => {
  const section = createDefaultLessonSection("outcomes", "section-outcomes-inspector");
  section.title = "What you will be able to do";
  section.presentation = {
    ...section.presentation,
    mode: "single",
    itemsPerPage: 1,
  };

  const html = renderToStaticMarkup(<OutcomesSectionInspector
    section={section}
    onSectionChange={noop}
    outcomes={["Identify a constant rate", "Calculate gradient from two points"]}
    presentation={{ mode: "scroll", itemsPerPage: 8 }}
    onOutcomesChange={noop}
    onOutcomeStructureChange={noop}
    onPresentationChange={noop}
    onAttachImage={noop}
    onRemoveImage={noop}
    onClose={noop}
  />);

  assert.match(html, /Section title/);
  assert.match(html, /value="What you will be able to do"/);
  assert.match(html, /<input[^>]*checked=""[^>]*value="single"/);
  assert.match(html, /2 outcomes/);

  const updated = updateOutcomesSectionPresentation(section, {
    mode: "chunked",
    itemsPerPage: 2,
    syllabusLinks: [{ outcomeIndex: 0, label: "View syllabus", url: "https://curriculum.example.com/ma4" }],
  });
  assert.equal(updated.presentation.variant, "outcome-overview");
  assert.equal(updated.presentation.mode, "chunked");
  assert.equal(updated.presentation.syllabusLinks?.[0]?.label, "View syllabus");
});

test("title inspector prefers the schema 1.2 title presentation and retains immersive-hero", () => {
  const section = createDefaultLessonSection("title", "section-title-inspector");
  section.title = "Gradient and change";
  section.presentation = {
    ...section.presentation,
    overlay: "off",
    showPattern: false,
    showMotif: true,
    cover: {
      url: "https://images.example.com/gradient-cover.webp",
      focalPosition: "bottom-right",
      fileName: "gradient-cover.webp",
    },
  };

  const html = renderToStaticMarkup(<TitlePageInspector
    section={section}
    onSectionChange={noop}
    title="Legacy title"
    heroPresentation={{ overlay: "strong", showPattern: true, showMotif: false }}
    onAttachImage={noop}
    onClose={noop}
  />);

  assert.match(html, /value="Gradient and change"/);
  assert.doesNotMatch(html, /Legacy title/);
  assert.match(html, /https:\/\/images\.example\.com\/gradient-cover\.webp/);
  assert.match(html, /<option value="off" selected=""/);
  assert.match(html, /<option value="bottom-right" selected=""/);

  const treated = updateTitleSectionPresentation(section, { overlay: "soft", showPattern: true });
  assert.equal(treated.presentation.variant, "immersive-hero");
  assert.equal(treated.presentation.overlay, "soft");
  assert.equal(treated.presentation.cover?.fileName, "gradient-cover.webp");

  const withoutCover = updateTitleSectionPresentation(section, { cover: undefined });
  assert.equal(withoutCover.presentation.variant, "immersive-hero");
  assert.equal("cover" in withoutCover.presentation, false);
});

test("simple section inspector renders transition and completion copy without changing treatment", () => {
  const transition = createDefaultLessonSection("transition", "section-transition-inspector");
  transition.title = "From graphs to equations";
  transition.body = "Now express the same constant rate symbolically.";
  const completion = createDefaultLessonSection("completion", "section-completion-inspector");
  completion.title = "Lesson complete";
  completion.body = "You can now connect tables, graphs and equations.";

  const transitionHtml = renderToStaticMarkup(<SimpleSectionInspector
    section={transition}
    onSectionChange={noop}
    onClose={noop}
  />);
  const completionHtml = renderToStaticMarkup(<SimpleSectionInspector
    section={completion}
    onSectionChange={noop}
    onClose={noop}
  />);

  assert.match(transitionHtml, /<strong>Transition<\/strong>/);
  assert.match(transitionHtml, /value="From graphs to equations"/);
  assert.match(transitionHtml, /Now express the same constant rate symbolically\./);
  assert.match(completionHtml, /<strong>Completion<\/strong>/);
  assert.match(completionHtml, /Closing message/);
  assert.match(completionHtml, /value="Lesson complete"/);

  const updatedTransition = updateSimpleSectionCopy(transition, { title: "A new chapter" });
  const updatedCompletion = updateSimpleSectionCopy(completion, { body: "Ready for the next lesson." });
  assert.equal(updatedTransition.presentation.variant, "chapter-transition");
  assert.equal(updatedCompletion.presentation.variant, "celebration");
  assert.equal(transition.title, "From graphs to equations");
  assert.equal(completion.body, "You can now connect tables, graphs and equations.");
});

test("legacy inspector props continue to render during the schema integration", () => {
  const contentHtml = renderToStaticMarkup(<ContentSectionInspector
    blockCount={4}
    presentation={{ mode: "chunked", itemsPerPage: 2, layout: "spotlight" }}
    onPresentationChange={noop}
    onClose={noop}
  />);
  const titleHtml = renderToStaticMarkup(<TitlePageInspector
    title="Legacy fixed title"
    heroPresentation={{ overlay: "balanced", showPattern: true, showMotif: true }}
    onAttachImage={noop}
    onTitleChange={noop}
    onHeroCoverChange={noop}
    onHeroPresentationChange={noop}
    onClose={noop}
  />);

  assert.match(contentHtml, /<strong>4<\/strong><small>blocks<\/small>/);
  assert.match(contentHtml, /<input[^>]*checked=""[^>]*value="spotlight"/);
  assert.match(titleHtml, /value="Legacy fixed title"/);
});
