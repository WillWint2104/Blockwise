"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import type { PreparedImageUpload } from "./media-authoring";
import { createBlockId } from "./block-registry";
import {
  ButtonBlockView,
  getButtonClickInteraction,
  type ButtonClickInteraction,
} from "./button-block";
import { lessons, sections } from "./course-data";
import {
  resolveLessonContentPresentation,
  type AssetIntent,
  type LessonBlock,
  type LessonBrief,
  type LessonContentPresentation,
  type LessonDocument,
  type LessonOutcomesPresentation,
  type LessonTheme,
  type SectionPagingMode,
} from "./lesson-document";
import { LessonSectionPages, type SelectableLessonSection } from "./lesson-section-pages";
import { getLessonThemePresetId, getLessonThemeStyle } from "./lesson-themes";
import { BlockMedia } from "./block-media";
import { QuestionResponse } from "./question-response";

type CanvasProps = {
  title: string;
  blocks: LessonBlock[];
  assets: AssetIntent[];
  brief: LessonBrief;
  theme: LessonTheme;
  heroCover?: LessonDocument["heroCover"];
  heroPresentation?: LessonDocument["heroPresentation"];
  outcomesPresentation?: LessonOutcomesPresentation;
  contentPresentation?: LessonContentPresentation;
  mode: "build" | "preview";
  selectedBlockId?: string;
  selectedSection?: SelectableLessonSection;
  currentLesson: number;
  settingsOpen: boolean;
  onSelectSection: (section: SelectableLessonSection) => void;
  onAttachHeroImage?: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveHeroImage?: () => void;
  onAttachSelectedImage?: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveSelectedImage?: () => void;
  onSelectBlock: (id: string) => void;
  onSetBlocks: (blocks: LessonBlock[]) => void;
  onSelectLesson: (index: number) => void;
  onOpenOutline: () => void;
  onOpenSettings: () => void;
  onOpenBlockLibrary: (insertIndex: number) => void;
};

type IndexedBlock = {
  block: LessonBlock;
  index: number;
};

function chunkBlocks(
  blocks: LessonBlock[],
  mode: SectionPagingMode,
  itemsPerPage: number,
): IndexedBlock[][] {
  const indexed = blocks.map((block, index) => ({ block, index }));
  if (mode === "scroll") return [indexed];
  const size = mode === "single" ? 1 : Math.max(1, itemsPerPage);
  const chunks: IndexedBlock[][] = [];
  for (let index = 0; index < indexed.length; index += size) {
    chunks.push(indexed.slice(index, index + size));
  }
  return chunks.length ? chunks : [[]];
}

export function getContentPageForBlock(
  blocks: LessonBlock[],
  targetId: string,
  presentation: LessonContentPresentation,
): number | null {
  const blockIndex = blocks.findIndex((block) => block.id === targetId);
  if (blockIndex < 0) return null;
  if (presentation.mode === "scroll") return 0;
  const pageSize = presentation.mode === "single"
    ? 1
    : Math.max(1, presentation.itemsPerPage);
  return Math.floor(blockIndex / pageSize);
}

export function removeBlockAndClearButtonTargets(
  blocks: LessonBlock[],
  removedBlockId: string,
): LessonBlock[] {
  return blocks
    .filter((block) => block.id !== removedBlockId)
    .map((block) => {
      if (block.kind !== "button" || !block.interactions?.some((interaction) => interaction.targetId === removedBlockId)) {
        return block;
      }
      return {
        ...block,
        interactions: block.interactions.map((interaction) => {
          if (interaction.targetId !== removedBlockId) return interaction;
          const nextInteraction = { ...interaction };
          delete nextInteraction.targetId;
          return nextInteraction;
        }),
      };
    });
}

export function LessonActionModal({
  target,
  opener,
  onClose,
}: {
  target: LessonBlock;
  opener: HTMLElement | null;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        closeButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      opener?.focus();
    };
  }, [onClose, opener, target.id]);

  const dialogId = `lesson-action-dialog-${target.id}`;
  const titleId = `${dialogId}-title`;
  return <div
    className="lesson-action-modal-backdrop"
    onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}
  >
    <section
      id={dialogId}
      className="lesson-action-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <header className="lesson-action-modal-head">
        <h2 id={titleId}>{target.kind === "button" ? target.label : target.title}</h2>
        <button
          ref={closeButtonRef}
          type="button"
          className="lesson-action-modal-close"
          onClick={onClose}
          aria-label="Close dialog"
        >×</button>
      </header>
      <div className="lesson-action-modal-body">
        <p>{target.body}</p>
        {target.kind === "code" && <pre><code>{target.source}</code></pre>}
      </div>
    </section>
  </div>;
}

