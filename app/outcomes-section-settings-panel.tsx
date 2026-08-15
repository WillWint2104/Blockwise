"use client";

import { useState } from "react";
import { ImageAttachmentControl } from "./image-attachment-control";
import type { LessonOutcomesPresentation, LessonOutcomesSection } from "./lesson-document";
import { normalizeOptionalHttpsUrl, type PreparedImageUpload } from "./media-authoring";

type OutcomeLink = NonNullable<LessonOutcomesPresentation["syllabusLinks"]>[number];
type OutcomeImagePlacement = NonNullable<LessonOutcomesPresentation["image"]>["placement"];

const MODE_OPTIONS = [
  { value: "scroll", label: "Scroll", detail: "Show every outcome together." },
  { value: "chunked", label: "Chunked", detail: "Group outcomes into short pages." },
  { value: "single", label: "Single", detail: "Show one outcome at a time." },
] as const satisfies ReadonlyArray<{
  value: LessonOutcomesPresentation["mode"];
  label: string;
  detail: string;
}>;

const PLACEMENT_OPTIONS = [
  { value: "top", label: "Top banner" },
  { value: "left", label: "Image left" },
  { value: "right", label: "Image right" },
  { value: "background", label: "Background" },
] as const satisfies ReadonlyArray<{ value: OutcomeImagePlacement; label: string }>;

function resolvePresentation(value?: LessonOutcomesPresentation): LessonOutcomesPresentation {
  return {
    mode: value?.mode ?? "scroll",
    itemsPerPage: value?.itemsPerPage ?? 3,
    image: value?.image,
    syllabusLinks: value?.syllabusLinks ?? [],
  };
}

export function removeOutcomeAndReindexLinks(
  outcomes: string[],
  presentation: LessonOutcomesPresentation,
  outcomeIndex: number,
): { outcomes: string[]; presentation: LessonOutcomesPresentation } {
  if (outcomes.length <= 1 || outcomeIndex < 0 || outcomeIndex >= outcomes.length) {
    return { outcomes, presentation };
  }
  return {
    outcomes: outcomes.filter((_, index) => index !== outcomeIndex),
    presentation: {
      ...presentation,
      syllabusLinks: (presentation.syllabusLinks ?? [])
        .filter((link) => link.outcomeIndex !== outcomeIndex)
        .map((link) => ({
          ...link,
          outcomeIndex: link.outcomeIndex > outcomeIndex
            ? link.outcomeIndex - 1
            : link.outcomeIndex,
        })),
    },
  };
}

function OutcomeLinkEditor({
  outcomeIndex,
  link,
  onCommit,
}: {
  outcomeIndex: number;
  link: OutcomeLink;
  onCommit: (link?: OutcomeLink) => void;
}) {
  const [label, setLabel] = useState(link.label);
  const [url, setUrl] = useState(link.url);
  const [error, setError] = useState("");

  const commit = () => {
    if (!label.trim() && !url.trim()) {
      setError("");
      onCommit();
      return;
    }
    if (!label.trim()) {
      setError("Add a button label.");
      return;
    }
    const normalized = normalizeOptionalHttpsUrl(url);
    if (!normalized.ok || !normalized.url) {
      setError(normalized.ok ? "Add a complete HTTPS syllabus URL." : normalized.error);
      return;
    }
    setError("");
    setUrl(normalized.url);
    onCommit({ outcomeIndex, label: label.trim(), url: normalized.url });
  };

  return <div className="outcome-link-editor">
    <label className="section-setting-field">
      <span>Button label</span>
      <input
        value={label}
        placeholder="View syllabus"
        onChange={(event) => { setLabel(event.target.value); setError(""); }}
      />
    </label>
    <label className="section-setting-field">
      <span>Syllabus URL</span>
      <input
        type="url"
        inputMode="url"
        value={url}
        placeholder="https://..."
        aria-invalid={Boolean(error) || undefined}
        onChange={(event) => { setUrl(event.target.value); setError(""); }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          commit();
        }}
      />
    </label>
    {error && <p className="section-field-error" role="alert">{error}</p>}
    <div className="outcome-link-actions">
      <button type="button" onClick={commit}>{link.url ? "Update link" : "Add link"}</button>
      {link.url && <button type="button" className="remove" onClick={() => { setLabel(""); setUrl(""); setError(""); onCommit(); }}>Remove link</button>}
    </div>
  </div>;
}

