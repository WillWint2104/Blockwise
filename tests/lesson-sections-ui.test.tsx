import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LessonSectionsDrawer } from "../app/lesson-sections-drawer";
import { LessonSectionNavigation } from "../app/lesson-section-navigation";
import {
  starterLessonDocument,
  type LessonSection,
} from "../app/lesson-document";

const sections = starterLessonDocument.sections.map((section) => ({
  ...section,
  blockIds: [...section.blockIds],
  presentation: { ...section.presentation },
})) as LessonSection[];

test("the pages drawer exposes a compact ordered authoring list without fake drag controls", () => {
  const html = renderToStaticMarkup(
    <LessonSectionsDrawer
      sections={sections}
      selectedSectionId="section-content"
      addableSectionTypes={["transition", "practice", "recap", "completion"]}
      getCapabilities={(section, index) => ({
        canRename: section.type !== "title",
        canMoveUp: index > 1,
        canMoveDown: index < sections.length - 1,
        canDelete: section.type === "content",
      })}
      onSelect={() => undefined}
      onAdd={() => undefined}
      onRename={() => undefined}
      onMove={() => undefined}
      onDelete={() => undefined}
    />,
  );

  assert.match(html, /<nav class="lesson-sections-author-nav" aria-label="Lesson pages"><ol>/);
  assert.match(html, /data-section-id="section-content"/);
  assert.match(html, /aria-current="true"/);
  assert.match(html, /Teaching content · 6 blocks/);
  assert.match(html, /aria-label="Move Teaching content up"/);
  assert.match(html, /disabled="" aria-label="Move Teaching content down"/);
  assert.match(html, /aria-label="Delete Teaching content"/);
  assert.match(html, /hidden="" role="group" aria-label="Page types"/);
  assert.match(html, /Guided practice/);
  assert.match(html, /Lesson recap/);
  assert.doesNotMatch(html, /drag-handle|aria-label="Drag|⠿/);
  assert.match(html, /role="status" aria-live="polite" aria-atomic="true"/);
});

test("the pages drawer falls back to registered copy for an empty draft title", () => {
  const untitledSections = sections.map((section) =>
    section.id === "section-content" ? { ...section, title: "" } : section,
  ) as LessonSection[];
  const html = renderToStaticMarkup(
    <LessonSectionsDrawer
      sections={untitledSections}
      selectedSectionId="section-content"
      addableSectionTypes={[]}
      getCapabilities={() => ({
        canRename: false,
        canMoveUp: false,
        canMoveDown: false,
        canDelete: false,
      })}
      onSelect={() => undefined}
      onAdd={() => undefined}
      onRename={() => undefined}
      onMove={() => undefined}
      onDelete={() => undefined}
    />,
  );

  assert.match(html, /<strong>Teaching content<\/strong>/);
  assert.match(html, /class="lesson-sections-add" type="button" disabled=""/);
});

test("learner section navigation exposes position, native progress, and the active location", () => {
  const html = renderToStaticMarkup(
    <LessonSectionNavigation
      sections={sections}
      activeSectionId="section-content"
      defaultExpanded
      onNavigate={() => undefined}
    />,
  );

  assert.match(html, /aria-label="Lesson progress and navigation"/);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /<progress[^>]*value="3"[^>]*max="3"/);
  assert.match(html, /aria-label="Section 3 of 3: Teaching content"/);
  assert.match(html, /<nav aria-label="Lesson sections"><ol>/);
  assert.match(html, /class="active" aria-current="location"/);
  assert.doesNotMatch(html, /lesson-section-navigation-panel" hidden/);

  const titleIndex = html.indexOf("Gradient and change");
  const outcomesIndex = html.indexOf("Learning outcomes", titleIndex + 1);
  const contentIndex = html.indexOf("Teaching content", outcomesIndex + 1);
  assert.ok(titleIndex >= 0 && titleIndex < outcomesIndex && outcomesIndex < contentIndex);
});

test("learner section navigation is collapsed by default and omits empty lessons", () => {
  const collapsed = renderToStaticMarkup(
    <LessonSectionNavigation
      sections={sections}
      activeSectionId="section-title"
      onNavigate={() => undefined}
    />,
  );
  assert.match(collapsed, /aria-expanded="false"/);
  assert.match(collapsed, /class="lesson-section-navigation-panel" hidden=""/);

  const empty = renderToStaticMarkup(
    <LessonSectionNavigation sections={[]} onNavigate={() => undefined} />,
  );
  assert.equal(empty, "");
});
