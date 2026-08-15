"use client";

import type { LessonCompletionSection, LessonTransitionSection } from "./lesson-document";

export type SimpleLessonSection = LessonTransitionSection | LessonCompletionSection;

export type SimpleSectionInspectorProps = {
  section: SimpleLessonSection;
  onSectionChange: (section: SimpleLessonSection) => void;
  onClose: () => void;
};

export function updateSimpleSectionCopy(
  section: SimpleLessonSection,
  patch: Partial<Pick<SimpleLessonSection, "title" | "body">>,
): SimpleLessonSection {
  return {
    ...section,
    ...patch,
    presentation: { ...section.presentation },
  } as SimpleLessonSection;
}

export function SimpleSectionInspector({
  section,
  onSectionChange,
  onClose,
}: SimpleSectionInspectorProps) {
  const isCompletion = section.type === "completion";
  const sectionName = isCompletion ? "Completion" : "Transition";

  return <aside
    className={`inspector section-inspector simple-section-inspector ${section.type}-section-inspector`}
    aria-label={`${sectionName} section settings`}
  >
    <div className="panel-head">
      <div><span className="eyebrow">SECTION SETTINGS</span><strong>{sectionName}</strong></div>
      <button type="button" onClick={onClose} aria-label={`Close ${sectionName.toLowerCase()} section settings`}>x</button>
    </div>
    <div className="panel-body section-inspector-body">
      <section className="section-setting-group section-copy-setting-group" aria-labelledby={`simple-copy-${section.id}`}>
        <div className="section-setting-heading">
          <span>
            <strong id={`simple-copy-${section.id}`}>{sectionName} copy</strong>
            <small>{isCompletion
              ? "Close the lesson with a clear sense of progress."
              : "Introduce the next chapter without adding content blocks."}</small>
          </span>
        </div>
        <label className="section-setting-field">
          <span>Section title</span>
          <input
            value={section.title}
            onChange={(event) => onSectionChange(updateSimpleSectionCopy(section, { title: event.target.value }))}
          />
        </label>
        <label className="section-setting-field">
          <span>{isCompletion ? "Closing message" : "Transition message"}</span>
          <textarea
            rows={5}
            value={section.body}
            placeholder={isCompletion
              ? "Summarise what learners have achieved"
              : "Preview what learners will explore next"}
            onChange={(event) => onSectionChange(updateSimpleSectionCopy(section, { body: event.target.value }))}
          />
          <small>This is a designed section page, so it does not contain modular blocks.</small>
        </label>
      </section>
      <p className="section-inspector-guidance">
        The {section.presentation.variant === "celebration" ? "celebration" : "chapter transition"} treatment stays aligned with the active lesson theme.
      </p>
    </div>
  </aside>;
}
