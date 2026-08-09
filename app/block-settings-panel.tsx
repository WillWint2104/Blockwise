"use client";

import { useState } from "react";
import type {
  AssetIntent,
  CodeBlock,
  IframeBlock,
  LessonBlock,
  QuestionBlock,
} from "./lesson-document";
import { ButtonSettings } from "./button-settings-panel";
import { ImageAttachmentControl } from "./image-attachment-control";
import { isEmbeddedImageSource } from "./image-source";
import { applyAssetSource, normalizeOptionalHttpsUrl, type PreparedImageUpload } from "./media-authoring";
import { parseNumericResponse } from "./question-engine";
import {
  QUESTION_TYPE_OPTIONS,
  addQuestionOption,
  changeQuestionType,
  questionIsReviewable,
  removeQuestionOption,
  updateQuestionOption,
} from "./question-authoring";

function countWords(value: string): number {
  return value.trim().match(/\S+/g)?.length ?? 0;
}
function DraftNumberField({
  label,
  value,
  help,
  onCommit,
}: {
  label: string;
  value: number | null;
  help?: string;
  onCommit: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  const [invalid, setInvalid] = useState(false);
  const commit = () => {
    if (!draft.trim()) { setInvalid(false); onCommit(null); return; }
    const parsed = parseNumericResponse(draft);
    if (parsed === null) { setInvalid(true); return; }
    setInvalid(false);
    onCommit(parsed);
  };
  return <label className="question-field">
    <span>{label}</span>
    <input
      value={draft}
      inputMode="decimal"
      onChange={(event) => { setDraft(event.target.value); setInvalid(false); }}
      onBlur={commit}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
      aria-invalid={invalid || undefined}
      placeholder="Not set"
    />
    {help && <small>{help}</small>}
    {invalid && <small className="field-error">Use a number or simple fraction.</small>}
  </label>;
}

function DraftNumberListField({ values, onCommit }: { values: number[]; onCommit: (values: number[]) => void }) {
  const [draft, setDraft] = useState(values.join(", "));
  const [invalid, setInvalid] = useState(false);
  const commit = () => {
    const entries = draft.split(",").map((entry) => entry.trim()).filter(Boolean);
    const parsed = entries.map(parseNumericResponse);
    if (parsed.some((value) => value === null)) { setInvalid(true); return; }
    setInvalid(false);
    onCommit(parsed as number[]);
  };
  return <label className="question-field">
    <span>Also accept</span>
    <input
      value={draft}
      onChange={(event) => { setDraft(event.target.value); setInvalid(false); }}
      onBlur={commit}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
      aria-invalid={invalid || undefined}
      placeholder="Optional, comma separated"
    />
    <small>Alternative equivalent values, separated by commas.</small>
    {invalid && <small className="field-error">Every entry must be a number or simple fraction.</small>}
  </label>;
}

function DraftHttpsField({
  label,
  value,
  help,
  onCommit,
}: {
  label: string;
  value?: string;
  help?: string;
  onCommit: (url?: string) => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [error, setError] = useState("");
  const commit = () => {
    const result = normalizeOptionalHttpsUrl(draft);
    if (!result.ok) { setError(result.error); return; }
    setError("");
    onCommit(result.url);
  };

  return <div className="block-setting-field">
    <span>{label}</span>
    <div className="source-commit-row">
      <input
        value={draft}
        type="url"
        inputMode="url"
        placeholder="https://…"
        aria-label={label}
        aria-invalid={Boolean(error) || undefined}
        onChange={(event) => { setDraft(event.target.value); setError(""); }}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } }}
      />
      <button type="button" onClick={commit}>Apply</button>
    </div>
    {help && <small>{help}</small>}
    {error && <small className="setting-error">{error}</small>}
  </div>;
}

type MediaAssetBlock = Extract<LessonBlock, { kind: "image" | "video" }>;

