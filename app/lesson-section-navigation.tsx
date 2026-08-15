"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LessonSection } from "./lesson-document";
import { getLessonSectionDefinition } from "./lesson-section-registry";

export type LessonSectionNavigationProps = {
  sections: readonly LessonSection[];
  activeSectionId?: string;
  onNavigate: (sectionId: string) => void;
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
};

function navigationTitle(section: LessonSection): string {
  return section.title.trim() || getLessonSectionDefinition(section.type).label;
}

export function LessonSectionNavigation({
  sections,
  activeSectionId,
  onNavigate,
  expanded,
  defaultExpanded = false,
  onExpandedChange,
}: LessonSectionNavigationProps) {
  const idPrefix = useId();
  const panelId = `${idPrefix}-panel`;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = expanded ?? internalExpanded;
  const activeIndex = sections.findIndex((section) => section.id === activeSectionId);
  const activePosition = activeIndex >= 0 ? activeIndex + 1 : 0;
  const activeSection = activeIndex >= 0 ? sections[activeIndex] : undefined;

  const setExpanded = (nextExpanded: boolean) => {
    if (expanded === undefined) setInternalExpanded(nextExpanded);
    onExpandedChange?.(nextExpanded);
  };

  useEffect(() => {
    if (!isExpanded) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setExpanded(false);
      toggleRef.current?.focus();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  });

  if (sections.length === 0) return null;

  const positionText = activePosition > 0
    ? `Section ${activePosition} of ${sections.length}`
    : `${sections.length} lesson sections`;
  const progressLabel = activeSection
    ? `${positionText}: ${navigationTitle(activeSection)}`
    : positionText;

  return (
    <aside
      className={`lesson-section-navigation${isExpanded ? " expanded" : ""}`}
      aria-label="Lesson progress and navigation"
    >
      <div className="lesson-section-navigation-rail">
        <button
          ref={toggleRef}
          type="button"
          className="lesson-section-navigation-toggle"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          aria-label={isExpanded ? "Close lesson section navigation" : "Open lesson section navigation"}
          onClick={() => setExpanded(!isExpanded)}
        >
          <span className="lesson-section-navigation-menu" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="lesson-section-navigation-toggle-label">Sections</span>
        </button>
        <div className="lesson-section-navigation-position" aria-hidden="true">
          <strong>{activePosition || "–"}</strong>
          <span>/</span>
          <small>{sections.length}</small>
        </div>
        <progress
          className="lesson-section-navigation-progress"
          value={activePosition}
          max={sections.length}
          aria-label={progressLabel}
        >
          {activePosition} of {sections.length}
        </progress>
      </div>

      <div
        id={panelId}
        className="lesson-section-navigation-panel"
        hidden={!isExpanded}
      >
        <header>
          <div>
            <span>Lesson navigation</span>
            <h2>Sections</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              toggleRef.current?.focus();
            }}
            aria-label="Close lesson section navigation"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div className="lesson-section-navigation-summary">
          <span>{positionText}</span>
          <strong>{activeSection ? navigationTitle(activeSection) : "Choose a section"}</strong>
        </div>

        <nav aria-label="Lesson sections">
          <ol>
            {sections.map((section, index) => {
              const active = section.id === activeSectionId;
              const definition = getLessonSectionDefinition(section.type);
              return (
                <li key={section.id}>
                  <button
                    type="button"
                    className={active ? "active" : undefined}
                    aria-current={active ? "location" : undefined}
                    onClick={() => {
                      onNavigate(section.id);
                      setExpanded(false);
                    }}
                  >
                    <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                    <span>
                      <strong>{navigationTitle(section)}</strong>
                      <small>{definition.label}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </aside>
  );
}
