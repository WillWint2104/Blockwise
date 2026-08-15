"use client";

/* eslint-disable @next/next/no-img-element -- authored images may be embedded data URLs and must remain portable. */

import type { MouseEvent } from "react";
import { ImageAttachmentControl } from "./image-attachment-control";
import { normalizeOptionalImageSource } from "./image-source";
import {
  HERO_COVER_FOCAL_POSITIONS,
  resolveLessonHeroPresentation,
  type LessonBrief,
  type LessonCompletionSection,
  type LessonOutcomesImage,
  type LessonOutcomesSection,
  type LessonSyllabusLink,
  type LessonTitleSection,
  type LessonTransitionSection,
  type SectionPagingMode,
} from "./lesson-document";
import { normalizeOptionalHttpsUrl, type PreparedImageUpload } from "./media-authoring";

type SectionMode = "build" | "preview";

type IndexedOutcome = {
  index: number;
  text: string;
};

function selectSectionFromSurface(
  event: MouseEvent<HTMLElement>,
  onSelect: () => void,
) {
  const target = event.target;
  if (target instanceof Element && target.closest("button, a, input, textarea, select, [contenteditable='true']")) return;
  onSelect();
}

function safeCover(section: LessonTitleSection) {
  const cover = section.presentation.cover;
  if (!cover) return undefined;
  const source = normalizeOptionalImageSource(cover.url);
  if (!source.ok || !source.url || !HERO_COVER_FOCAL_POSITIONS.includes(cover.focalPosition)) return undefined;
  return { ...cover, url: source.url };
}

function safeOutcomesImage(image: LessonOutcomesImage | undefined, allowMissingAlt: boolean) {
  if (!image) return undefined;
  const source = normalizeOptionalImageSource(image.url);
  if (!source.ok || !source.url || (!allowMissingAlt && !image.altText.trim())) return undefined;
  return { ...image, url: source.url };
}

function safeSyllabusLink(
  links: LessonSyllabusLink[] | undefined,
  outcomeIndex: number,
) {
  const link = links?.find((candidate) => candidate.outcomeIndex === outcomeIndex);
  if (!link?.label.trim()) return undefined;
  const source = normalizeOptionalHttpsUrl(link.url);
  if (!source.ok || !source.url) return undefined;
  return { ...link, label: link.label.trim(), url: source.url };
}

function chunkOutcomes(
  outcomes: string[],
  mode: SectionPagingMode,
  itemsPerPage: number,
): IndexedOutcome[][] {
  const indexed = outcomes.map((text, index) => ({ index, text }));
  if (mode === "scroll") return [indexed];
  const size = mode === "single" ? 1 : Math.max(1, itemsPerPage);
  const chunks: IndexedOutcome[][] = [];
  for (let index = 0; index < indexed.length; index += size) {
    chunks.push(indexed.slice(index, index + size));
  }
  return chunks.length ? chunks : [[]];
}