export function LessonCanvas(props: CanvasProps) {
  const {
    title,
    blocks,
    assets,
    brief,
    theme,
    heroCover,
    heroPresentation,
    outcomesPresentation,
    contentPresentation: contentPresentationValue,
    mode,
    selectedBlockId,
    selectedSection,
    currentLesson,
    settingsOpen,
    onSelectSection,
    onAttachHeroImage,
    onRemoveHeroImage,
    onAttachSelectedImage,
    onRemoveSelectedImage,
    onSelectBlock,
    onSetBlocks,
    onSelectLesson,
    onOpenOutline,
    onOpenSettings,
    onOpenBlockLibrary,
  } = props;
  const [switcher, setSwitcher] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [highlightedTargets, setHighlightedTargets] = useState<Set<string>>(() => new Set());
  const [modalTargetId, setModalTargetId] = useState<string | null>(null);
  const [modalOpener, setModalOpener] = useState<HTMLElement | null>(null);
  const [interactionStatus, setInteractionStatus] = useState("");
  const modalTargetTitleRef = useRef("dialog");
  const [contentPage, setContentPage] = useState(0);
  const activeFocus = mode === "preview" ? focused : null;
  const contentPresentation = resolveLessonContentPresentation(contentPresentationValue);
  const contentChunks = chunkBlocks(
    blocks,
    contentPresentation.mode,
    contentPresentation.itemsPerPage,
  );
  const activeContentPage = Math.min(contentPage, contentChunks.length - 1);
  const visibleContentChunks = mode === "build" || contentPresentation.mode === "scroll"
    ? contentChunks
    : [contentChunks[activeContentPage]];
  const contentSelected = mode === "build" && selectedSection === "content";
  const modalTarget = modalTargetId
    ? blocks.find((block) => block.id === modalTargetId)
    : undefined;
  const closeActionModal = useCallback(() => {
    setModalTargetId(null);
    setInteractionStatus(`Closed ${modalTargetTitleRef.current}.`);
  }, []);

  const duplicate = (block: LessonBlock, index: number) => {
    const copy = {
      ...block,
      id: createBlockId(block.kind),
      interactions: block.interactions?.map((interaction) => ({
        ...interaction,
        id: interaction.id + "-copy-" + Date.now().toString(36),
      })),
    } as LessonBlock;
    onSetBlocks([...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)]);
    onSelectBlock(copy.id);
  };

  const remove = (block: LessonBlock, index: number) => {
    const nextBlocks = removeBlockAndClearButtonTargets(blocks, block.id);
    setFocused((current) => current === block.id ? null : current);
    setHighlightedTargets((current) => {
      if (!current.has(block.id)) return current;
      const next = new Set(current);
      next.delete(block.id);
      return next;
    });
    onSetBlocks(nextBlocks);
    const nextSelection = nextBlocks[Math.min(index, nextBlocks.length - 1)];
    if (nextSelection) onSelectBlock(nextSelection.id);
    else onSelectSection("content");
  };

  const toggleFocus = (block: LessonBlock) => {
    setFocused((current) => current === block.id ? null : block.id);
  };

  const showTargetPage = (targetId: string) => {
    if (mode !== "preview") return;
    const page = getContentPageForBlock(blocks, targetId, contentPresentation);
    if (page !== null) setContentPage(page);
  };

  const focusTargetAfterRender = (targetId: string) => {
    if (typeof requestAnimationFrame !== "function") return;
    requestAnimationFrame(() => {
      document.getElementById(targetId)?.focus();
    });
  };

  const navigateContentPage = (nextPage: number) => {
    if (focused) setInteractionStatus("Reading focus cleared for page navigation.");
    setFocused(null);
    setContentPage(Math.max(0, Math.min(contentChunks.length - 1, nextPage)));
  };

  const activateButton = (
    block: Extract<LessonBlock, { kind: "button" }>,
    interaction: ButtonClickInteraction,
    trigger?: HTMLElement,
  ) => {
    const targetId = interaction.targetId?.trim() || block.id;
    const target = blocks.find((candidate) => candidate.id === targetId);

    if (interaction.action === "focus") {
      if (!target) return;
      const willFocus = focused !== targetId;
      setFocused(willFocus ? targetId : null);
      setInteractionStatus(willFocus ? `Focused on ${target.title}.` : "Reading focus cleared.");
      if (willFocus) {
        showTargetPage(targetId);
        focusTargetAfterRender(targetId);
      }
      return;
    }

    if (interaction.action === "toggle-note") {
      if (!target) return;
      const willHighlight = !highlightedTargets.has(targetId);
      setHighlightedTargets((current) => {
        const next = new Set(current);
        if (next.has(targetId)) next.delete(targetId);
        else next.add(targetId);
        return next;
      });
      setInteractionStatus(willHighlight ? `Highlighted ${target.title}.` : `Cleared highlight from ${target.title}.`);
      if (willHighlight) {
        setFocused(null);
        showTargetPage(targetId);
        focusTargetAfterRender(targetId);
      }
      return;
    }

    if (interaction.action === "open-modal" && target) {
      setModalOpener(trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null));
      modalTargetTitleRef.current = target.title;
      setModalTargetId(target.id);
      setInteractionStatus(`Opened ${target.title}.`);
    }
  };

  const insertControl = (index: number, label: string) => mode === "build" && <button
    className="inline-block-insert"
    onClick={(event) => {
      event.stopPropagation();
      onOpenBlockLibrary(index);
    }}
    aria-label={label}
  ><i /><span>+</span><i /></button>;

  const renderBlock = ({ block, index }: IndexedBlock) => {
    const asset = (block.kind === "image" || block.kind === "video")
      ? assets.find((item) => item.id === block.assetId)
      : undefined;
    const hasFocus = block.kind !== "button"
      && block.interactions?.some((interaction) => interaction.action === "focus");
    const isSelected = mode === "build" && selectedBlockId === block.id;
    const noteHighlighted = highlightedTargets.has(block.id);
    const buttonInteraction = block.kind === "button"
      ? getButtonClickInteraction(block)
      : undefined;
    const buttonTargetId = block.kind === "button"
      ? buttonInteraction?.targetId?.trim() || block.id
      : undefined;

    return <Fragment key={block.id}>
      {index === 0 && insertControl(0, "Insert a block before " + block.title)}
      <article
        id={block.id}
        tabIndex={-1}
        className={"content-block " + block.kind + (isSelected ? " selected" : "") + (activeFocus === block.id ? " focus-target" : "") + (activeFocus && activeFocus !== block.id ? " focus-muted" : "") + (noteHighlighted ? " note-highlighted" : "")}
        data-note-highlighted={noteHighlighted || undefined}
        onClick={mode === "build" ? (event: MouseEvent<HTMLElement>) => {
          event.stopPropagation();
          onSelectBlock(block.id);
        } : undefined}
        inert={Boolean(activeFocus && activeFocus !== block.id) || undefined}
        aria-hidden={Boolean(activeFocus && activeFocus !== block.id) || undefined}
      >
        {isSelected && <span className="block-tag">{block.kind}</span>}
        {mode === "preview" && hasFocus && <button
          type="button"
          className="interaction-hint"
          aria-pressed={activeFocus === block.id}
          onClick={() => toggleFocus(block)}
        >{activeFocus === block.id ? "Exit focus" : "Focus reading"}</button>}
        {block.kind === "callout" && <span className="callout-icon">!</span>}
        {(block.kind === "image" || block.kind === "video" || block.kind === "iframe") && <BlockMedia
          block={block}
          asset={asset}
          mode={mode}
          selected={isSelected}
          onAttachImage={isSelected ? onAttachSelectedImage : undefined}
          onRemoveImage={isSelected ? onRemoveSelectedImage : undefined}
        />}
        {block.kind === "button" ? <ButtonBlockView
          block={block}
          mode={mode}
          focusActive={buttonInteraction?.action === "focus" && activeFocus === buttonTargetId}
          expanded={buttonInteraction?.action === "toggle-note" && Boolean(buttonTargetId && highlightedTargets.has(buttonTargetId))}
          onActivate={(interaction, trigger) => activateButton(block, interaction, trigger)}
        /> : <div className="block-copy">
          <h2>{block.title}</h2>
          <p>{block.body}</p>
          {block.kind === "code" && <div className="code-sample"><span>{block.language} {"·"} display only</span><pre><code>{block.source}</code></pre></div>}
          {block.kind === "question" && <QuestionResponse block={block} mode={mode} />}
        </div>}
        {isSelected && <div className="block-actions">
          <button aria-label="Move block">{"⠿"}</button>
          <button aria-label="Duplicate block" onClick={(event) => { event.stopPropagation(); duplicate(block, index); }}>{"▣"}</button>
          <button aria-label="Delete block" onClick={(event) => { event.stopPropagation(); remove(block, index); }}>{"×"}</button>
        </div>}
      </article>
      {insertControl(index + 1, "Insert a block after " + block.title)}
    </Fragment>;
  };

  return <section className="canvas">
    <div className="canvas-head">
      <div className="lesson-switcher-wrap">
        <button className="lesson-step" onClick={() => onSelectLesson(Math.max(0, currentLesson - 1))} disabled={currentLesson === 0} aria-label="Previous lesson">{"‹"}</button>
        <button className="lesson-switcher" onClick={() => setSwitcher((value) => !value)} aria-expanded={switcher}><span><small>LESSON {currentLesson + 1} OF {lessons.length}</small><strong>{lessons[currentLesson].title}</strong></span><i>{switcher ? "⌃" : "⌄"}</i></button>
        <button className="lesson-step" onClick={() => onSelectLesson(Math.min(lessons.length - 1, currentLesson + 1))} disabled={currentLesson === lessons.length - 1} aria-label="Next lesson">{"›"}</button>
        {switcher && <div className="lesson-menu">
          <div className="lesson-menu-head"><span>Jump to a lesson</span><button onClick={onOpenOutline}>Full outline</button></div>
          {sections.map((section) => <div className="lesson-menu-group" key={section.title}><span>{section.title}</span>{section.lessons.map((lesson) => {
            const index = lessons.findIndex((item) => item.title === lesson.title);
            return <button className={index === currentLesson ? "active" : ""} key={lesson.title} onClick={() => { onSelectLesson(index); setSwitcher(false); }}><i>{lesson.status === "ready" ? "✓" : index + 1}</i>{lesson.title}</button>;
          })}</div>)}
        </div>}
      </div>
      <div className="canvas-tools">
        <button aria-label="Zoom out">{"−"}</button><span>100%</span><button aria-label="Zoom in">+</button>
        {!settingsOpen && mode === "build" && <button className="show-settings" onClick={onOpenSettings}>Settings</button>}
      </div>
    </div>
    <div
      className={"lesson-frame lesson-theme lesson-theme-" + getLessonThemePresetId(theme) + " " + mode + (activeFocus ? " focus-active" : "")}
      style={getLessonThemeStyle(theme)}
      data-lesson-theme={getLessonThemePresetId(theme)}
      inert={Boolean(modalTarget) || undefined}
    >
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{interactionStatus}</p>
      <LessonSectionPages
        title={title}
        brief={brief}
        heroCover={heroCover}
        heroPresentation={heroPresentation}
        outcomesPresentation={outcomesPresentation}
        mode={mode}
        selectedSection={selectedSection}
        onSelectSection={onSelectSection}
        onAttachHeroImage={onAttachHeroImage}
        onRemoveHeroImage={onRemoveHeroImage}
      />
      <section
        className={"lesson-teaching-section content-layout-" + contentPresentation.layout + (contentSelected ? " selected" : "")}
        data-section-type="content"
        data-section-select={mode === "build" ? "content" : undefined}
        data-section-selected={mode === "build" ? (contentSelected ? "true" : "false") : undefined}
        aria-labelledby="lesson-teaching-title"
      >
        {mode === "build" && <button
          type="button"
          className="section-select-handle"
          aria-pressed={contentSelected}
          onClick={() => onSelectSection("content")}
        >Section settings</button>}
        <header className="lesson-teaching-header">
          <div>
            <p className="lesson-section-kicker">Guided lesson</p>
            <h2 id="lesson-teaching-title">Build understanding step by step</h2>
          </div>
          <p>Move through each explanation, example and check in order.</p>
        </header>
        {mode === "preview" && activeFocus && <div className="lesson-focus-banner">
          <span>Reading focus is active</span>
          <button
            type="button"
            onClick={() => {
              setFocused(null);
              setInteractionStatus("Reading focus cleared.");
            }}
          >Exit focus</button>
        </div>}
        <div
          className="lesson-block-flow"
          aria-live={mode === "preview" && contentPresentation.mode !== "scroll" ? "polite" : undefined}
        >
          {blocks.length === 0 && insertControl(0, "Add the first block")}
          {visibleContentChunks.map((chunk, visibleIndex) => {
            const chunkIndex = mode === "build" || contentPresentation.mode === "scroll"
              ? visibleIndex
              : activeContentPage;
            return <section className="lesson-content-chunk" data-chunk-index={chunkIndex} key={chunkIndex}>
              {mode === "build" && contentPresentation.mode !== "scroll" && <div className="section-chunk-boundary" aria-label={"Learner page " + (chunkIndex + 1)}>
                <span>Page {chunkIndex + 1}</span><i />
              </div>}
              <div className="lesson-content-chunk-blocks">
                {chunk.map(renderBlock)}
              </div>
            </section>;
          })}
        </div>
        {mode === "preview" && contentPresentation.mode !== "scroll" && contentChunks.length > 1 && <nav className="section-pager content-section-pager" aria-label="Lesson content pages">
          <button type="button" disabled={activeContentPage === 0} onClick={() => navigateContentPage(activeContentPage - 1)}>Previous</button>
          <span>Page {activeContentPage + 1} of {contentChunks.length}</span>
          <button type="button" disabled={activeContentPage === contentChunks.length - 1} onClick={() => navigateContentPage(activeContentPage + 1)}>Next</button>
        </nav>}
      </section>
    </div>
    {modalTarget && <LessonActionModal
      target={modalTarget}
      opener={modalOpener}
      onClose={closeActionModal}
    />}
  </section>;
}
