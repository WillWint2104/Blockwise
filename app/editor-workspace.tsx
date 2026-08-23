"use client";

import { useEffect, useRef, useState } from "react";
import { AiLessonPanel } from "./ai-lesson-panel";
import { mergeAuthoredChange } from "./authored-change";
import { AuthoringContextDrawer, type AuthoringTool } from "./authoring-context-drawer";
import { AuthoringToolRail } from "./authoring-tool-rail";
import { BlockInspector } from "./block-settings-panel";
import { createDefaultBlock } from "./block-registry";
import { ContentSectionInspector } from "./content-section-settings-panel";
import {
  LessonCanvas,
  findBlockPlacement,
  type BlockInsertionLocation,
} from "./lesson-editor-canvas";
import { LessonFileMenu } from "./lesson-file-menu";
import {
  insertBlocksAtBoundary,
  removeSectionContents,
  resolveBlockInsertionBoundary,
  type BlockInsertionBoundary,
  type LessonBlockSection,
} from "./lesson-composition-state";
import { MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS, isEmbeddedImageSource } from "./image-source";
import { OutcomesSectionInspector } from "./outcomes-section-settings-panel";
import { PublishReadinessDialog } from "./publish-readiness-dialog";
import { SimpleSectionInspector } from "./simple-section-settings-panel";
import { TitlePageInspector } from "./title-page-settings-panel";
import {
  createDefaultLessonSection,
  starterLessonDocument,
  validateLessonDocument,
  type AssetIntent,
  type BlockKind,
  type LessonBlock,
  type LessonBrief,
  type LessonDocument,
  type LessonOutcomesPresentation,
  type LessonSection,
  type LessonTitleSection,
} from "./lesson-document";
import {
  LESSON_SECTION_TYPES,
  getAllowedBlockKinds,
  isBlockKindAllowedInSection,
  type LessonSectionType,
} from "./lesson-section-registry";
import {
  addLessonSection,
  assignBlockToSection,
  removeLessonSection,
  reorderLessonSection,
} from "./lesson-section-state";
import { LessonSectionsDrawer, type LessonSectionAuthoringCapabilities } from "./lesson-sections-drawer";
import { applyLessonTheme, type LessonThemePresetId } from "./lesson-themes";
import { applyImageUpload, type PreparedImageUpload } from "./media-authoring";
import { useLessonDraft } from "./use-lesson-draft";
import { WidgetTray } from "./adaptive-widget-tray";

type AuthoringSelection =
  | { kind: "block"; blockId: string }
  | { kind: "section"; sectionId: string };

function titleSection(document: LessonDocument): LessonTitleSection | undefined {
  return document.sections.find((section): section is LessonTitleSection => section.type === "title");
}

function isBlockSection(section: LessonSection): section is LessonBlockSection {
  return section.type === "content" || section.type === "practice" || section.type === "recap";
}

function fallbackBlockSection(document: LessonDocument): LessonBlockSection | undefined {
  return document.sections.find(isBlockSection);
}

function endOfSectionBoundary(section: LessonBlockSection): BlockInsertionBoundary {
  const afterBlockId = section.blockIds.at(-1);
  return {
    sectionId: section.id,
    ...(afterBlockId ? { afterBlockId } : {}),
  };
}

function blockAuthoringLabel(block: LessonBlock | undefined): string {
  if (!block) return "block";
  const authored = block.kind === "button" ? block.label : block.title;
  return authored.trim() || `${block.kind} block`;
}

function getSectionAuthoringCapabilities(
  document: LessonDocument,
  section: LessonSection,
  index: number,
): LessonSectionAuthoringCapabilities {
  const contentCount = document.sections.filter((candidate) => candidate.type === "content").length;
  const pinned = section.type === "title" || section.type === "outcomes" || section.type === "completion";
  const previous = document.sections[index - 1];
  const next = document.sections[index + 1];
  return {
    canRename: true,
    canMoveUp: !pinned && index > 0 && previous?.type !== "title" && previous?.type !== "outcomes",
    canMoveDown: !pinned && index < document.sections.length - 1 && next?.type !== "completion",
    canDelete: section.type !== "title"
      && section.type !== "outcomes"
      && !(section.type === "content" && contentCount <= 1),
  };
}

