"use client";

import type {
  LessonContentPresentation,
  LessonContentSection,
  LessonPracticeSection,
  LessonRecapSection,
} from "./lesson-document";

export type EditableContentSection =
  | LessonContentSection
  | LessonPracticeSection
  | LessonRecapSection;

const MODE_OPTIONS = [
  { value: "scroll", label: "Scroll", detail: "Keep the whole lesson in one continuous reading flow." },
  { value: "chunked", label: "Chunked", detail: "Group blocks into paced learner pages." },
  { value: "single", label: "Single", detail: "Show one block at a time for deliberate focus." },
] as const satisfies ReadonlyArray<{
  value: LessonContentPresentation["mode"];
  label: string;
  detail: string;
}>;

const LAYOUT_OPTIONS = [
  { value: "flow", label: "Flow", detail: "A calm, connected reading column." },
  { value: "cards", label: "Cards", detail: "Give each block a distinct surface." },
  { value: "spotlight", label: "Spotlight", detail: "Emphasise the current learner page." },
] as const satisfies ReadonlyArray<{
  value: LessonContentPresentation["layout"];
  label: string;
  detail: string;
}>;

function resolvePresentation(value?: LessonContentPresentation): LessonContentPresentation {
  return {
    mode: value?.mode ?? "scroll",
    itemsPerPage: value?.itemsPerPage ?? 3,
    layout: value?.layout ?? "flow",
  };
}

export type ContentSectionInspectorProps = {
  /** Canonical schema 1.2 section. When supplied, it takes precedence over the legacy props. */
  section?: EditableContentSection;
  onSectionChange?: (section: EditableContentSection) => void;
  /** Legacy fixed-page props retained while older integrations migrate to `section`. */
  blockCount?: number;
  presentation?: LessonContentPresentation;
  onPresentationChange?: (presentation: LessonContentPresentation) => void;
  onClose: () => void;
};

export function updateContentSectionPresentation<TSection extends EditableContentSection>(
  section: TSection,
  patch: Partial<LessonContentPresentation>,
): TSection {
  return {
    ...section,
    presentation: {
      ...section.presentation,
      ...patch,
      variant: section.presentation.variant,
    },
  } as TSection;
}

export function ContentSectionInspector({
  section,
  blockCount: legacyBlockCount,
  presentation: presentationValue,
  onSectionChange,
  onPresentationChange,
  onClose,
}: ContentSectionInspectorProps) {
  const blockCount = section?.blockIds.length ?? legacyBlockCount ?? 0;
  const presentation = resolvePresentation(section?.presentation ?? presentationValue);
  const effectivePageSize = presentation.mode === "single"
    ? 1
    : presentation.mode === "scroll"
      ? Math.max(1, blockCount)
      : Math.max(1, presentation.itemsPerPage);
  const pageCount = Math.max(1, Math.ceil(blockCount / effectivePageSize));

  const updatePresentation = (patch: Partial<LessonContentPresentation>) => {
    if (section && onSectionChange) {
      onSectionChange(updateContentSectionPresentation(section, patch));
      return;
    }
    onPresentationChange?.({ ...presentation, ...patch });
  };

  const sectionLabel = section?.type === "practice"
    ? "Practice"
    : section?.type === "recap"
      ? "Recap"
      : "Lesson content";

  return <aside className="inspector section-inspector content-section-inspector" aria-label="Content section settings">
    <div className="panel-head">
      <div><span className="eyebrow">SECTION SETTINGS</span><strong>{sectionLabel}</strong></div>
      <button type="button" onClick={onClose} aria-label="Close content section settings">x</button>
    </div>
    <div className="panel-body section-inspector-body">
      {section && <section className="section-setting-group section-copy-setting-group" aria-labelledby={`section-copy-${section.id}`}>
        <div className="section-setting-heading">
          <span><strong id={`section-copy-${section.id}`}>Section copy</strong><small>Name this part of the learner journey.</small></span>
        </div>
        <label className="section-setting-field">
          <span>Section title</span>
          <input
            value={section.title}
            onChange={(event) => onSectionChange?.({ ...section, title: event.target.value })}
          />
        </label>
        <label className="section-setting-field">
          <span>Section introduction</span>
          <textarea
            rows={4}
            value={section.body}
            placeholder="Briefly orient learners to this section"
            onChange={(event) => onSectionChange?.({ ...section, body: event.target.value })}
          />
          <small>Keep this short; the blocks carry the detailed teaching content.</small>
        </label>
      </section>}

      <section className="section-pacing-summary" aria-label="Current content pacing">
        <span><strong>{blockCount}</strong><small>{blockCount === 1 ? "block" : "blocks"}</small></span>
        <i aria-hidden="true">→</i>
        <span><strong>{pageCount}</strong><small>{pageCount === 1 ? "learner page" : "learner pages"}</small></span>
      </section>

      <section className="section-setting-group" aria-labelledby="content-pacing-heading">
        <div className="section-setting-heading">
          <span><strong id="content-pacing-heading">Pacing mode</strong><small>Choose how learners move through this section.</small></span>
        </div>
        <div className="section-mode-options">
          {MODE_OPTIONS.map((option) => <label key={option.value} className={presentation.mode === option.value ? "active" : ""}>
            <input
              type="radio"
              name="content-section-mode"
              value={option.value}
              checked={presentation.mode === option.value}
              onChange={() => updatePresentation({
                mode: option.value,
                itemsPerPage: option.value === "single" ? 1 : presentation.itemsPerPage,
              })}
            />
            <span><strong>{option.label}</strong><small>{option.detail}</small></span>
          </label>)}
        </div>
        <label className="section-setting-field">
          <span>Blocks per page</span>
          <input
            type="number"
            min={1}
            max={8}
            value={presentation.mode === "single" ? 1 : presentation.itemsPerPage}
            disabled={presentation.mode !== "chunked"}
            onChange={(event) => updatePresentation({
              itemsPerPage: Math.max(1, Math.min(8, Number(event.target.value) || 1)),
            })}
          />
          <small>Two to four blocks per page is recommended. Scroll remains available for lessons that benefit from continuity.</small>
        </label>
      </section>

      <section className="section-setting-group" aria-labelledby="content-layout-heading">
        <div className="section-setting-heading">
          <span><strong id="content-layout-heading">Layout</strong><small>Block anatomy stays standard in every layout.</small></span>
        </div>
        <div className="content-layout-options">
          {LAYOUT_OPTIONS.map((option) => <label key={option.value} className={presentation.layout === option.value ? "active" : ""}>
            <input
              type="radio"
              name="content-section-layout"
              value={option.value}
              checked={presentation.layout === option.value}
              onChange={() => updatePresentation({ layout: option.value })}
            />
            <span className={"layout-preview layout-preview-" + option.value} aria-hidden="true"><i /><i /><i /></span>
            <span><strong>{option.label}</strong><small>{option.detail}</small></span>
          </label>)}
        </div>
      </section>

      <p className="section-inspector-guidance">
        Chunking changes pacing, not content. Every block stays visible and editable in Build, with clear page boundaries.
      </p>
    </div>
  </aside>;
}
