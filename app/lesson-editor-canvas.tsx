"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { BlockMedia } from "./block-media";
import { BlockInteractionControls } from "./block-interaction-controls";
import {
  getCalloutPresentation,
  getQuestionTypeLabel,
  normalizeBlockVariant,
} from "./block-presentation";
import { createBlockId } from "./block-registry";
import {
  ButtonBlockView,
  getButtonClickInteraction,
} from "./button-block";
import {
  duplicateBlockAfter,
  moveBlockByDirection,
  removeBlocksFromLesson,
  type BlockInsertionBoundary,
} from "./lesson-composition-state";
import {
  type AssetIntent,
  type BlockInteraction,
  type LessonBlock,
  type LessonContentPresentation,
  type LessonContentSection,
  type LessonDocument,
  type LessonPracticeSection,
  type LessonRecapSection,
  type SectionPagingMode,
} from "./lesson-document";
import type { LessonDocumentUpdate } from "./lesson-history";
import {
  LessonDesignedSectionPage,
  LessonOutcomesSectionPage,
  LessonTitleSectionPage,
} from "./lesson-section-renderers";
import { LessonSectionNavigation } from "./lesson-section-navigation";
import { getLessonThemePresetId, getLessonThemeStyle } from "./lesson-themes";
import { QuestionResponse } from "./question-response";

export type BlockInsertionLocation = BlockInsertionBoundary;

export type LessonBlockSection =
  | LessonContentSection
  | LessonPracticeSection
  | LessonRecapSection;

export function getLessonSectionDomIds(sectionId: string): {
  sectionDomId: string;
  headingId: string;
} {
  const token = encodeURIComponent(sectionId);
  const sectionDomId = `lesson-section-${token}`;
  return { sectionDomId, headingId: `${sectionDomId}-heading` };
}

type CanvasProps = {
  document: LessonDocument;
  mode: "build" | "preview";
  selectedBlockId?: string;
  selectedSectionId?: string;
  settingsOpen: boolean;
  onSelectSection: (sectionId: string) => void;
  onSelectBlock: (id: string) => void;
  onSetDocument: (update: LessonDocumentUpdate, group?: string) => LessonDocument | void;
  onOpenOutline: () => void;
  onOpenSettings: () => void;
  onOpenBlockLibrary: (location: BlockInsertionLocation) => void;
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
  const pageSize = presentation.mode === "single" ? 1 : Math.max(1, presentation.itemsPerPage);
  return Math.floor(blockIndex / pageSize);
}

export function resolveSectionBlocks(
  document: LessonDocument,
  section: LessonBlockSection,
): LessonBlock[] {
  const blocks = new Map(document.blocks.map((block) => [block.id, block]));
  return section.blockIds.flatMap((blockId) => {
    const block = blocks.get(blockId);
    return block ? [block] : [];
  });
}

export type LessonBlockPlacement = {
  section: LessonBlockSection;
  sectionIndex: number;
  blockIndex: number;
  pageIndex: number;
};

export function findBlockPlacement(
  document: LessonDocument,
  blockId: string,
): LessonBlockPlacement | null {
  for (let sectionIndex = 0; sectionIndex < document.sections.length; sectionIndex += 1) {
    const section = document.sections[sectionIndex];
    if (section.type !== "content" && section.type !== "practice" && section.type !== "recap") continue;
    const blockIndex = section.blockIds.indexOf(blockId);
    if (blockIndex < 0) continue;
    const pageSize = section.presentation.mode === "single"
      ? 1
      : section.presentation.mode === "scroll"
        ? Math.max(1, section.blockIds.length)
        : Math.max(1, section.presentation.itemsPerPage);
    return {
      section,
      sectionIndex,
      blockIndex,
      pageIndex: Math.floor(blockIndex / pageSize),
    };
  }
  return null;
}