export type OutcomesSectionInspectorProps = {
  /** Canonical schema 1.2 section. When supplied, it takes precedence over `presentation`. */
  section?: LessonOutcomesSection;
  onSectionChange?: (section: LessonOutcomesSection) => void;
  outcomes: string[];
  presentation?: LessonOutcomesPresentation;
  onOutcomesChange: (outcomes: string[]) => void;
  onOutcomeStructureChange: (outcomes: string[], presentation: LessonOutcomesPresentation) => void;
  onPresentationChange?: (presentation: LessonOutcomesPresentation) => void;
  onAttachImage: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveImage: () => void;
  onClose: () => void;
};

export function updateOutcomesSectionPresentation(
  section: LessonOutcomesSection,
  patch: Partial<LessonOutcomesPresentation>,
): LessonOutcomesSection {
  return {
    ...section,
    presentation: {
      ...section.presentation,
      ...patch,
      variant: section.presentation.variant,
    },
  };
}

export function OutcomesSectionInspector({
  section,
  onSectionChange,
  outcomes,
  presentation: presentationValue,
  onOutcomesChange,
  onOutcomeStructureChange,
  onPresentationChange,
  onAttachImage,
  onRemoveImage,
  onClose,
}: OutcomesSectionInspectorProps) {
  const presentation = resolvePresentation(section?.presentation ?? presentationValue);
  const links = presentation.syllabusLinks ?? [];
  const effectivePageSize = presentation.mode === "single"
    ? 1
    : presentation.mode === "scroll"
      ? Math.max(1, outcomes.length)
      : Math.max(1, presentation.itemsPerPage);
  const pageCount = Math.max(1, Math.ceil(outcomes.length / effectivePageSize));

  const updatePresentation = (patch: Partial<LessonOutcomesPresentation>) => {
    if (section && onSectionChange) {
      onSectionChange(updateOutcomesSectionPresentation(section, patch));
      return;
    }
    onPresentationChange?.({ ...presentation, ...patch });
  };

  const linkForOutcome = (outcomeIndex: number): OutcomeLink => links.find(
    (link) => link.outcomeIndex === outcomeIndex,
  ) ?? { outcomeIndex, label: "", url: "" };

  const updateLink = (outcomeIndex: number, nextLink?: OutcomeLink) => {
    const nextLinks = links.filter((link) => link.outcomeIndex !== outcomeIndex);
    if (nextLink) nextLinks.push(nextLink);
    nextLinks.sort((left, right) => left.outcomeIndex - right.outcomeIndex);
    updatePresentation({ syllabusLinks: nextLinks });
  };

  const removeOutcome = (outcomeIndex: number) => {
    const next = removeOutcomeAndReindexLinks(outcomes, section?.presentation ?? presentation, outcomeIndex);
    if (next.outcomes === outcomes) return;
    onOutcomeStructureChange(next.outcomes, next.presentation);
  };

  return <aside className="inspector section-inspector outcomes-section-inspector" aria-label="Learning outcomes settings">
    <div className="panel-head">
      <div><span className="eyebrow">SECTION SETTINGS</span><strong>Learning outcomes</strong></div>
      <button type="button" onClick={onClose} aria-label="Close learning outcomes settings">x</button>
    </div>
    <div className="panel-body section-inspector-body">
      {section && <section className="section-setting-group section-copy-setting-group" aria-labelledby={`outcomes-copy-${section.id}`}>
        <div className="section-setting-heading">
          <span><strong id={`outcomes-copy-${section.id}`}>Section copy</strong><small>Set the learner-facing heading for this page.</small></span>
        </div>
        <label className="section-setting-field">
          <span>Section title</span>
          <input
            value={section.title}
            onChange={(event) => onSectionChange?.({ ...section, title: event.target.value })}
          />
        </label>
      </section>}

      <section className="section-setting-group" aria-labelledby="outcomes-pacing-heading">
        <div className="section-setting-heading">
          <span><strong id="outcomes-pacing-heading">Pacing</strong><small>{outcomes.length} outcomes · {pageCount} {pageCount === 1 ? "page" : "pages"}</small></span>
        </div>
        <div className="section-mode-options">
          {MODE_OPTIONS.map((option) => <label key={option.value} className={presentation.mode === option.value ? "active" : ""}>
            <input
              type="radio"
              name="outcomes-section-mode"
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
          <span>Items per page</span>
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
          <small>Two to four outcomes per page usually scans best.</small>
        </label>
      </section>

      <section className="section-setting-group" aria-labelledby="outcomes-image-heading">
        <div className="section-setting-heading">
          <span><strong id="outcomes-image-heading">Section image</strong><small>Optional visual context</small></span>
        </div>
        <ImageAttachmentControl
          label="Attach an outcomes image"
          currentSource={presentation.image?.url}
          currentFileName={presentation.image?.fileName}
          onAttach={onAttachImage}
          onRemove={presentation.image ? onRemoveImage : undefined}
        />
        <label className="section-setting-field">
          <span>Image placement</span>
          <select
            value={presentation.image?.placement ?? "right"}
            disabled={!presentation.image}
            onChange={(event) => presentation.image && updatePresentation({
              image: {
                ...presentation.image,
                placement: event.target.value as OutcomeImagePlacement,
              },
            })}
          >
            {PLACEMENT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="section-setting-field">
          <span>Alternative text</span>
          <textarea
            rows={3}
            value={presentation.image?.altText ?? ""}
            disabled={!presentation.image}
            placeholder="Describe the learning information shown"
            onChange={(event) => presentation.image && updatePresentation({
              image: { ...presentation.image, altText: event.target.value },
            })}
          />
          <small>Required when an image is attached, including background placement.</small>
        </label>
      </section>

      <section className="section-setting-group outcome-editor-group" aria-labelledby="outcome-content-heading">
        <div className="section-setting-heading">
          <span><strong id="outcome-content-heading">Outcomes and links</strong><small>Edit the promise and optional syllabus destination.</small></span>
        </div>
        {outcomes.map((outcome, outcomeIndex) => {
          const link = linkForOutcome(outcomeIndex);
          return <article className="outcome-editor-card" key={outcomeIndex}>
            <div className="outcome-editor-card-head">
              <strong>Outcome {outcomeIndex + 1}</strong>
              <button
                type="button"
                onClick={() => removeOutcome(outcomeIndex)}
                disabled={outcomes.length <= 1}
                aria-label={"Remove outcome " + (outcomeIndex + 1)}
              >Remove</button>
            </div>
            <label className="section-setting-field">
              <span>Outcome text</span>
              <textarea
                rows={3}
                value={outcome}
                onChange={(event) => onOutcomesChange(
                  outcomes.map((item, index) => index === outcomeIndex ? event.target.value : item),
                )}
              />
            </label>
            <OutcomeLinkEditor
              key={outcomeIndex + ":" + link.label + ":" + link.url}
              outcomeIndex={outcomeIndex}
              link={link}
              onCommit={(nextLink) => updateLink(outcomeIndex, nextLink)}
            />
          </article>;
        })}
        <button
          type="button"
          className="section-add-item"
          onClick={() => onOutcomesChange([...outcomes, "New learning outcome"])}
        >+ Add outcome</button>
      </section>
    </div>
  </aside>;
}
