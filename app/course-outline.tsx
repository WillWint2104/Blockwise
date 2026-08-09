"use client";

import { useState } from "react";
import { lessons, sections } from "./course-data";

type CourseNavProps = {
  currentLesson: number;
  onSelectLesson: (index: number) => void;
  open: boolean;
  pinned: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  onOpenStructure: () => void;
};

export function LessonRail({ currentLesson, open, onToggle }: { currentLesson: number; open: boolean; onToggle: () => void }) {
  return <aside className="lesson-rail" aria-label="Course navigation">
    <button className={open ? "rail-button active" : "rail-button"} onClick={onToggle} aria-label="Open course outline" aria-expanded={open}>
      <span className="rail-menu"><i /><i /><i /></span><small>Outline</small>
    </button>
    <div className="rail-progress" aria-label={`Lesson ${currentLesson + 1} of ${lessons.length}`}><strong>{currentLesson + 1}</strong><span>/</span><small>{lessons.length}</small></div>
    <div className="rail-track"><i style={{ height: `${((currentLesson + 1) / lessons.length) * 100}%` }} /></div>
  </aside>;
}

export function CourseOutline({ currentLesson, onSelectLesson, open, pinned, onClose, onTogglePin, onOpenStructure }: CourseNavProps) {
  const [expanded, setExpanded] = useState([false, true, false]);
  return <aside className={`course-drawer ${open ? "open" : ""} ${pinned ? "pinned" : ""}`} aria-hidden={!open}>
    <div className="drawer-head"><div><span className="eyebrow">COURSE OUTLINE</span><strong>Linear relationships</strong></div><div className="drawer-actions"><button className={pinned ? "active" : ""} onClick={onTogglePin} aria-label={pinned ? "Unpin course outline" : "Pin course outline"} title={pinned ? "Unpin outline" : "Pin outline"}>{"\u2316"}</button><button onClick={onClose} aria-label="Close course outline">{"\u00d7"}</button></div></div>
    <div className="authoring-status"><div><span>Course readiness</span><strong>4 of 8 ready</strong></div><div className="progress-track"><i style={{ width: "50%" }} /></div><small>Authoring status {"\u00b7"} not learner progress</small></div>
    <nav className="outline-list" aria-label="Lessons">
      {sections.map((section, sectionIndex) => { const start = sections.slice(0, sectionIndex).reduce((total, item) => total + item.lessons.length, 0); const isExpanded = expanded[sectionIndex]; return <section className="outline-section" key={section.title}>
        <button className="outline-section-title" onClick={() => setExpanded((items) => items.map((value, index) => index === sectionIndex ? !value : value))} aria-expanded={isExpanded}><span><b>{String(sectionIndex + 1).padStart(2, "0")}</b>{section.title}</span><i>{isExpanded ? "\u2212" : "+"}</i></button>
        {isExpanded && <div className="outline-lessons">{section.lessons.map((lesson, index) => { const globalIndex = start + index; const active = globalIndex === currentLesson; return <button className={active ? "outline-lesson active" : "outline-lesson"} key={lesson.title} onClick={() => onSelectLesson(globalIndex)}><span className={`status-dot ${lesson.status}`}>{lesson.status === "ready" ? "\u2713" : globalIndex + 1}</span><span><strong>{lesson.title}</strong><small>{lesson.status === "ready" ? "Ready" : "Draft"}</small></span>{active && <i>{"\u2022\u2022\u2022"}</i>}</button>; })}</div>}
      </section>; })}
    </nav>
    <div className="drawer-footer"><button className="structure-button" onClick={onOpenStructure}><span>{"\u2318"}</span><div><strong>Manage course structure</strong><small>Add, reorder and organise lessons</small></div><i>{"\u203a"}</i></button><div className="outline-shortcut"><span>Toggle outline</span><kbd>O</kbd></div></div>
  </aside>;
}
