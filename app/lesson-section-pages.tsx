"use client";

import { useState, type MouseEvent } from "react";
import { ImageAttachmentControl } from "./image-attachment-control";
import {
  HERO_COVER_FOCAL_POSITIONS,
  resolveLessonHeroPresentation,
  resolveLessonOutcomesPresentation,
  type LessonBrief,
  type LessonHeroCover,
  type LessonHeroPresentation,
  type LessonOutcomesImage,
  type LessonOutcomesPresentation,
  type LessonSyllabusLink,
  type SectionPagingMode,
} from "./lesson-document";
import { normalizeOptionalImageSource } from "./image-source";
import { normalizeOptionalHttpsUrl, type PreparedImageUpload } from "./media-authoring";

export type SelectableLessonSection = "hero" | "outcomes" | "content";

type LessonSectionPagesProps = {
  title: string;
  brief: LessonBrief;
  heroCover?: LessonHeroCover;
  heroPresentation?: LessonHeroPresentation;
  outcomesPresentation?: LessonOutcomesPresentation;
  mode?: "build" | "preview";
  selectedSection?: SelectableLessonSection;
  onSelectSection?: (section: SelectableLessonSection) => void;
  heroSelected?: boolean;
  onSelectHero?: () => void;
  onAttachHeroImage?: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveHeroImage?: () => void;
};

type IndexedOutcome = {
  index: number;
  text: string;
};

function safeHeroCover(heroCover?: LessonHeroCover): LessonHeroCover | undefined {
  if (!heroCover) return undefined;
  const source = normalizeOptionalImageSource(heroCover.url);
  if (!source.ok || !source.url) return undefined;
  if (!HERO_COVER_FOCAL_POSITIONS.includes(heroCover.focalPosition)) return undefined;
  return { ...heroCover, url: source.url };
}

function safeOutcomesImage(
  image: LessonOutcomesImage | undefined,
  allowMissingAlt: boolean,
): LessonOutcomesImage | undefined {
  if (!image) return undefined;
  const source = normalizeOptionalImageSource(image.url);
  if (!source.ok || !source.url) return undefined;
  if (!allowMissingAlt && !image.altText.trim()) return undefined;
  return { ...image, url: source.url };
}