export function LessonTitleSectionPage({
  section,
  lessonTitle,
  brief,
  mode,
  selected,
  sectionDomId,
  headingId,
  onSelect,
  onAttachImage,
  onRemoveImage,
}: {
  section: LessonTitleSection;
  lessonTitle: string;
  brief: LessonBrief;
  mode: SectionMode;
  selected: boolean;
  sectionDomId: string;
  headingId: string;
  onSelect: () => void;
  onAttachImage?: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveImage?: () => void;
}) {
  const cover = safeCover(section);
  const treatment = resolveLessonHeroPresentation(section.presentation, cover);
  const firstOutcome = brief.outcomes[0];
  const outcomeLabel = brief.outcomes.length === 1 ? "learning outcome" : "learning outcomes";
  const isBuild = mode === "build";

  return <section
    id={sectionDomId}
    className={"lesson-section-page lesson-hero-page" + (cover ? " has-cover" : "") + " cover-overlay-" + treatment.overlay + (isBuild && selected ? " selected" : "")}
    data-section-id={section.id}
    data-section-type="title"
    data-section-selected={isBuild ? (selected ? "true" : "false") : undefined}
    aria-labelledby={headingId}
    onClick={isBuild ? (event) => selectSectionFromSurface(event, onSelect) : undefined}
  >
    {isBuild && <button type="button" className="section-select-handle section-select-handle-on-dark" aria-pressed={selected} onClick={onSelect}>Title settings</button>}
    {cover && <img className={"lesson-hero-cover cover-position-" + cover.focalPosition} src={cover.url} alt="" aria-hidden="true" decoding="async" referrerPolicy="no-referrer" />}
    {cover && treatment.overlay !== "off" && <span className={"lesson-hero-cover-scrim cover-overlay-" + treatment.overlay} aria-hidden="true" />}
    {treatment.showPattern && <span className="lesson-hero-pattern" aria-hidden="true" />}
    <div className="lesson-hero-topline"><span>Blockwise lesson</span><span aria-hidden="true" /></div>
    <div className="lesson-hero-copy">
      <p className="lesson-section-kicker">Explore the idea</p>
      <h1 id={headingId} tabIndex={-1}>{section.title.trim() || lessonTitle}</h1>
      {firstOutcome && <p className="lesson-hero-lede">By the end of this lesson, you&apos;ll be able to {firstOutcome.charAt(0).toLowerCase()}{firstOutcome.slice(1)}</p>}
    </div>
    {isBuild && selected && onAttachImage && <ImageAttachmentControl
      compact
      label="Add a cover image"
      description="Drop a PNG, JPEG or WebP here, or choose a file."
      currentSource={cover?.url}
      currentFileName={cover?.fileName}
      onAttach={onAttachImage}
      onRemove={cover ? onRemoveImage : undefined}
    />}
    <dl className="lesson-hero-meta" aria-label="Lesson details">
      <div><dt>Learning time</dt><dd>{brief.durationMinutes} minutes</dd></div>
      <div><dt>Your direction</dt><dd>{brief.outcomes.length} {outcomeLabel}</dd></div>
    </dl>
    {treatment.showMotif && <div className="lesson-hero-mark" aria-hidden="true"><span /><i /></div>}
  </section>;
}