function LessonModalTargetContent({
  target,
  asset,
  descriptionId,
}: {
  target: LessonBlock;
  asset?: AssetIntent;
  descriptionId: string;
}) {
  return <>
    {(target.kind === "image" || target.kind === "video" || target.kind === "iframe") && <BlockMedia
      block={target}
      asset={asset}
      mode="preview"
    />}
    <p id={descriptionId}>{target.body}</p>
    {target.kind === "question" && (target.questionType === "single-choice" || target.questionType === "multiple-select") && <div className="lesson-action-modal-question" role="group" aria-label="Answer options">
      <span>{target.questionType === "multiple-select" ? "Answer options — select all that apply" : "Answer options"}</span>
      <ul>{target.options.map((option) => <li key={option.id}>{option.label}</li>)}</ul>
    </div>}
    {target.kind === "question" && target.questionType === "numeric" && <p className="lesson-action-modal-question-note">Numeric response question</p>}
    {target.kind === "question" && target.questionType === "algebraic-expression" && <p className="lesson-action-modal-question-note">Algebraic expression response question</p>}
    {target.kind === "code" && <pre><code>{target.source}</code></pre>}
  </>;
}

export function LessonActionModal({
  target,
  asset,
  theme,
  opener,
  onClose,
}: {
  target: LessonBlock;
  asset?: AssetIntent;
  theme?: LessonDocument["theme"];
  opener: HTMLElement | null;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "Tab") {
        const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, video[controls], iframe, [tabindex]:not([tabindex="-1"])',
        ) ?? []).filter((element) => !element.hasAttribute("hidden") && element.getAttribute("aria-hidden") !== "true");
        if (!focusable.length) {
          event.preventDefault();
          closeButtonRef.current?.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const activeElement = document.activeElement;
        if (event.shiftKey && (activeElement === first || !dialogRef.current?.contains(activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (activeElement === last || !dialogRef.current?.contains(activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const restoreFocus = () => {
        if (opener?.isConnected) opener.focus();
      };
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(restoreFocus);
      else restoreFocus();
    };
  }, [onClose, opener, target.id]);

  const dialogId = `lesson-action-dialog-${target.id}`;
  const titleId = `${dialogId}-title`;
  const descriptionId = `${dialogId}-description`;
  const targetLabel = target.kind === "button" ? target.label : target.title;
  const themeClassName = theme ? ` lesson-theme lesson-theme-${getLessonThemePresetId(theme)}` : "";
  return <div className={`lesson-action-modal-backdrop${themeClassName}`} style={theme ? getLessonThemeStyle(theme) : undefined} onClick={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section ref={dialogRef} id={dialogId} className="lesson-action-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
      <header className="lesson-action-modal-head">
        <h2 id={titleId}>{targetLabel}</h2>
        <button ref={closeButtonRef} type="button" className="lesson-action-modal-close" onClick={onClose} aria-label="Close dialog">×</button>
      </header>
      <div className="lesson-action-modal-body">
        <LessonModalTargetContent target={target} asset={asset} descriptionId={descriptionId} />
      </div>
    </section>
  </div>;
}

export function LessonCanvas(props: CanvasProps) {
  const {
    document: lessonDocument,
    mode,
    selectedBlockId,
    selectedSectionId,
    settingsOpen,
    onSelectSection,
    onSelectBlock,
    onSetDocument,
    onOpenOutline,
    onOpenSettings,
    onOpenBlockLibrary,
  } = props;
  const { assets, blocks, brief, sections, theme } = lessonDocument;
  const frameRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [highlightedTargets, setHighlightedTargets] = useState<Set<string>>(() => new Set());
  const [modalTargetId, setModalTargetId] = useState<string | null>(null);
  const [modalOpener, setModalOpener] = useState<HTMLElement | null>(null);
  const [interactionStatus, setInteractionStatus] = useState("");
  const [sectionPages, setSectionPages] = useState<Record<string, number>>({});
  const [activeSectionId, setActiveSectionId] = useState<string | undefined>(sections[0]?.id);
  const modalTargetTitleRef = useRef("dialog");
  const activeFocus = mode === "preview" ? focused : null;
  const resolvedActiveSectionId = activeSectionId && sections.some((section) => section.id === activeSectionId)
    ? activeSectionId
    : sections[0]?.id;
  const modalTarget = mode === "preview" && modalTargetId
    ? blocks.find((block) => block.id === modalTargetId)
    : undefined;
  const modalTargetAsset = modalTarget && (modalTarget.kind === "image" || modalTarget.kind === "video")
    ? assets.find((asset) => asset.id === modalTarget.assetId)
    : undefined;
  const availableBlockIds = new Set(blocks.map((block) => block.id));

  useEffect(() => {
    if (mode !== "preview" || typeof IntersectionObserver === "undefined") return;
    const nodes = Array.from(frameRef.current?.querySelectorAll<HTMLElement>("[data-section-id]") ?? []);
    if (!nodes.length) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
      const sectionId = (visible?.target as HTMLElement | undefined)?.dataset.sectionId;
      if (sectionId) setActiveSectionId(sectionId);
    }, { rootMargin: "-24% 0px -58%", threshold: [0, 0.15, 0.4, 0.7] });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [mode, sections]);

  const closeActionModal = useCallback(() => {
    setModalTargetId(null);
    setInteractionStatus(`Closed ${modalTargetTitleRef.current}.`);
  }, []);

  const setSectionPage = (sectionId: string, page: number) => {
    setSectionPages((current) => ({ ...current, [sectionId]: Math.max(0, page) }));
  };

  const blockLabel = (block: LessonBlock) => {
    const authoredLabel = block.kind === "button" ? block.label : block.title;
    return authoredLabel.trim() || `${block.kind} block`;
  };

  const focusAuthoringBlock = (blockId: string) => {
    if (typeof requestAnimationFrame !== "function") return;
    requestAnimationFrame(() => document.getElementById(blockId)?.focus());
  };

  const focusAuthoringSection = (sectionId: string) => {
    if (typeof requestAnimationFrame !== "function") return;
    requestAnimationFrame(() => {
      const section = Array.from(frameRef.current?.querySelectorAll<HTMLElement>("[data-section-id]") ?? [])
        .find((candidate) => candidate.dataset.sectionId === sectionId);
      section?.querySelector<HTMLButtonElement>(".section-select-handle")?.focus();
    });
  };

  const duplicate = (block: LessonBlock, section: LessonBlockSection) => {
    const duplicatedBlockId = createBlockId(block.kind);
    const duplicatedAssetId = block.kind === "image" || block.kind === "video"
      ? `${duplicatedBlockId}-asset`
      : undefined;
    let error: string | undefined;
    let duplicated = false;
    onSetDocument((current) => {
      const result = duplicateBlockAfter(current, section.id, block.id, {
        blockId: duplicatedBlockId,
        ...(duplicatedAssetId ? { assetId: duplicatedAssetId } : {}),
      });
      if (!result.ok) {
        error = result.error;
        return current;
      }
      duplicated = true;
      return result.document;
    });
    if (!duplicated) {
      setInteractionStatus(error ?? `Could not duplicate ${blockLabel(block)}.`);
      return;
    }
    onSelectBlock(duplicatedBlockId);
    setInteractionStatus(`Duplicated ${blockLabel(block)}.`);
    focusAuthoringBlock(duplicatedBlockId);
  };

  const remove = (block: LessonBlock, section: LessonBlockSection) => {
    let nextSelectionId: string | undefined;
    let removed = false;
    onSetDocument((current) => {
      const currentSection = current.sections.find((candidate) => candidate.id === section.id);
      const currentIndex = currentSection?.blockIds.indexOf(block.id) ?? -1;
      if (!currentSection || currentIndex < 0) {
        return current;
      }
      const remainingIds = currentSection.blockIds.filter((blockId) => blockId !== block.id);
      nextSelectionId = remainingIds[Math.min(currentIndex, remainingIds.length - 1)];
      const result = removeBlocksFromLesson(current, [block.id]);
      if (!result.ok || !result.removedBlockIds.includes(block.id)) return current;
      removed = true;
      return result.document;
    });
    if (!removed) {
      setInteractionStatus(`${blockLabel(block)} is no longer available.`);
      return;
    }
    setFocused((current) => current === block.id ? null : current);
    setHighlightedTargets((current) => {
      if (!current.has(block.id)) return current;
      const next = new Set(current);
      next.delete(block.id);
      return next;
    });
    setInteractionStatus(`Deleted ${blockLabel(block)}. Use Undo to restore it.`);
    if (nextSelectionId) {
      onSelectBlock(nextSelectionId);
      focusAuthoringBlock(nextSelectionId);
    } else {
      onSelectSection(section.id);
      focusAuthoringSection(section.id);
    }
  };

  const moveBlock = (
    section: LessonBlockSection,
    block: LessonBlock,
    direction: "up" | "down",
  ) => {
    let moved = false;
    let nextIndex = -1;
    let error: string | undefined;
    onSetDocument((current) => {
      const result = moveBlockByDirection(current, section.id, block.id, direction);
      if (!result.ok) {
        error = result.error;
        return current;
      }
      moved = result.moved;
      nextIndex = result.index;
      return result.document;
    });
    if (error) {
      setInteractionStatus(error);
      return;
    }
    onSelectBlock(block.id);
    setInteractionStatus(moved
      ? `Moved ${blockLabel(block)} to position ${nextIndex + 1} on ${section.title}.`
      : `${blockLabel(block)} is already at the ${direction === "up" ? "start" : "end"} of ${section.title}.`);
    focusAuthoringBlock(block.id);
  };

  const revealTargetPage = (targetId: string) => {
    if (mode !== "preview") return;
    const placement = findBlockPlacement(lessonDocument, targetId);
    if (!placement) return;
    setActiveSectionId(placement.section.id);
    setSectionPage(placement.section.id, placement.pageIndex);
  };

  const focusTargetAfterRender = (targetId: string) => {
    if (typeof requestAnimationFrame !== "function") return;
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(targetId)?.focus()));
  };

  const activateInteraction = (
    block: LessonBlock,
    interaction: BlockInteraction,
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
        revealTargetPage(targetId);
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
        revealTargetPage(targetId);
        focusTargetAfterRender(targetId);
      }
      return;
    }
    if (interaction.action === "open-modal" && target) {
      setModalOpener(trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null));
      modalTargetTitleRef.current = target.kind === "button" ? target.label : target.title;
      setModalTargetId(target.id);
      setInteractionStatus(`Opened ${target.kind === "button" ? target.label : target.title}.`);
    }
  };

  const navigateSection = (sectionId: string) => {
    if (focused) setInteractionStatus("Reading focus cleared for section navigation.");
    setFocused(null);
    setActiveSectionId(sectionId);
    const target = Array.from(frameRef.current?.querySelectorAll<HTMLElement>("[data-section-id]") ?? [])
      .find((element) => element.dataset.sectionId === sectionId);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => target?.querySelector<HTMLElement>("h1, h2")?.focus());
    }
  };

  const renderBlock = ({ block, index }: IndexedBlock, section: LessonBlockSection) => {
    const asset = (block.kind === "image" || block.kind === "video")
      ? assets.find((item) => item.id === block.assetId)
      : undefined;
    const isSelected = mode === "build" && selectedBlockId === block.id;
    const noteHighlighted = mode === "preview" && highlightedTargets.has(block.id);
    const buttonInteraction = block.kind === "button" ? getButtonClickInteraction(block) : undefined;
    const buttonTargetId = block.kind === "button" ? buttonInteraction?.targetId?.trim() || block.id : undefined;
    const persistedIndex = section.blockIds.indexOf(block.id);
    const authoredBlockLabel = blockLabel(block);
    const blockVariant = normalizeBlockVariant(block.variant);
    const calloutPresentation = block.kind === "callout" ? getCalloutPresentation(block.tone) : undefined;
    const contextLabel = calloutPresentation?.label
      ?? (block.kind === "question" ? `Knowledge check · ${getQuestionTypeLabel(block.questionType)}`
        : block.kind === "image" ? "Visual"
          : block.kind === "video" ? "Video"
            : block.kind === "iframe" ? "Interactive activity"
              : block.kind === "code" && blockVariant === "formula" ? "Equation"
                : undefined);
    const isMediaBlock = block.kind === "image" || block.kind === "video" || block.kind === "iframe";
    const beforeBoundary: BlockInsertionBoundary = {
      sectionId: section.id,
      beforeBlockId: block.id,
      ...(persistedIndex > 0 ? { afterBlockId: section.blockIds[persistedIndex - 1] } : {}),
    };
    const afterBoundary: BlockInsertionBoundary = {
      sectionId: section.id,
      afterBlockId: block.id,
      ...(persistedIndex >= 0 && persistedIndex < section.blockIds.length - 1
        ? { beforeBlockId: section.blockIds[persistedIndex + 1] }
        : {}),
    };
    const insertControl = (boundary: BlockInsertionBoundary, label: string) => mode === "build" && <button
      className="inline-block-insert"
      onClick={(event) => {
        event.stopPropagation();
        onOpenBlockLibrary(boundary);
      }}
      aria-label={label}
    ><i /><span>+</span><i /></button>;

    return <Fragment key={block.id}>
      {index === 0 && insertControl(beforeBoundary, `Insert a block before ${authoredBlockLabel}`)}
      <article
        id={block.id}
        tabIndex={mode === "build" ? 0 : -1}
        className={"content-block " + block.kind + (isSelected ? " selected" : "") + (activeFocus === block.id ? " focus-target" : "") + (activeFocus && activeFocus !== block.id ? " focus-muted" : "") + (noteHighlighted ? " note-highlighted" : "")}
        data-block-kind={block.kind}
        data-block-variant={blockVariant}
        data-block-tone={block.kind === "callout" ? block.tone : undefined}
        data-question-type={block.kind === "question" ? block.questionType : undefined}
        data-authoring-selected={isSelected || undefined}
        data-note-highlighted={noteHighlighted || undefined}
        role={calloutPresentation ? "note" : undefined}
        aria-label={calloutPresentation ? `${calloutPresentation.label}: ${block.title}` : undefined}
        onClick={mode === "build" ? (event: MouseEvent<HTMLElement>) => {
          event.stopPropagation();
          onSelectBlock(block.id);
        } : undefined}
        onKeyDown={mode === "build" ? (event) => {
          if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          onSelectBlock(block.id);
        } : undefined}
        inert={Boolean(activeFocus && activeFocus !== block.id) || undefined}
        aria-hidden={Boolean(activeFocus && activeFocus !== block.id) || undefined}
      >
        {isSelected && <span className="block-tag">{block.kind}</span>}
        {calloutPresentation && <span className="callout-icon" aria-hidden="true">{calloutPresentation.mark}</span>}
        {block.kind === "button" ? <ButtonBlockView
          block={block}
          mode={mode}
          focusActive={buttonInteraction?.action === "focus" && activeFocus === buttonTargetId}
          expanded={buttonInteraction?.action === "toggle-note" && Boolean(buttonTargetId && highlightedTargets.has(buttonTargetId))}
          onActivate={(interaction, trigger) => activateInteraction(block, interaction, trigger)}
        /> : <div className={"block-copy" + (isMediaBlock ? " media-block-copy" : "")}>
          {contextLabel && <span className="block-context-label" aria-hidden="true">{contextLabel}</span>}
          <h3 id={`${block.id}-heading`}>{block.title}</h3>
          <p>{block.body}</p>
          {block.kind === "code" && blockVariant === "formula"
            ? <figure className="formula-display"><figcaption aria-hidden="true">Formula</figcaption><div tabIndex={0} aria-labelledby={`${block.id}-heading`}>{block.source}</div></figure>
            : block.kind === "code" && <div className="code-sample"><span>{block.language} {"·"} display only</span><pre><code>{block.source}</code></pre></div>}
          {block.kind === "question" && <QuestionResponse block={block} mode={mode} />}
        </div>}
        {isMediaBlock && <BlockMedia block={block} asset={asset} mode={mode} />}
        {mode === "preview" && block.kind !== "button" && <BlockInteractionControls
          block={block}
          availableBlockIds={availableBlockIds}
          focusedBlockId={activeFocus}
          highlightedBlockIds={highlightedTargets}
          onActivate={(interaction, trigger) => activateInteraction(block, interaction, trigger)}
        />}
        {isSelected && <div className="block-actions" role="group" aria-label={`Actions for ${authoredBlockLabel}`}>
          <button type="button" disabled={persistedIndex <= 0} aria-label={`Move ${authoredBlockLabel} up`} onClick={(event) => { event.stopPropagation(); moveBlock(section, block, "up"); }}>↑</button>
          <button type="button" disabled={persistedIndex < 0 || persistedIndex === section.blockIds.length - 1} aria-label={`Move ${authoredBlockLabel} down`} onClick={(event) => { event.stopPropagation(); moveBlock(section, block, "down"); }}>↓</button>
          <button type="button" aria-label={`Duplicate ${authoredBlockLabel}`} onClick={(event) => { event.stopPropagation(); duplicate(block, section); }}>Duplicate</button>
          <button type="button" aria-label={`Delete ${authoredBlockLabel}`} onClick={(event) => { event.stopPropagation(); remove(block, section); }}>Delete</button>
        </div>}
      </article>
      {insertControl(afterBoundary, `Insert a block after ${authoredBlockLabel}`)}
    </Fragment>;
  };

  const renderBlockSection = (section: LessonBlockSection) => {
    const orderedBlocks = resolveSectionBlocks(lessonDocument, section);
    const chunks = chunkBlocks(orderedBlocks, section.presentation.mode, section.presentation.itemsPerPage);
    const requestedPage = sectionPages[section.id] ?? 0;
    const activePage = Math.max(0, Math.min(requestedPage, chunks.length - 1));
    const activePageFirstBlock = chunks[activePage]?.[0]?.block;
    const selected = mode === "build" && selectedSectionId === section.id;
    const { headingId, sectionDomId } = getLessonSectionDomIds(section.id);
    const kicker = section.type === "practice" ? "Guided practice" : section.type === "recap" ? "Bring it together" : "Guided lesson";
    const supportingCopy = section.body.trim() || (section.type === "practice"
      ? "Apply the idea with purposeful prompts and feedback."
      : section.type === "recap"
        ? "Consolidate the important ideas before you finish."
        : "Move through each explanation, example and check in order.");
    const navigatePage = (nextPage: number) => {
      if (focused) setInteractionStatus("Reading focus cleared for page navigation.");
      setFocused(null);
      setActiveSectionId(section.id);
      setSectionPage(section.id, Math.max(0, Math.min(chunks.length - 1, nextPage)));
    };

    return <section
      id={sectionDomId}
      key={section.id}
      className={`lesson-teaching-section lesson-${section.type}-section content-layout-${section.presentation.layout}${selected ? " selected" : ""}`}
      data-section-id={section.id}
      data-section-type={section.type}
      data-paging-mode={section.presentation.mode}
      data-content-layout={section.presentation.layout}
      data-page-count={chunks.length}
      data-section-selected={mode === "build" ? (selected ? "true" : "false") : undefined}
      aria-labelledby={headingId}
      onClick={mode === "build" ? (event) => {
        const target = event.target;
        if (target instanceof Element && target.closest("button, a, input, textarea, select, [contenteditable='true']")) return;
        onSelectSection(section.id);
      } : undefined}
    >
      {mode === "build" && <button type="button" className="section-select-handle" aria-pressed={selected} onClick={() => onSelectSection(section.id)}>Section settings</button>}
      <header className="lesson-teaching-header">
        <div><p className="lesson-section-kicker">{kicker}</p><h2 id={headingId} tabIndex={-1}>{section.title}</h2></div>
        <p>{supportingCopy}</p>
      </header>
      {mode === "preview" && activeFocus && <div className="lesson-focus-banner"><span>Reading focus is active</span><button type="button" onClick={() => { setFocused(null); setInteractionStatus("Reading focus cleared."); }}>Exit focus</button></div>}
      {mode === "preview" && section.presentation.mode !== "scroll" && <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">Page {activePage + 1} of {chunks.length}: {activePageFirstBlock ? blockLabel(activePageFirstBlock) : section.title}</p>}
      <div className="lesson-block-flow">
        {chunks.map((chunk, chunkIndex) => <section
          className="lesson-content-chunk lesson-learner-page"
          data-chunk-index={chunkIndex}
          data-page-index={chunkIndex}
          data-page-count={chunks.length}
          role="group"
          aria-label={`${section.title} page ${chunkIndex + 1} of ${chunks.length}`}
          hidden={mode === "preview" && section.presentation.mode !== "scroll" && chunkIndex !== activePage}
          key={chunkIndex}
        >
          {mode === "build" && section.presentation.mode !== "scroll" && <div className="section-chunk-boundary" aria-label={"Learner page " + (chunkIndex + 1)}><span>Page {chunkIndex + 1}</span><i /></div>}
          <div className="lesson-content-chunk-blocks">
            {chunk.length === 0 && mode === "build" && <button className="inline-block-insert" onClick={() => onOpenBlockLibrary({ sectionId: section.id })} aria-label={`Add the first block to ${section.title}`}><i /><span>+</span><i /></button>}
            {chunk.map((item) => renderBlock(item, section))}
          </div>
        </section>)}
      </div>
      {mode === "preview" && section.presentation.mode !== "scroll" && chunks.length > 1 && <nav className="section-pager content-section-pager" aria-label={`${section.title} pages`}>
        <button type="button" disabled={activePage === 0} onClick={() => navigatePage(activePage - 1)}>Previous</button>
        <span>Page {activePage + 1} of {chunks.length}</span>
        <button type="button" disabled={activePage === chunks.length - 1} onClick={() => navigatePage(activePage + 1)}>Next</button>
      </nav>}
    </section>;
  };

  return <section className="canvas">
    <div className="canvas-head">
      <div className="lesson-switcher-wrap lesson-document-summary">
        <span><small>{sections.length} {sections.length === 1 ? "PAGE" : "PAGES"}</small><strong>{lessonDocument.title}</strong></span>
        {mode === "build" && <button type="button" className="lesson-pages-button" onClick={onOpenOutline}>Manage pages</button>}
      </div>
      <div className="canvas-tools">{!settingsOpen && mode === "build" && <button className="show-settings" onClick={onOpenSettings}>Settings</button>}</div>
    </div>
    <div
      ref={frameRef}
      className={"lesson-frame lesson-theme lesson-theme-" + getLessonThemePresetId(theme) + " " + mode + (activeFocus ? " focus-active" : "")}
      style={getLessonThemeStyle(theme)}
      data-lesson-theme={getLessonThemePresetId(theme)}
      inert={Boolean(modalTarget) || undefined}
    >
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{interactionStatus}</p>
      {sections.map((section) => {
        const selected = mode === "build" && selectedSectionId === section.id;
        const { sectionDomId, headingId } = getLessonSectionDomIds(section.id);
        if (section.type === "title") return <LessonTitleSectionPage key={section.id} section={section} lessonTitle={lessonDocument.title} brief={brief} mode={mode} selected={selected} sectionDomId={sectionDomId} headingId={headingId} onSelect={() => onSelectSection(section.id)} />;
        if (section.type === "outcomes") return <LessonOutcomesSectionPage key={section.id} section={section} brief={brief} mode={mode} selected={selected} sectionDomId={sectionDomId} headingId={headingId} activePage={sectionPages[section.id] ?? 0} onPageChange={(page) => { if (focused) setInteractionStatus("Reading focus cleared for page navigation."); setFocused(null); setActiveSectionId(section.id); setSectionPage(section.id, page); }} onSelect={() => onSelectSection(section.id)} />;
        if (section.type === "transition" || section.type === "completion") return <LessonDesignedSectionPage key={section.id} section={section} mode={mode} selected={selected} sectionDomId={sectionDomId} headingId={headingId} onSelect={() => onSelectSection(section.id)} />;
        return renderBlockSection(section);
      })}
    </div>
    {mode === "preview" && <LessonSectionNavigation sections={sections} activeSectionId={resolvedActiveSectionId} onNavigate={navigateSection} />}
    {modalTarget && <LessonActionModal target={modalTarget} asset={modalTargetAsset} theme={theme} opener={modalOpener} onClose={closeActionModal} />}
  </section>;
}
