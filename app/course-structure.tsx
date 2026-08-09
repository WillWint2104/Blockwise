"use client";

import { sections } from "./course-data";

export function CourseStructure({ onBack }: { onBack: () => void }) {
  return <section className="structure-view">
    <div className="structure-header"><button className="back-button" onClick={onBack}>{"\u2039"} Back to lesson</button><div><span className="eyebrow">COURSE STRUCTURE</span><h1>Linear relationships</h1><p>Organise sections and lessons here. Return to the lesson editor when you are ready to work on content.</p></div><button className="primary-button">+ Add lesson</button></div>
    <div className="structure-summary"><div><strong>8</strong><span>Lessons</span></div><div><strong>3</strong><span>Sections</span></div><div><strong>4</strong><span>Ready</span></div><div className="readiness"><span>Course readiness</span><strong>50%</strong><div className="progress-track"><i style={{ width: "50%" }} /></div></div></div>
    <div className="structure-sections">{sections.map((section, sectionIndex) => <article className="structure-section" key={section.title}>
      <header><span className="drag-handle">{"\u283f"}</span><div><small>SECTION {String(sectionIndex + 1).padStart(2, "0")}</small><strong>{section.title}</strong></div><span>{section.lessons.length} lessons</span><button>{"\u2022\u2022\u2022"}</button></header>
      <div>{section.lessons.map((lesson, index) => <button className="structure-lesson" key={lesson.title}><span className="drag-handle">{"\u283f"}</span><i>{sections.slice(0, sectionIndex).reduce((total, item) => total + item.lessons.length, 0) + index + 1}</i><strong>{lesson.title}</strong><small className={lesson.status}>{lesson.status === "ready" ? "Ready" : "Draft"}</small><b>{"\u203a"}</b></button>)}</div>
      <button className="section-add">+ Add lesson to this section</button>
    </article>)}</div>
  </section>;
}