export function countLessonEmbeddedImageSourceChars(document: LessonDocument): number {
  const sectionChars = document.sections.reduce((total, section) => {
    if (section.type === "title" && isEmbeddedImageSource(section.presentation.cover?.url)) {
      return total + section.presentation.cover.url.length;
    }
    if (section.type === "outcomes" && isEmbeddedImageSource(section.presentation.image?.url)) {
      return total + section.presentation.image.url.length;
    }
    return total;
  }, 0);
  return document.assets.reduce(
    (total, asset) => total + (asset.kind === "image" && isEmbeddedImageSource(asset.url) ? asset.url.length : 0),
    sectionChars,
  );
}

export function lessonImageReplacementFitsBudget(
  document: LessonDocument,
  replacedSource: string | undefined,
  nextSource: string,
): boolean {
  const replacedChars = isEmbeddedImageSource(replacedSource) ? replacedSource.length : 0;
  const nextChars = isEmbeddedImageSource(nextSource) ? nextSource.length : 0;
  return countLessonEmbeddedImageSourceChars(document) - replacedChars + nextChars
    <= MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS;
}

const placeholderAsset = (block: Extract<LessonBlock, { kind: "image" | "video" }>): AssetIntent => block.kind === "image" ? {
  id: block.assetId,
  kind: "image",
  status: "placeholder",
  purpose: "Support this lesson outcome with a purposeful visual.",
  description: "Replace this placeholder from the asset library before publishing.",
  aspectRatio: "16:9",
  altTextDraft: "Draft alternative text required.",
} : {
  id: block.assetId,
  kind: "video",
  status: "placeholder",
  purpose: "Explain or model this concept in a concise lesson clip.",
  description: "Replace this placeholder with the reviewed video source before publishing.",
  aspectRatio: "16:9",
  transcriptRequired: true,
  transcript: "",
};

