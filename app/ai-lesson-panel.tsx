"use client";

import { useEffect, useState } from "react";
import type { LessonBrief, LessonDocument } from "./lesson-document";
import { validateLessonDocument } from "./lesson-document";
import { validateLessonDraft } from "./lesson-draft-validation";

type AiLessonPanelProps = {
  open: boolean;
  document: LessonDocument;
  onClose: () => void;
  onImport: (document: LessonDocument) => void;
  onSaveBrief: (brief: LessonBrief) => void;
};

type PanelTab = "brief" | "json";

export function AiLessonPanel({ open, document, onClose, onImport, onSaveBrief }: AiLessonPanelProps) {
  const [tab, setTab] = useState<PanelTab>("brief");
  const [draft, setDraft] = useState(() => JSON.stringify(document, null, 2));
  const [sourceTitle, setSourceTitle] = useState(document.brief.sourceTitle);
  const [sourceSummary, setSourceSummary] = useState(document.brief.sourceSummary);
  const [audience, setAudience] = useState(document.brief.audience);
  const [outcomes, setOutcomes] = useState(document.brief.outcomes.join("\n"));
  const [duration, setDuration] = useState(String(document.brief.durationMinutes));
  const [inclusions, setInclusions] = useState(document.brief.inclusions.join("\n"));
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");


  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose, open]);

  if (!open) return null;

  const saveBrief = () => {
    const brief: LessonBrief = {
      sourceTitle: sourceTitle.trim(),
      sourceSummary: sourceSummary.trim(),
      audience: audience.trim(),
      outcomes: outcomes.split("\n").map((item) => item.trim()).filter(Boolean),
      durationMinutes: Number(duration),
      inclusions: inclusions.split("\n").map((item) => item.trim()).filter(Boolean),
    };
    const candidate = { ...document, brief };
    const draftResult = validateLessonDraft(candidate);
    const readiness = validateLessonDocument(candidate);
    const briefErrors = readiness.ok ? [] : readiness.errors.filter((error) => error.startsWith("brief."));
    if (!draftResult.ok || briefErrors.length > 0) {
      setErrors(draftResult.ok ? briefErrors : draftResult.errors);
      setNotice("");
      return;
    }
    onSaveBrief(brief);
    setDraft(JSON.stringify(draftResult.document, null, 2));
    setErrors([]);
    setNotice("Controlled brief saved. It is ready to be supplied to the lesson generator.");
  };

  const importJson = () => {
    setNotice("");
    let parsed: unknown;
    try { parsed = JSON.parse(draft); }
    catch (error) {
      setErrors([`The JSON could not be read: ${error instanceof Error ? error.message : "invalid syntax"}`]);
      return;
    }
    const result = validateLessonDraft(parsed);
    if (!result.ok) { setErrors(result.errors); return; }
    setErrors([]);
    setNotice("Validated as a recoverable draft. Complete any Needs review items before publishing.");
    onImport(result.document);
  };

  return <div className="ai-panel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ai-panel" role="dialog" aria-modal="true" aria-labelledby="ai-panel-title">
      <header className="ai-panel-head">
        <div><span className="ai-spark" aria-hidden="true">{"\u2726"}</span><span><small>CONTROLLED AUTHORING</small><strong id="ai-panel-title">AI lesson workspace</strong></span></div>
        <button onClick={onClose} aria-label="Close AI lesson workspace">{"\u00d7"}</button>
      </header>
      <div className="ai-workflow" aria-label="Authoring workflow"><span className="active"><b>1</b> Curated brief</span><i>{"\u2192"}</i><span><b>2</b> Schema output</span><i>{"\u2192"}</i><span><b>3</b> Human review</span></div>
      <div className="ai-panel-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "brief"} className={tab === "brief" ? "active" : ""} onClick={() => { setTab("brief"); setErrors([]); setNotice(""); }}>Authoring brief</button>
        <button role="tab" aria-selected={tab === "json"} className={tab === "json" ? "active" : ""} onClick={() => { setTab("json"); setErrors([]); setNotice(""); }}>Lesson JSON</button>
      </div>
      {tab === "brief" ? <div className="ai-panel-grid brief-grid">
        <div className="ai-fields">
          <div className="ai-intro"><strong>No blank-canvas prompting</strong><p>The generator receives only this curated source, your lesson outcomes, timing, and required inclusions.</p></div>
          <label>Source title<input value={sourceTitle} onChange={(event) => setSourceTitle(event.target.value)} /></label>
          <label>Provided content or source summary<textarea rows={6} value={sourceSummary} onChange={(event) => setSourceSummary(event.target.value)} /></label>
          <label>Audience and prior knowledge<textarea rows={3} value={audience} onChange={(event) => setAudience(event.target.value)} /></label>
          <div className="ai-field-row"><label>Lesson length<input type="number" min="1" max="240" value={duration} onChange={(event) => setDuration(event.target.value)} /><small>minutes</small></label><label>Schema version<input value={document.schemaVersion} disabled /></label></div>
          <label>Learning outcomes <small>One per line</small><textarea rows={4} value={outcomes} onChange={(event) => setOutcomes(event.target.value)} /></label>
          <label>Required inclusions <small>One per line</small><textarea rows={4} value={inclusions} onChange={(event) => setInclusions(event.target.value)} /></label>
        </div>
        <aside className="ai-guardrails">
          <span className="field-label">GENERATION GUARDRAILS</span>
          <ul><li><b>Curated input only</b><small>Source material is required and cannot be empty.</small></li><li><b>Registered blocks</b><small>AI can compose only capabilities Blockwise supports.</small></li><li><b>Structured placeholders</b><small>Images and video carry purpose, accessibility, and format requirements.</small></li><li><b>Deterministic checks</b><small>Mathematics answers remain explicit data, not live AI grading.</small></li><li><b>Human review</b><small>Valid output is imported as a draft, never auto-published.</small></li></ul>
          <div className="ai-brief-summary"><span>Current brief</span><strong>{document.brief.durationMinutes} min {"\u00b7"} {document.brief.outcomes.length} outcomes</strong><small>{document.blocks.length} blocks {"\u00b7"} {document.assets.length} asset intents</small></div>
        </aside>
      </div> : <div className="ai-panel-grid json-grid">
        <div className="json-editor-wrap"><div className="json-editor-head"><span><strong>Validated lesson document</strong><small>Paste generated Blockwise JSON here</small></span><button onClick={() => setDraft(JSON.stringify(document, null, 2))}>Reset to current</button></div><textarea className="json-editor" spellCheck={false} value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Lesson JSON" /></div>
        <aside className="ai-guardrails json-help"><span className="field-label">IMPORT CHECKS</span><p>Blockwise rejects unsafe or incompatible structure before it changes your lesson. Incomplete authored content stays recoverable and is marked Needs review.</p><ul><li><b>Schema compatibility</b><small>Known earlier versions migrate without losing their supported reviewed answer models.</small></li><li><b>Block integrity</b><small>Unique IDs, supported types, and compatible answer fields.</small></li><li><b>Asset integrity</b><small>Valid references and secure HTTPS sources.</small></li><li><b>Safe embeds</b><small>Code is display-only until a sandbox is connected.</small></li></ul></aside>
      </div>}
      {(errors.length > 0 || notice) && <div className={errors.length ? "ai-result error" : "ai-result success"} role="status">{errors.length ? <><strong>Fix {errors.length} issue{errors.length === 1 ? "" : "s"} before continuing</strong><ul>{errors.slice(0, 8).map((error) => <li key={error}>{error}</li>)}</ul>{errors.length > 8 && <small>And {errors.length - 8} more issues.</small>}</> : <strong>{notice}</strong>}</div>}
      <footer className="ai-panel-footer"><span>Generation connection comes next; this release establishes the safe contract and import gate.</span><div><button className="ai-cancel" onClick={onClose}>Cancel</button><button className="ai-primary" onClick={tab === "brief" ? saveBrief : importJson}>{tab === "brief" ? "Save controlled brief" : "Validate & import"}</button></div></footer>
    </section>
  </div>;
}