function safeSyllabusLink(
  links: LessonSyllabusLink[] | undefined,
  outcomeIndex: number,
): LessonSyllabusLink | undefined {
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

export function LessonSectionPages({
  title,
  brief,
  heroCover,
  heroPresentation,
  outcomesPresentation: outcomesPresentationValue,
  mode = "preview",
  selectedSection,
  onSelectSection,
  heroSelected = false,
  onSelectHero,
  onAttachHeroImage,
  onRemoveHeroImage,
}: LessonSectionPagesProps) {
  const [outcomesPage, setOutcomesPage] = useState(0);
  const outcomeLabel = brief.outcomes.length === 1 ? "learning outcome" : "learning outcomes";
  const firstOutcome = brief.outcomes[0];
  const cover = safeHeroCover(heroCover);
  const heroTreatment = resolveLessonHeroPresentation(heroPresentation, heroCover);
  const outcomesPresentation = resolveLessonOutcomesPresentation(outcomesPresentationValue);
  const isBuild = mode === "build";
  const heroIsSelected = selectedSection === "hero" || heroSelected;
  const outcomesIsSelected = selectedSection === "outcomes";
  const outcomesImage = safeOutcomesImage(outcomesPresentation.image, isBuild);
  const outcomeChunks = chunkOutcomes(
    brief.outcomes,
    outcomesPresentation.mode,
    outcomesPresentation.itemsPerPage,
  );
  const activeOutcomesPage = Math.min(outcomesPage, outcomeChunks.length - 1);
  const visibleOutcomeChunks = isBuild || outcomesPresentation.mode === "scroll"
    ? outcomeChunks
    : [outcomeChunks[activeOutcomesPage]];

  const selectSection = (section: SelectableLessonSection) => {
    if (onSelectSection) onSelectSection(section);
    else if (section === "hero") onSelectHero?.();
  };

  const stopBuildLinkSelection = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isBuild) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return <>
    <section
      className={"lesson-section-page lesson-hero-page" + (cover ? " has-cover" : "") + " cover-overlay-" + heroTreatment.overlay + (isBuild && heroIsSelected ? " selected" : "")}
      data-section-type="hero"
      data-section-select={isBuild ? "hero" : undefined}
      data-section-selected={isBuild ? (heroIsSelected ? "true" : "false") : undefined}
      aria-labelledby="lesson-hero-title"
    >
      {isBuild && <button
        type="button"
        className="section-select-handle section-select-handle-on-dark"
        aria-pressed={heroIsSelected}
        onClick={() => selectSection("hero")}
      >Title settings</button>}
      {cover && <>
        {/* eslint-disable-next-line @next/next/no-img-element -- authored lesson covers may use portable embedded image sources */}
        <img
          className={"lesson-hero-cover cover-position-" + cover.focalPosition}
          src={cover.url}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
        />
      </>}
      {cover && heroTreatment.overlay !== "off" && <span className={"lesson-hero-cover-scrim cover-overlay-" + heroTreatment.overlay} aria-hidden="true" />}
      {heroTreatment.showPattern && <span className="lesson-hero-pattern" aria-hidden="true" />}
      <div className="lesson-hero-topline">
        <span>Blockwise lesson</span>
        <span aria-hidden="true" />
      </div>
      <div className="lesson-hero-copy">
        <p className="lesson-section-kicker">Explore the idea</p>
        <h1 id="lesson-hero-title">{title}</h1>
        {firstOutcome && <p className="lesson-hero-lede">By the end of this lesson, you&apos;ll be able to {firstOutcome.charAt(0).toLowerCase()}{firstOutcome.slice(1)}</p>}
      </div>
      {isBuild && heroIsSelected && onAttachHeroImage && <ImageAttachmentControl
        compact
        label="Add a cover image"
        description="Drop a PNG, JPEG or WebP here, or choose a file."
        currentSource={cover?.url}
        currentFileName={cover?.fileName}
        onAttach={onAttachHeroImage}
        onRemove={cover ? onRemoveHeroImage : undefined}
      />}
      <dl className="lesson-hero-meta" aria-label="Lesson details">
        <div><dt>Learning time</dt><dd>{brief.durationMinutes} minutes</dd></div>
        <div><dt>Your direction</dt><dd>{brief.outcomes.length} {outcomeLabel}</dd></div>
      </dl>
      {heroTreatment.showMotif && <div className="lesson-hero-mark" aria-hidden="true"><span /><i /></div>}
    </section>

    <section
      className={"lesson-section-page lesson-outcomes-page outcomes-image-" + (outcomesImage?.placement ?? "none") + (isBuild && outcomesIsSelected ? " selected" : "")}
      data-section-type="outcomes"
      data-section-select={isBuild ? "outcomes" : undefined}
      data-section-selected={isBuild ? (outcomesIsSelected ? "true" : "false") : undefined}
      aria-labelledby="lesson-outcomes-title"
    >
      {isBuild && <button
        type="button"
        className="section-select-handle"
        aria-pressed={outcomesIsSelected}
        onClick={(event) => {
          event.stopPropagation();
          selectSection("outcomes");
        }}
      >Outcome settings</button>}
      {outcomesImage?.placement === "background" && <>
        {/* eslint-disable-next-line @next/next/no-img-element -- validated authored section images may be embedded */}
        <img
          className="lesson-outcomes-background-image"
          src={outcomesImage.url}
          alt={outcomesImage.altText}
          decoding="async"
          referrerPolicy="no-referrer"
        />
        <span className="lesson-outcomes-background-scrim" aria-hidden="true" />
      </>}
      {isBuild && outcomesImage?.placement === "background" && !outcomesImage.altText.trim() && <p className="lesson-outcomes-image-warning">
        Add alternative text before publishing.
      </p>}
      <div className="lesson-outcomes-layout">
        {outcomesImage && outcomesImage.placement !== "background" && <figure className="lesson-outcomes-image">
          {/* eslint-disable-next-line @next/next/no-img-element -- validated authored section images may be embedded */}
          <img src={outcomesImage.url} alt={outcomesImage.altText} decoding="async" referrerPolicy="no-referrer" />
          {isBuild && !outcomesImage.altText.trim() && <figcaption>Add alternative text before publishing.</figcaption>}
        </figure>}
        <div className="lesson-outcomes-body">
          <header className="lesson-outcomes-header">
            <div>
              <p className="lesson-section-kicker">Your learning direction</p>
              <h2 id="lesson-outcomes-title">What you&apos;ll be able to do</h2>
            </div>
            <span className="lesson-outcomes-count" aria-hidden="true">{String(brief.outcomes.length).padStart(2, "0")}</span>
          </header>
          <div className="lesson-outcomes-chunks" aria-live={mode === "preview" && outcomesPresentation.mode !== "scroll" ? "polite" : undefined}>
            {visibleOutcomeChunks.map((chunk, visibleIndex) => {
              const chunkIndex = isBuild || outcomesPresentation.mode === "scroll"
                ? visibleIndex
                : activeOutcomesPage;
              return <section className="lesson-outcomes-chunk" data-chunk-index={chunkIndex} key={chunkIndex}>
                {isBuild && outcomesPresentation.mode !== "scroll" && <div className="section-chunk-boundary" aria-label={"Learner page " + (chunkIndex + 1)}>
                  <span>Page {chunkIndex + 1}</span><i />
                </div>}
                <ol className="lesson-outcomes-list">
                  {chunk.map((outcome) => {
                    const syllabusLink = safeSyllabusLink(outcomesPresentation.syllabusLinks, outcome.index);
                    return <li key={outcome.index}>
                      <span aria-hidden="true">{String(outcome.index + 1).padStart(2, "0")}</span>
                      <div>
                        <p>{outcome.text}</p>
                        {syllabusLink && <a
                          href={syllabusLink.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={stopBuildLinkSelection}
                        >{syllabusLink.label}<span className="new-tab-cue"> (opens in a new tab)</span></a>}
                      </div>
                    </li>;
                  })}
                </ol>
              </section>;
            })}
          </div>
          {mode === "preview" && outcomesPresentation.mode !== "scroll" && outcomeChunks.length > 1 && <nav className="section-pager" aria-label="Learning outcomes pages">
            <button type="button" disabled={activeOutcomesPage === 0} onClick={() => setOutcomesPage(Math.max(0, activeOutcomesPage - 1))}>Previous</button>
            <span>Page {activeOutcomesPage + 1} of {outcomeChunks.length}</span>
            <button type="button" disabled={activeOutcomesPage === outcomeChunks.length - 1} onClick={() => setOutcomesPage(Math.min(outcomeChunks.length - 1, activeOutcomesPage + 1))}>Next</button>
          </nav>}
          <p className="lesson-outcomes-note">Keep these goals in mind as you move through the explanations, examples and checks.</p>
        </div>
      </div>
    </section>
  </>;
}