function nextSectionId(document: LessonDocument, type: LessonSectionType): string {
  const base = `section-${type}`;
  let suffix = 1;
  let candidate = base;
  while (document.sections.some((section) => section.id === candidate)) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

function scrollAuthorSectionIntoView(sectionId: string) {
  if (typeof requestAnimationFrame !== "function") return;
  requestAnimationFrame(() => {
    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-section-id]"))
      .find((element) => element.dataset.sectionId === sectionId);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

export function EditorWorkspace() {
  const {
    document: lessonDocument,
    commit: commitLesson,
    undo,
    redo,
    canUndo,
    canRedo,
    saveState,
    savedAt,
    recoveryNotice,
  } = useLessonDraft(starterLessonDocument);
  const [selection, setSelection] = useState<AuthoringSelection>({
    kind: "block",
    blockId: starterLessonDocument.blocks[0].id,
  });
  const [mode, setMode] = useState<"build" | "preview">("build");
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishReturnFocusElement, setPublishReturnFocusElement] = useState<HTMLElement | null>(null);
  const [activeTool, setActiveTool] = useState<AuthoringTool | null>(null);
  const [insertionCursor, setInsertionCursor] = useState<BlockInsertionLocation | null>(null);
  const [authoringStatus, setAuthoringStatus] = useState("");
  const shareButtonRef = useRef<HTMLButtonElement>(null);
  const activeBlockId = selection.kind === "block" ? selection.blockId : undefined;
  const selectedSection = selection.kind === "section"
    ? lessonDocument.sections.find((section) => section.id === selection.sectionId)
    : undefined;
  const currentBlock = activeBlockId
    ? lessonDocument.blocks.find((block) => block.id === activeBlockId)
    : undefined;
  const currentAsset = currentBlock && (currentBlock.kind === "image" || currentBlock.kind === "video")
    ? lessonDocument.assets.find((asset) => asset.id === currentBlock.assetId)
    : undefined;
  const currentBlockPlacement = currentBlock ? findBlockPlacement(lessonDocument, currentBlock.id) : null;
  const compatibleSectionOptions = currentBlock
    ? lessonDocument.sections.filter((section): section is LessonBlockSection =>
        isBlockSection(section) && isBlockKindAllowedInSection(section.type, currentBlock.kind))
      .map((section) => ({ sectionId: section.id, label: section.title.trim() || `${section.type} page` }))
    : [];
  const validation = validateLessonDocument(lessonDocument);
  const canonicalTitleSection = titleSection(lessonDocument);
  const titleCoverSignature = !canonicalTitleSection?.presentation.cover
    ? "none"
    : isEmbeddedImageSource(canonicalTitleSection.presentation.cover.url)
      ? `embedded:${canonicalTitleSection.presentation.cover.fileName ?? "image"}:${canonicalTitleSection.presentation.cover.url.length}`
      : canonicalTitleSection.presentation.cover.url;

  const fallbackSection = fallbackBlockSection(lessonDocument);
  const fallbackBoundary = fallbackSection ? endOfSectionBoundary(fallbackSection) : null;
  const requestedBoundary = insertionCursor ?? fallbackBoundary;
  const requestedBoundaryResolution = requestedBoundary
    ? resolveBlockInsertionBoundary(lessonDocument, requestedBoundary)
    : null;
  const effectiveBoundary = requestedBoundaryResolution?.ok ? requestedBoundary : fallbackBoundary;
  const effectiveBoundaryResolution = effectiveBoundary
    ? resolveBlockInsertionBoundary(lessonDocument, effectiveBoundary)
    : null;
  const blockLibrarySection = effectiveBoundaryResolution?.ok
    ? effectiveBoundaryResolution.section
    : fallbackSection;
  const allowedBlockKinds = blockLibrarySection
    ? getAllowedBlockKinds(blockLibrarySection.type)
    : [];
  const insertionDestination = effectiveBoundaryResolution?.ok ? (() => {
    const { section, index } = effectiveBoundaryResolution;
    const blocksById = new Map(lessonDocument.blocks.map((block) => [block.id, block]));
    const left = index > 0 ? blocksById.get(section.blockIds[index - 1]) : undefined;
    const right = index < section.blockIds.length ? blocksById.get(section.blockIds[index]) : undefined;
    const positionLabel = left && right
      ? `Between ${blockAuthoringLabel(left)} and ${blockAuthoringLabel(right)}`
      : right
        ? `Before ${blockAuthoringLabel(right)}`
        : left
          ? `After ${blockAuthoringLabel(left)}`
          : "At the start of this page";
    return { sectionId: section.id, sectionTitle: section.title, positionLabel };
  })() : undefined;

  const prepareInsertionAfterSelection = () => {
    if (selection.kind === "block") {
      const placement = findBlockPlacement(lessonDocument, selection.blockId);
      if (placement) {
        setInsertionCursor({
          sectionId: placement.section.id,
          afterBlockId: selection.blockId,
          ...(placement.blockIndex < placement.section.blockIds.length - 1
            ? { beforeBlockId: placement.section.blockIds[placement.blockIndex + 1] }
            : {}),
        });
        return;
      }
    }
    if (selection.kind === "section") {
      const section = lessonDocument.sections.find((candidate) => candidate.id === selection.sectionId);
      if (section && isBlockSection(section)) {
        setInsertionCursor(endOfSectionBoundary(section));
        return;
      }
    }
    setInsertionCursor(fallbackBoundary);
  };

  useEffect(() => {
    if (!insertionCursor || requestedBoundaryResolution?.ok) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setInsertionCursor(fallbackBoundary);
      if (fallbackSection) {
        setAuthoringStatus(`The previous insertion point no longer exists. New blocks will be added to ${fallbackSection.title}.`);
      }
    });
    return () => { cancelled = true; };
  }, [fallbackBoundary, fallbackSection, insertionCursor, requestedBoundaryResolution]);

  useEffect(() => {
    const selectionIsValid = selection.kind === "block"
      ? Boolean(lessonDocument.blocks.some((block) => block.id === selection.blockId)
        && findBlockPlacement(lessonDocument, selection.blockId))
      : lessonDocument.sections.some((section) => section.id === selection.sectionId);
    if (selectionIsValid) return;
    const firstAssignedBlockId = lessonDocument.sections.flatMap((section) => section.blockIds)
      .find((blockId) => lessonDocument.blocks.some((block) => block.id === blockId));
    const firstSectionId = lessonDocument.sections[0]?.id;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (firstAssignedBlockId) {
        setSelection({ kind: "block", blockId: firstAssignedBlockId });
        setAuthoringStatus("The previous selection no longer exists. Selected the first available block.");
      } else if (firstSectionId) {
        setSelection({ kind: "section", sectionId: firstSectionId });
        setAuthoringStatus("The previous selection no longer exists. Selected the first available page.");
      }
    });
    return () => { cancelled = true; };
  }, [lessonDocument, selection]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (publishOpen) return;
      const key = event.key.toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;
      if (mode === "build" && modifier && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
        return;
      }
      if (mode === "build" && modifier && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      const target = event.target as HTMLElement;
      if (target.matches("input, textarea, select, [contenteditable='true']")) return;
      if (key === "o" && mode === "build") setActiveTool((value) => value === "pages" ? null : "pages");
      if ((event.key === "/" || (modifier && key === "k")) && mode === "build") {
        event.preventDefault();
        prepareInsertionAfterSelection();
        setActiveTool("blocks");
      }
      if (event.key === "Escape") setActiveTool(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const selectBlock = (blockId: string) => {
    setSelection({ kind: "block", blockId });
    setSettingsOpen(true);
    setActiveTool(null);
  };

  const selectSection = (sectionId: string) => {
    setSelection({ kind: "section", sectionId });
    setSettingsOpen(true);
    setActiveTool(null);
    scrollAuthorSectionIntoView(sectionId);
  };

  const updateBlock = (updatedBlock: LessonBlock, historyGroup?: string) => {
    const previousBlock = lessonDocument.blocks.find((block) => block.id === updatedBlock.id);
    if (!previousBlock) return;
    commitLesson((current) => ({
      ...current,
      blocks: current.blocks.map((block) => block.id === updatedBlock.id
        ? mergeAuthoredChange(block, previousBlock, updatedBlock)
        : block),
    }), historyGroup ? `block:${updatedBlock.id}:${historyGroup}` : undefined);
  };

  const updateAsset = (updatedAsset: AssetIntent, historyGroup?: string) => {
    const previousAsset = lessonDocument.assets.find((asset) => asset.id === updatedAsset.id);
    if (!previousAsset) return;
    commitLesson((current) => ({
      ...current,
      assets: current.assets.map((asset) => asset.id === updatedAsset.id
        ? mergeAuthoredChange(asset, previousAsset, updatedAsset)
        : asset),
    }), historyGroup ? `asset:${updatedAsset.id}:${historyGroup}` : undefined);
  };

  const updateSection = (updatedSection: LessonSection, historyGroup = "content") => {
    const previousSection = lessonDocument.sections.find((section) => section.id === updatedSection.id);
    if (!previousSection) return;
    commitLesson((current) => {
      let mergedTitle: string | undefined;
      const sections = current.sections.map((section) => {
        if (section.id !== updatedSection.id) return section;
        const merged = mergeAuthoredChange(section, previousSection, updatedSection);
        if (merged.type === "title") mergedTitle = merged.title;
        return merged;
      });
      return {
        ...current,
        ...(mergedTitle !== undefined ? { title: mergedTitle } : {}),
        sections,
      };
    }, `section:${updatedSection.id}:${historyGroup}`);
  };

  const moveSelectedBlockToSection = (destinationSectionId: string) => {
    const blockId = currentBlock?.id;
    if (!blockId) return;
    let movedBlockLabel = "block";
    let destinationLabel = "page";
    let moved = false;
    let error: string | undefined;
    commitLesson((current) => {
      const block = current.blocks.find((candidate) => candidate.id === blockId);
      const destination = current.sections.find((section) => section.id === destinationSectionId);
      if (!block || !destination || !isBlockSection(destination)) {
        error = "That block or destination page is no longer available.";
        return current;
      }
      if (!isBlockKindAllowedInSection(destination.type, block.kind)) {
        error = `${block.kind} blocks are not allowed on ${destination.title}.`;
        return current;
      }
      if (destination.blockIds.includes(blockId)) return current;
      try {
        const nextDocument = assignBlockToSection(current, blockId, destination.id, destination.blockIds.length);
        movedBlockLabel = blockAuthoringLabel(block);
        destinationLabel = destination.title.trim() || `${destination.type} page`;
        moved = true;
        return nextDocument;
      } catch (caught) {
        error = caught instanceof Error ? caught.message : "Could not move this block.";
        return current;
      }
    });
    if (error) {
      setAuthoringStatus(error);
      return;
    }
    if (!moved) return;
    setInsertionCursor({ sectionId: destinationSectionId, afterBlockId: blockId });
    setAuthoringStatus(`Moved ${movedBlockLabel} to ${destinationLabel}.`);
    scrollAuthorSectionIntoView(destinationSectionId);
  };

  const saveBrief = (brief: LessonBrief) => commitLesson((current) => ({ ...current, brief }));

  const importDocument = (document: LessonDocument) => {
    commitLesson(document);
    setSelection(document.blocks[0]
      ? { kind: "block", blockId: document.blocks[0].id }
      : { kind: "section", sectionId: document.sections[0]?.id ?? "section-title" });
    setMode("build");
    setSettingsOpen(true);
    setActiveTool(null);
    setAiOpen(false);
  };

  const toggleTool = (tool: AuthoringTool) => {
    if (activeTool === tool) {
      setActiveTool(null);
      return;
    }
    if (tool === "blocks") prepareInsertionAfterSelection();
    setActiveTool(tool);
  };

  const openBlockLibrary = (location: BlockInsertionLocation) => {
    setInsertionCursor(location);
    setActiveTool("blocks");
  };

  const insertBlocks = (kinds: readonly BlockKind[]) => {
    if (!kinds.length) return;
    const newBlocks = kinds.map((kind) => createDefaultBlock(kind));
    const newAssets = newBlocks.flatMap((block) => block.kind === "image" || block.kind === "video"
      ? [placeholderAsset(block)]
      : []);
    const capturedBoundary = effectiveBoundary;
    let result: ReturnType<typeof insertBlocksAtBoundary> | undefined;
    commitLesson((current) => {
      const boundary = capturedBoundary ?? (() => {
        const section = fallbackBlockSection(current);
        return section ? endOfSectionBoundary(section) : null;
      })();
      if (!boundary) return current;
      result = insertBlocksAtBoundary(current, boundary, newBlocks, newAssets);
      return result.document;
    });
    if (!result || !result.ok) {
      setAuthoringStatus(result?.error ?? "Add a content, practice, or recap page before inserting blocks.");
      return;
    }
    const lastBlockId = result.insertedBlockIds.at(-1);
    if (!lastBlockId) return;
    setInsertionCursor(result.boundary);
    setSelection({ kind: "block", blockId: lastBlockId });
    setSettingsOpen(true);
    setAuthoringStatus(newBlocks.length === 1
      ? `Added ${blockAuthoringLabel(newBlocks[0])} to ${blockLibrarySection?.title ?? "the lesson"}.`
      : `Added a ${newBlocks.length}-block teaching pattern to ${blockLibrarySection?.title ?? "the lesson"}.`);
  };

  const insertBlock = (kind: BlockKind) => insertBlocks([kind]);

  const changeTheme = (presetId: LessonThemePresetId) => {
    commitLesson((current) => applyLessonTheme(current, presetId));
  };

  const changeOutcomes = (outcomes: string[]) => {
    commitLesson((current) => ({ ...current, brief: { ...current.brief, outcomes } }), "lesson:outcomes");
  };

  const changeOutcomeStructure = (outcomes: string[], presentation: LessonOutcomesPresentation) => {
    const section = lessonDocument.sections.find((candidate) => candidate.type === "outcomes");
    if (!section) return;
    commitLesson((current) => ({
      ...current,
      brief: { ...current.brief, outcomes },
      sections: current.sections.map((candidate) => candidate.id === section.id && candidate.type === "outcomes"
        ? { ...candidate, presentation: { ...candidate.presentation, ...presentation, variant: "outcome-overview" } }
        : candidate),
    }), "lesson:outcome-structure");
  };

  const attachSelectedImage = (upload: PreparedImageUpload): void | string => {
    const blockId = currentBlock?.kind === "image" ? currentBlock.id : undefined;
    const assetId = currentBlock?.kind === "image" ? currentBlock.assetId : undefined;
    if (!blockId || !assetId || !currentAsset) {
      return "Select an image block before attaching an image.";
    }
    let error: string | undefined;
    commitLesson((current) => {
      const block = current.blocks.find((candidate) => candidate.id === blockId);
      const asset = current.assets.find((candidate) => candidate.id === assetId);
      if (!block || block.kind !== "image" || block.assetId !== assetId || !asset) {
        error = "That image block is no longer available. Select it and try again.";
        return current;
      }
      if (!lessonImageReplacementFitsBudget(current, asset.url, upload.url)) {
        error = "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
        return current;
      }
      const result = applyImageUpload(asset, upload);
      if (!result.ok) {
        error = result.error;
        return current;
      }
      return {
        ...current,
        assets: current.assets.map((candidate) => candidate.id === assetId ? result.asset : candidate),
      };
    }, `asset:${assetId}:source`);
    return error;
  };

  const removeSelectedImage = () => {
    const assetId = currentBlock?.kind === "image" ? currentBlock.assetId : undefined;
    if (!assetId) return;
    commitLesson((current) => ({
      ...current,
      assets: current.assets.map((asset) => asset.id === assetId && asset.kind === "image"
        ? { ...asset, status: "placeholder", url: undefined, fileName: undefined }
        : asset),
    }), `asset:${assetId}:source`);
  };

  const attachHeroImage = (upload: PreparedImageUpload): void | string => {
    let error: string | undefined;
    commitLesson((current) => {
      const section = titleSection(current);
      if (!section) {
        error = "Add a title page before attaching a cover image.";
        return current;
      }
      const currentCover = section.presentation.cover;
      if (!lessonImageReplacementFitsBudget(current, currentCover?.url, upload.url)) {
        error = "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
        return current;
      }
      return {
        ...current,
        sections: current.sections.map((candidate) => candidate.id === section.id
          ? {
              ...section,
              presentation: {
                ...section.presentation,
                cover: {
                  url: upload.url,
                  fileName: upload.fileName,
                  focalPosition: currentCover?.focalPosition ?? "center",
                },
              },
            }
          : candidate),
      };
    }, "section:title:cover");
    return error;
  };

  const removeHeroImage = () => {
    commitLesson((current) => {
      const section = titleSection(current);
      if (!section?.presentation.cover) return current;
      const presentation = { ...section.presentation };
      delete presentation.cover;
      return {
        ...current,
        sections: current.sections.map((candidate) => candidate.id === section.id
          ? { ...section, presentation }
          : candidate),
      };
    }, "section:title:cover");
  };

  const attachOutcomesImage = (upload: PreparedImageUpload): void | string => {
    let error: string | undefined;
    commitLesson((current) => {
      const section = current.sections.find((candidate) => candidate.type === "outcomes");
      if (!section) {
        error = "Add a learning outcomes page before attaching an image.";
        return current;
      }
      const currentImage = section.presentation.image;
      if (!lessonImageReplacementFitsBudget(current, currentImage?.url, upload.url)) {
        error = "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
        return current;
      }
      return {
        ...current,
        sections: current.sections.map((candidate) => candidate.id === section.id
          ? {
              ...section,
              presentation: {
                ...section.presentation,
                image: {
                  url: upload.url,
                  fileName: upload.fileName,
                  altText: currentImage?.altText ?? "",
                  placement: currentImage?.placement ?? "right",
                },
              },
            }
          : candidate),
      };
    }, "section:outcomes:image");
    return error;
  };

  const removeOutcomesImage = () => {
    commitLesson((current) => {
      const section = current.sections.find((candidate) => candidate.type === "outcomes");
      if (!section?.presentation.image) return current;
      const presentation = { ...section.presentation };
      delete presentation.image;
      return {
        ...current,
        sections: current.sections.map((candidate) => candidate.id === section.id
          ? { ...section, presentation }
          : candidate),
      };
    }, "section:outcomes:image");
  };

  const addableSectionTypes = LESSON_SECTION_TYPES.filter((type) => {
    if (type === "title" || type === "outcomes" || type === "completion") {
      return !lessonDocument.sections.some((section) => section.type === type);
    }
    return true;
  });

  const getSectionCapabilities = (section: LessonSection, index: number) =>
    getSectionAuthoringCapabilities(lessonDocument, section, index);

  const addSection = (type: LessonSectionType, afterSectionId?: string) => {
    let addedId: string | undefined;
    let addedTitle = "page";
    commitLesson((current) => {
      const id = nextSectionId(current, type);
      const section = createDefaultLessonSection(type, id);
      if (type === "transition") section.body = "Introduce the next phase of learning.";
      if (type === "completion") section.body = "Review what you achieved and choose your next step.";
      let index = afterSectionId
        ? current.sections.findIndex((candidate) => candidate.id === afterSectionId) + 1
        : current.sections.length;
      if (index < 0) index = current.sections.length;
      if (type === "title") index = 0;
      else if (type === "outcomes") {
        const titleIndex = current.sections.findIndex((candidate) => candidate.type === "title");
        index = titleIndex >= 0 ? titleIndex + 1 : 0;
      } else if (type === "completion") index = current.sections.length;
      else {
        const completionIndex = current.sections.findIndex((candidate) => candidate.type === "completion");
        if (completionIndex >= 0) index = Math.min(index, completionIndex);
        const lastIntroIndex = Math.max(
          current.sections.findIndex((candidate) => candidate.type === "title"),
          current.sections.findIndex((candidate) => candidate.type === "outcomes"),
        );
        index = Math.max(lastIntroIndex + 1, index);
      }
      addedId = id;
      addedTitle = section.title;
      return addLessonSection(current, section, index);
    });
    if (!addedId) return;
    setSelection({ kind: "section", sectionId: addedId });
    setSettingsOpen(true);
    setActiveTool(null);
    setAuthoringStatus(`Added ${addedTitle}.`);
    scrollAuthorSectionIntoView(addedId);
  };

  const renameSection = (sectionId: string, title: string) => {
    const section = lessonDocument.sections.find((candidate) => candidate.id === sectionId);
    if (!section) return;
    updateSection({ ...section, title }, "title");
  };

  const moveSection = (sectionId: string, direction: "up" | "down") => {
    let movedTitle: string | undefined;
    let nextPosition = -1;
    commitLesson((current) => {
      const index = current.sections.findIndex((section) => section.id === sectionId);
      if (index < 0) return current;
      const section = current.sections[index];
      const capabilities = getSectionAuthoringCapabilities(current, section, index);
      if ((direction === "up" && !capabilities.canMoveUp) || (direction === "down" && !capabilities.canMoveDown)) {
        return current;
      }
      movedTitle = section.title;
      nextPosition = index + (direction === "up" ? -1 : 1);
      return reorderLessonSection(current, sectionId, nextPosition);
    });
    if (movedTitle) setAuthoringStatus(`Moved ${movedTitle} to page ${nextPosition + 1}.`);
  };

  const deleteSection = (sectionId: string) => {
    let nextSectionId: string | undefined;
    let removedTitle: string | undefined;
    commitLesson((current) => {
      const index = current.sections.findIndex((section) => section.id === sectionId);
      if (index < 0 || !getSectionAuthoringCapabilities(current, current.sections[index], index).canDelete) {
        return current;
      }
      const removedSection = current.sections[index];
      const withoutContents = removeSectionContents(current, sectionId);
      if (!withoutContents.ok) return current;
      const nextDocument = removeLessonSection(withoutContents.document, sectionId);
      removedTitle = removedSection.title;
      nextSectionId = nextDocument.sections[Math.min(index, nextDocument.sections.length - 1)]?.id;
      return nextDocument;
    });
    if (nextSectionId) setSelection({ kind: "section", sectionId: nextSectionId });
    if (removedTitle) setAuthoringStatus(`Deleted ${removedTitle} and its blocks. Use Undo to restore them.`);
  };

  const saveLabel = saveState === "restoring"
    ? "Restoring..."
    : saveState === "saving"
      ? "Saving..."
      : saveState === "error"
        ? "Local save unavailable"
        : "Saved locally";
  const saveTitle = savedAt ? `Device copy saved ${new Date(savedAt).toLocaleString()}` : recoveryNotice;
  const openPublish = (returnFocusElement?: HTMLElement | null) => {
    setActiveTool(null);
    setAiOpen(false);
    setPublishReturnFocusElement(returnFocusElement ?? shareButtonRef.current);
    setPublishOpen(true);
  };

  return <main className="app-shell">
    <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{authoringStatus}</p>
    <header className="topbar">
      <div className="brand-mark">B</div>
      <div className="course-identity"><span className="eyebrow">BLOCKWISE LESSON</span><strong>{lessonDocument.title}</strong><span className={`save-state ${saveState}`} title={saveTitle}><i /> {saveLabel}</span></div>
      <div className="top-actions">
        <span className={validation.ok ? "schema-state" : "schema-state needs-review"} title={validation.ok ? "This lesson conforms to the current Blockwise document contract" : "This draft needs attention before publishing"}>{validation.ok ? `✓ Schema ${lessonDocument.schemaVersion}` : "! Needs review"}</span>
        <button className="ai-launch" onClick={() => { setActiveTool(null); setAiOpen(true); }}><span aria-hidden="true">✦</span> AI lesson</button>
        <LessonFileMenu document={lessonDocument} recoveryNotice={recoveryNotice} onImport={importDocument} onRequestPublish={openPublish} />
        <button className="icon-button" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" onClick={undo} disabled={!canUndo}>↶</button>
        <button className="icon-button" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" onClick={redo} disabled={!canRedo}>↷</button>
        <div className="mode-toggle"><button className={mode === "build" ? "active" : ""} onClick={() => setMode("build")}>Build</button><button className={mode === "preview" ? "active" : ""} onClick={() => { setMode("preview"); setActiveTool(null); }}>Preview</button></div>
        <button ref={shareButtonRef} className="share-button" aria-haspopup="dialog" aria-expanded={publishOpen} onClick={(event) => openPublish(event.currentTarget)}>Share</button>
        <button className="avatar" aria-label="Account profile">WW</button>
      </div>
    </header>
    <div className={`workspace ${mode} ${settingsOpen && mode === "build" ? "settings-visible" : ""}`}>
      {mode === "build" && <AuthoringToolRail activeTool={activeTool} onSelect={toggleTool} />}
      {mode === "build" && activeTool !== "pages" && <AuthoringContextDrawer
        activeTool={activeTool}
        theme={lessonDocument.theme}
        allowedBlockKinds={allowedBlockKinds}
        onThemeChange={changeTheme}
        onClose={() => setActiveTool(null)}
        onInsertBlock={insertBlock}
        onInsertBlocks={insertBlocks}
        insertionDestination={insertionDestination}
        onOpenAi={() => { setActiveTool(null); setAiOpen(true); }}
        selectedBlock={currentBlock}
      />}
      {mode === "build" && activeTool === "pages" && <aside className="authoring-context-drawer authoring-context-sections"><div className="authoring-context-body"><LessonSectionsDrawer
        sections={lessonDocument.sections}
        selectedSectionId={selectedSection?.id}
        addableSectionTypes={addableSectionTypes}
        getCapabilities={getSectionCapabilities}
        onSelect={selectSection}
        onAdd={addSection}
        onRename={renameSection}
        onMove={moveSection}
        onDelete={deleteSection}
        onClose={() => setActiveTool(null)}
      /></div></aside>}
      <LessonCanvas
        document={lessonDocument}
        mode={mode}
        selectedBlockId={activeBlockId}
        selectedSectionId={selectedSection?.id}
        settingsOpen={settingsOpen}
        onSelectSection={selectSection}
        onAttachHeroImage={attachHeroImage}
        onRemoveHeroImage={removeHeroImage}
        onAttachSelectedImage={attachSelectedImage}
        onRemoveSelectedImage={removeSelectedImage}
        onSelectBlock={selectBlock}
        onSetDocument={commitLesson}
        onOpenOutline={() => setActiveTool("pages")}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenBlockLibrary={openBlockLibrary}
      />
      {mode === "build" && settingsOpen && (selection.kind === "section"
        ? selectedSection?.type === "title"
          ? <TitlePageInspector
              key={titleCoverSignature + ":" + (selectedSection.presentation.cover?.focalPosition ?? "center")}
              section={selectedSection}
              onSectionChange={(section) => updateSection(section)}
              onAttachImage={attachHeroImage}
              onClose={() => setSettingsOpen(false)}
            />
          : selectedSection?.type === "outcomes"
            ? <OutcomesSectionInspector
                section={selectedSection}
                onSectionChange={(section) => updateSection(section)}
                outcomes={lessonDocument.brief.outcomes}
                onOutcomesChange={changeOutcomes}
                onOutcomeStructureChange={changeOutcomeStructure}
                onAttachImage={attachOutcomesImage}
                onRemoveImage={removeOutcomesImage}
                onClose={() => setSettingsOpen(false)}
              />
            : selectedSection?.type === "content" || selectedSection?.type === "practice" || selectedSection?.type === "recap"
              ? <ContentSectionInspector
                  section={selectedSection}
                  onSectionChange={(section) => updateSection(section)}
                  onClose={() => setSettingsOpen(false)}
                />
              : selectedSection?.type === "transition" || selectedSection?.type === "completion"
                ? <SimpleSectionInspector section={selectedSection} onSectionChange={(section) => updateSection(section)} onClose={() => setSettingsOpen(false)} />
                : null
        : <BlockInspector
            block={currentBlock}
            availableBlocks={lessonDocument.blocks}
            asset={currentAsset}
            currentSectionId={currentBlockPlacement?.section.id}
            compatibleSectionOptions={compatibleSectionOptions}
            onMove={moveSelectedBlockToSection}
            onUpdate={updateBlock}
            onUpdateAsset={updateAsset}
            onAttachImage={attachSelectedImage}
            onRemoveImage={removeSelectedImage}
            onClose={() => setSettingsOpen(false)}
          />)}
    </div>
    <WidgetTray widgets={lessonDocument.widgets} />
    {aiOpen && <AiLessonPanel open document={lessonDocument} onClose={() => setAiOpen(false)} onImport={importDocument} onSaveBrief={saveBrief} />}
    {publishOpen && <PublishReadinessDialog open document={lessonDocument} onClose={() => setPublishOpen(false)} returnFocusElement={publishReturnFocusElement} />}
  </main>;
}