export function LessonOutcomesSectionPage({
  section,
  brief,
  mode,
  selected,
  sectionDomId,
  headingId,
  activePage,
  onPageChange,
  onSelect,
}: {
  section: LessonOutcomesSection;
  brief: LessonBrief;
  mode: SectionMode;
  selected: boolean;
  sectionDomId: string;
  headingId: string;
  activePage: number;
  onPageChange: (page: number) => void;
  onSelect: () => void;
}) {
  const isBuild = mode === "build";
  const presentation = section.presentation;
  const outcomesImage = safeOutcomesImage(presentation.image, isBuild);
  const chunks = chunkOutcomes(brief.outcomes, presentation.mode, presentation.itemsPerPage);
  const currentPage = Math.max(0, Math.min(activePage, chunks.length - 1));
  const stopBuildLinkSelection = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isBuild) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return <section
    id={sectionDomId}
    className={"lesson-section-page lesson-outcomes-page outcomes-image-" + (outcomesImage?.placement ?? "none") + (isBuild && selected ? " selected" : "")}
    data-section-id={section.id}
    data-section-type="outcomes"
    data-section-selected={isBuild ? (selected ? "true" : "false") : undefined}
    aria-labelledby={headingId}
    onClick={isBuild ? (event) => selectSectionFromSurface(event, onSelect) : undefined}
  >
    {isBuild && <button type="button" className="section-select-handle" aria-pressed={selected} onClick={onSelect}>Outcome settings</button>}
    {outcomesImage?.placement === "background" && <>
      <img className="lesson-outcomes-background-image" src={outcomesImage.url} alt={outcomesImage.altText} decoding="async" referrerPolicy="no-referrer" />
      <span className="lesson-outcomes-background-scrim" aria-hidden="true" />
    </>}
    {isBuild && outcomesImage?.placement === "background" && !outcomesImage.altText.trim() && <p className="lesson-outcomes-image-warning">Add alternative text before publishing.</p>}
    <div className="lesson-outcomes-layout">
      {outcomesImage && outcomesImage.placement !== "background" && <figure className="lesson-outcomes-image">
        <img src={outcomesImage.url} alt={outcomesImage.altText} decoding="async" referrerPolicy="no-referrer" />
        {isBuild && !outcomesImage.altText.trim() && <figcaption>Add alternative text before publishing.</figcaption>}
      </figure>}
      <div className="lesson-outcomes-body">
        <header className="lesson-outcomes-header">
          <div><p className="lesson-section-kicker">Your learning direction</p><h2 id={headingId} tabIndex={-1}>{section.title}</h2></div>
          <span className="lesson-outcomes-count" aria-hidden="true">{String(brief.outcomes.length).padStart(2, "0")}</span>
        </header>
        <div className="lesson-outcomes-chunks" aria-live={!isBuild && presentation.mode !== "scroll" ? "polite" : undefined}>
          {chunks.map((chunk, chunkIndex) => <section
            className="lesson-outcomes-chunk"
            data-chunk-index={chunkIndex}
            hidden={!isBuild && presentation.mode !== "scroll" && chunkIndex !== currentPage}
            key={chunkIndex}
          >
            {isBuild && presentation.mode !== "scroll" && <div className="section-chunk-boundary" aria-label={"Learner page " + (chunkIndex + 1)}><span>Page {chunkIndex + 1}</span><i /></div>}
            <ol className="lesson-outcomes-list">
              {chunk.map((outcome) => {
                const syllabusLink = safeSyllabusLink(presentation.syllabusLinks, outcome.index);
                return <li key={outcome.index}>
                  <span aria-hidden="true">{String(outcome.index + 1).padStart(2, "0")}</span>
                  <div><p>{outcome.text}</p>{syllabusLink && <a href={syllabusLink.url} target="_blank" rel="noopener noreferrer" onClick={stopBuildLinkSelection}>{syllabusLink.label}<span className="new-tab-cue"> (opens in a new tab)</span></a>}</div>
                </li>;
              })}
            </ol>
          </section>)}
        </div>
        {!isBuild && presentation.mode !== "scroll" && chunks.length > 1 && <nav className="section-pager" aria-label={`${section.title} pages`}>
          <button type="button" disabled={currentPage === 0} onClick={() => onPageChange(currentPage - 1)}>Previous</button>
          <span>Page {currentPage + 1} of {chunks.length}</span>
          <button type="button" disabled={currentPage === chunks.length - 1} onClick={() => onPageChange(currentPage + 1)}>Next</button>
        </nav>}
        <p className="lesson-outcomes-note">Keep these goals in mind as you move through the explanations, examples and checks.</p>
      </div>
    </div>
  </section>;
}

export function LessonDesignedSectionPage({
  section,
  mode,
  selected,
  sectionDomId,
  headingId,
  onSelect,
}: {
  section: LessonTransitionSection | LessonCompletionSection;
  mode: SectionMode;
  selected: boolean;
  sectionDomId: string;
  headingId: string;
  onSelect: () => void;
}) {
  const isBuild = mode === "build";
  return <section
    id={sectionDomId}
    className={`lesson-section-page lesson-designed-page lesson-${section.type}-page${isBuild && selected ? " selected" : ""}`}
    data-section-id={section.id}
    data-section-type={section.type}
    data-section-selected={isBuild ? (selected ? "true" : "false") : undefined}
    aria-labelledby={headingId}
    onClick={isBuild ? (event) => selectSectionFromSurface(event, onSelect) : undefined}
  >
    {isBuild && <button type="button" className="section-select-handle" aria-pressed={selected} onClick={onSelect}>Section settings</button>}
    <div className="lesson-designed-copy">
      <p className="lesson-section-kicker">{section.type === "completion" ? "Lesson complete" : "Next chapter"}</p>
      <h2 id={headingId} tabIndex={-1}>{section.title}</h2>
      <p>{section.body}</p>
    </div>
    <span className="lesson-designed-mark" aria-hidden="true" />
  </section>;
}