function MediaAssetSettings({
  block,
  asset,
  onUpdate,
  onUpdateAsset,
  onAttachImage,
  onRemoveImage,
}: {
  block: MediaAssetBlock;
  asset?: AssetIntent;
  onUpdate: (block: LessonBlock, historyGroup?: string) => void;
  onUpdateAsset: (asset: AssetIntent, historyGroup?: string) => void;
  onAttachImage: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveImage: () => void;
}) {
  if (!asset) {
    return <div className="inspector-note"><span>!</span><div><strong>Asset link missing</strong><small>Add this block again to repair its media reference.</small></div></div>;
  }

  return <section className="block-specific-settings" aria-label={`${block.kind} settings`}>
    <div className="block-specific-settings-head">
      <span>
        <strong>{block.kind === "image" ? "Image source" : "Video source"}</strong>
        <small>{block.kind === "image" ? "Upload, drop or link an image for this location." : "Hosted HTTPS media for this lesson block."}</small>
      </span>
      <span className={`asset-state ${asset.status}`}>{asset.status === "ready" ? "Source added" : "Placeholder"}</span>
    </div>
    {block.kind === "image" && <ImageAttachmentControl
      label="Attach an image"
      currentSource={asset.url}
      currentFileName={asset.fileName}
      onAttach={onAttachImage}
      onRemove={onRemoveImage}
    />}
    <DraftHttpsField
      key={`${asset.id}:${isEmbeddedImageSource(asset.url) ? "embedded" : asset.url ?? "placeholder"}`}
      label="Source URL"
      value={isEmbeddedImageSource(asset.url) ? undefined : asset.url}
      help={block.kind === "video" ? "Use a direct video file. YouTube, Vimeo and activities belong in an Embed block." : "Optional alternative: paste a direct HTTPS image URL."}
      onCommit={(url) => {
        const result = applyAssetSource(asset, url ?? "");
        if (result.ok) onUpdateAsset(result.asset, "source");
      }}
    />
    {block.kind === "image" ? <label className="block-setting-field">
      <span>Alternative text</span>
      <textarea rows={4} value={asset.altTextDraft ?? ""} onChange={(event) => onUpdateAsset({ ...asset, altTextDraft: event.target.value }, "alt-text")} />
      <small>Describe the learning information in the image, not its decorative styling.</small>
    </label> : <>
      <label className="block-setting-field">
        <span>Visible caption</span>
        <input value={block.caption ?? ""} onChange={(event) => onUpdate({ ...block, caption: event.target.value }, "caption")} />
      </label>
      <label className="block-setting-field">
        <span>Transcript</span>
        <textarea rows={6} value={asset.transcript ?? ""} onChange={(event) => onUpdateAsset({ ...asset, transcript: event.target.value }, "transcript")} />
        <small>A real transcript is required before a hosted video is publication-ready.</small>
      </label>
    </>}
  </section>;
}

function IframeSettings({
  block,
  onUpdate,
}: {
  block: IframeBlock;
  onUpdate: (block: LessonBlock, historyGroup?: string) => void;
}) {
  return <section className="block-specific-settings" aria-label="Embed settings">
    <div className="block-specific-settings-head"><span><strong>Embedded activity</strong><small>Interactive in Preview; protected from accidental input while building.</small></span></div>
    <label className="block-setting-field">
      <span>Accessible title</span>
      <input value={block.accessibleTitle} onChange={(event) => onUpdate({ ...block, accessibleTitle: event.target.value }, "accessible-title")} />
      <small>Name the specific activity so screen-reader users know what will open.</small>
    </label>
    <DraftHttpsField
      key={`${block.id}:embed:${block.embedUrl ?? "placeholder"}`}
      label="Embed URL"
      value={block.embedUrl}
      help="Only complete HTTPS sources are committed to the lesson. Provider profiles will add stricter publishing rules later."
      onCommit={(embedUrl) => onUpdate({ ...block, embedUrl }, "embed-url")}
    />
    <DraftHttpsField
      key={`${block.id}:fallback:${block.fallbackUrl ?? "placeholder"}`}
      label="Fallback page"
      value={block.fallbackUrl}
      help="Optional ordinary page learners can open if the embedded activity is unavailable."
      onCommit={(fallbackUrl) => onUpdate({ ...block, fallbackUrl }, "fallback-url")}
    />
  </section>;
}

function CodeSettings({
  block,
  onUpdate,
}: {
  block: CodeBlock;
  onUpdate: (block: LessonBlock, historyGroup?: string) => void;
}) {
  return <section className="block-specific-settings code-settings" aria-label="Code settings">
    <div className="block-specific-settings-head"><span><strong>Display-only code</strong><small>Source is escaped and never executed.</small></span></div>
    <label className="block-setting-field">
      <span>Language label</span>
      <input value={block.language} onChange={(event) => onUpdate({ ...block, language: event.target.value, runnable: false }, "language")} />
    </label>
    <label className="block-setting-field">
      <span>Source</span>
      <textarea value={block.source} spellCheck={false} onChange={(event) => onUpdate({ ...block, source: event.target.value, runnable: false }, "source")} />
    </label>
  </section>;
}
function QuestionSettings({
  block,
  onUpdate,
}: {
  block: QuestionBlock;
  onUpdate: (block: QuestionBlock, historyGroup?: string) => void;
}) {
  const typeOption = QUESTION_TYPE_OPTIONS.find((option) => option.value === block.questionType)!;
  const reviewable = questionIsReviewable(block);
  const updateFeedback = (field: "correctFeedback" | "incorrectFeedback", value: string) => {
    onUpdate({ ...block, [field]: value, reviewStatus: "draft" }, field);
  };

  return <section className="question-settings" aria-label="Question settings">
    <div className="question-settings-head">
      <span className="field-label">ANSWER MODEL</span>
      <span className={`review-pill ${block.reviewStatus}`}>{block.reviewStatus}</span>
    </div>
    <label className="question-field">
      <span>Response type</span>
      <select
        value={block.questionType}
        onChange={(event) => onUpdate(changeQuestionType(block, event.target.value as QuestionBlock["questionType"]))}
      >
        {QUESTION_TYPE_OPTIONS.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
      </select>
      <small>{typeOption.detail}</small>
    </label>

    {block.questionType === "numeric" ? <>
      <div className="question-field-grid">
        <DraftNumberField
          key={`${block.id}-answer-${block.answer}`}
          label="Correct answer"
          value={block.answer}
          onCommit={(answer) => onUpdate({ ...block, answer, reviewStatus: "draft" }, "answer")}
        />
        <DraftNumberField
          key={`${block.id}-tolerance-${block.tolerance}`}
          label="Absolute tolerance"
          value={block.tolerance}
          help="0 requires an exact value."
          onCommit={(tolerance) => onUpdate({ ...block, tolerance, reviewStatus: "draft" }, "tolerance")}
        />
      </div>
      <DraftNumberListField
        key={`${block.id}-alternatives-${(block.alternativeAnswers ?? []).join("-")}`}
        values={block.alternativeAnswers ?? []}
        onCommit={(alternativeAnswers) => onUpdate({ ...block, alternativeAnswers, reviewStatus: "draft" }, "alternativeAnswers")}
      />
    </> : <div className="choice-authoring">
      <div className="choice-authoring-label"><span>Answer options</span><small>Choose the correct radio, then review.</small></div>
      {block.options.map((option, index) => <div className="choice-authoring-option" key={option.id}>
        <input
          type="radio"
          name={`${block.id}-correct-option`}
          checked={block.correctOptionId === option.id}
          onChange={() => onUpdate({ ...block, correctOptionId: option.id, reviewStatus: "draft" })}
          aria-label={`Mark option ${index + 1} correct`}
        />
        <div>
          <input
            value={option.label}
            onChange={(event) => onUpdate(updateQuestionOption(block, option.id, { label: event.target.value }), `option:${option.id}:label`)}
            aria-label={`Option ${index + 1} text`}
          />
          <input
            value={option.feedback ?? ""}
            onChange={(event) => onUpdate(updateQuestionOption(block, option.id, { feedback: event.target.value }), `option:${option.id}:feedback`)}
            placeholder="Targeted feedback (optional)"
            aria-label={`Option ${index + 1} targeted feedback`}
          />
        </div>
        <button
          type="button"
          onClick={() => onUpdate(removeQuestionOption(block, option.id))}
          disabled={block.options.length <= 2}
          aria-label={`Remove option ${index + 1}`}
        >x</button>
      </div>)}
      <button type="button" className="secondary-button" onClick={() => onUpdate(addQuestionOption(block))} disabled={block.options.length >= 8}>+ Add option</button>
    </div>}

    <label className="question-field"><span>Correct feedback</span><textarea rows={3} value={block.correctFeedback} onChange={(event) => updateFeedback("correctFeedback", event.target.value)} /></label>
    <label className="question-field"><span>Retry feedback</span><textarea rows={3} value={block.incorrectFeedback} onChange={(event) => updateFeedback("incorrectFeedback", event.target.value)} /></label>
    <button
      type="button"
      className={`review-question ${block.reviewStatus === "reviewed" ? "reviewed" : ""}`}
      disabled={!reviewable}
      aria-pressed={block.reviewStatus === "reviewed"}
      onClick={() => onUpdate({ ...block, reviewStatus: block.reviewStatus === "reviewed" ? "draft" : "reviewed" })}
    >
      {block.reviewStatus === "reviewed" ? "Reviewed - reopen answer settings" : "Mark answer and feedback reviewed"}
    </button>
    {!reviewable && <p className="question-review-help">Complete the answer, tolerance or choices, and both feedback fields before review.</p>}
  </section>;
}

export function BlockInspector({
  block,
  availableBlocks,
  asset,
  onUpdate,
  onUpdateAsset,
  onAttachImage,
  onRemoveImage,
  onClose,
}: {
  block?: LessonBlock;
  availableBlocks?: readonly LessonBlock[];
  asset?: AssetIntent;
  onUpdate: (block: LessonBlock, historyGroup?: string) => void;
  onUpdateAsset: (asset: AssetIntent, historyGroup?: string) => void;
  onAttachImage: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveImage: () => void;
  onClose: () => void;
}) {
  const focusEnabled = block?.interactions?.some((interaction) => interaction.action === "focus") ?? false;
  const textWordCount = block?.kind === "text" ? countWords(block.body) : 0;
  const updateCommonField = (field: "title" | "body", value: string) => {
    if (!block) return;
    const updated = block.kind === "question"
      ? { ...block, [field]: value, reviewStatus: "draft" as const }
      : { ...block, [field]: value };
    onUpdate(updated as LessonBlock, field);
  };

  return <aside className="inspector">
    <div className="panel-head"><div><span className="eyebrow">BLOCK SETTINGS</span><strong>{block?.kind ?? "Select a block"}</strong></div><button onClick={onClose} aria-label="Close block settings">x</button></div>
    {block && <div className="panel-body">
      <div className="block-contract-meta"><span>v{block.version}</span><strong>{block.variant}</strong>{block.locked && <em>Locked</em>}</div>
      {block.kind === "button" ? <ButtonSettings block={block} availableBlocks={availableBlocks} onUpdate={onUpdate} /> : <>
        <label>Heading<input value={block.title} onChange={(event) => updateCommonField("title", event.target.value)} /></label>
        <label>{block.kind === "question" ? "Question" : "Content"}<textarea rows={6} value={block.body} onChange={(event) => updateCommonField("body", event.target.value)} /></label>
        {block.kind === "text" && <p className={`text-reading-guidance${textWordCount > 300 ? " is-long" : ""}`}>
          <strong>{textWordCount} words</strong>
          <span>{textWordCount > 300 ? "This is a long reading block. Consider splitting it into another text block." : "A concise block is easier to scan and reuse."}</span>
        </p>}
      </>}

      {(block.kind === "image" || block.kind === "video") && <MediaAssetSettings block={block} asset={asset} onUpdate={onUpdate} onUpdateAsset={onUpdateAsset} onAttachImage={onAttachImage} onRemoveImage={onRemoveImage} />}
      {block.kind === "iframe" && <IframeSettings block={block} onUpdate={onUpdate} />}
      {block.kind === "code" && <CodeSettings block={block} onUpdate={onUpdate} />}
      {block.kind === "question" && <QuestionSettings block={block} onUpdate={onUpdate} />}

      {block.kind !== "button" && <>
        <div className="divider" /><span className="field-label">INTERACTIONS</span>
        {block.interactions?.length ? block.interactions.map((interaction) => <button className="interaction-card" key={interaction.id}><span>{interaction.action === "focus" ? "F" : "L"}</span><div><strong>On {interaction.trigger}</strong><small>{interaction.label}</small></div><i>&gt;</i></button>) : <div className="empty-interactions"><strong>No interaction yet</strong><small>Add a registered action without changing the block content.</small></div>}
        <button className="secondary-button">+ Add interaction</button>
        <div className="divider" />
        <label className="switch-row"><span><strong>Reading focus</strong><small>Dim surrounding content in learner preview</small></span><input type="checkbox" checked={focusEnabled} readOnly /></label>
      </>}
    </div>}
  </aside>;
}

