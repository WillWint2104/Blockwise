"use client";

import { useEffect, useRef, useState } from "react";
import { AiLessonPanel } from "./ai-lesson-panel";
import { AuthoringContextDrawer, type AuthoringTool } from "./authoring-context-drawer";
import { AuthoringToolRail } from "./authoring-tool-rail";
import { removeBlockAndClearInteractionTargets } from "./block-interaction-state";
import { BlockInspector } from "./block-settings-panel";
import { createDefaultBlock } from "./block-registry";
import { ContentSectionInspector } from "./content-section-settings-panel";
import {
  LessonCanvas,
  findBlockPlacement,
  type BlockInsertionLocation,
} from "./lesson-editor-canvas";
import { LessonFileMenu } from "./lesson-file-menu";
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
  const validation = validateLessonDocument(lessonDocument);
  const canonicalTitleSection = titleSection(lessonDocument);
  const titleCoverSignature = !canonicalTitleSection?.presentation.cover
    ? "none"
    : isEmbeddedImageSource(canonicalTitleSection.presentation.cover.url)
      ? `embedded:${canonicalTitleSection.presentation.cover.fileName ?? "image"}:${canonicalTitleSection.presentation.cover.url.length}`
      : canonicalTitleSection.presentation.cover.url;

  const fallbackBlockSection = () => lessonDocument.sections.find((section) =>
    section.type === "content" || section.type === "practice" || section.type === "recap");
  const blockLibrarySection = lessonDocument.sections.find(
    (section) => section.id === insertionCursor?.sectionId,
  ) ?? fallbackBlockSection();
  const allowedBlockKinds = blockLibrarySection
    ? getAllowedBlockKinds(blockLibrarySection.type)
    : [];

  const prepareInsertionAfterSelection = () => {
    if (selection.kind === "block") {
      const placement = findBlockPlacement(lessonDocument, selection.blockId);
      if (placement) {
        setInsertionCursor({ sectionId: placement.section.id, index: placement.blockIndex + 1 });
        return;
      }
    }
    if (selection.kind === "section") {
      const section = lessonDocument.sections.find((candidate) => candidate.id === selection.sectionId);
      if (section && (section.type === "content" || section.type === "practice" || section.type === "recap")) {
        setInsertionCursor({ sectionId: section.id, index: section.blockIds.length });
        return;
      }
    }
    const fallback = fallbackBlockSection();
    setInsertionCursor(fallback ? { sectionId: fallback.id, index: fallback.blockIds.length } : null);
  };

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

  const updateBlock = (updatedBlock: LessonBlock, historyGroup?: string) => commitLesson({
    ...lessonDocument,
    blocks: lessonDocument.blocks.map((block) => block.id === updatedBlock.id ? updatedBlock : block),
  }, historyGroup ? `block:${updatedBlock.id}:${historyGroup}` : undefined);

  const updateAsset = (updatedAsset: AssetIntent, historyGroup?: string) => commitLesson({
    ...lessonDocument,
    assets: lessonDocument.assets.map((asset) => asset.id === updatedAsset.id ? updatedAsset : asset),
  }, historyGroup ? `asset:${updatedAsset.id}:${historyGroup}` : undefined);

  const updateSection = (updatedSection: LessonSection, historyGroup = "content") => {
    commitLesson({
      ...lessonDocument,
      ...(updatedSection.type === "title" ? { title: updatedSection.title } : {}),
      sections: lessonDocument.sections.map((section) => section.id === updatedSection.id ? updatedSection : section),
    }, `section:${updatedSection.id}:${historyGroup}`);
  };

  const saveBrief = (brief: LessonBrief) => commitLesson({ ...lessonDocument, brief });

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
    const fallback = fallbackBlockSection();
    let location = insertionCursor ?? (fallback ? { sectionId: fallback.id, index: fallback.blockIds.length } : null);
    if (!location) return;
    let nextDocument = lessonDocument;
    let lastBlock: LessonBlock | undefined;

    kinds.forEach((kind) => {
      const insertion = location;
      if (!insertion) return;
      const target = nextDocument.sections.find((section) => section.id === insertion.sectionId);
      if (!target || !isBlockKindAllowedInSection(target.type, kind)) return;
      const block = createDefaultBlock(kind);
      const assets = block.kind === "image" || block.kind === "video"
        ? [...nextDocument.assets, placeholderAsset(block)]
        : nextDocument.assets;
      nextDocument = assignBlockToSection(
        { ...nextDocument, assets, blocks: [...nextDocument.blocks, block] },
        block.id,
        target.id,
        Math.max(0, Math.min(insertion.index, target.blockIds.length)),
      );
      location = { sectionId: target.id, index: insertion.index + 1 };
      lastBlock = block;
    });

    if (!lastBlock) return;
    setInsertionCursor(location);
    commitLesson(nextDocument);
    setSelection({ kind: "block", blockId: lastBlock.id });
    setSettingsOpen(true);
  };

  const insertBlock = (kind: BlockKind) => insertBlocks([kind]);

  const changeTheme = (presetId: LessonThemePresetId) => {
    commitLesson(applyLessonTheme(lessonDocument, presetId));
  };

  const changeOutcomes = (outcomes: string[]) => {
    commitLesson({ ...lessonDocument, brief: { ...lessonDocument.brief, outcomes } }, "lesson:outcomes");
  };

  const changeOutcomeStructure = (outcomes: string[], presentation: LessonOutcomesPresentation) => {
    const section = lessonDocument.sections.find((candidate) => candidate.type === "outcomes");
    if (!section) return;
    commitLesson({
      ...lessonDocument,
      brief: { ...lessonDocument.brief, outcomes },
      sections: lessonDocument.sections.map((candidate) => candidate.id === section.id
        ? { ...section, presentation: { ...section.presentation, ...presentation, variant: "outcome-overview" } }
        : candidate),
    }, "lesson:outcome-structure");
  };

  const attachSelectedImage = (upload: PreparedImageUpload): void | string => {
    if (!currentBlock || currentBlock.kind !== "image" || !currentAsset) {
      return "Select an image block before attaching an image.";
    }
    if (!lessonImageReplacementFitsBudget(lessonDocument, currentAsset.url, upload.url)) {
      return "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
    }
    const result = applyImageUpload(currentAsset, upload);
    if (!result.ok) return result.error;
    updateAsset(result.asset, "source");
  };

  const removeSelectedImage = () => {
    if (!currentBlock || currentBlock.kind !== "image" || !currentAsset) return;
    updateAsset({ ...currentAsset, status: "placeholder", url: undefined, fileName: undefined }, "source");
  };

  const attachHeroImage = (upload: PreparedImageUpload): void | string => {
    const section = titleSection(lessonDocument);
    if (!section) return "Add a title page before attaching a cover image.";
    const currentCover = section.presentation.cover;
    if (!lessonImageReplacementFitsBudget(lessonDocument, currentCover?.url, upload.url)) {
      return "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
    }
    updateSection({
      ...section,
      presentation: {
        ...section.presentation,
        cover: {
          url: upload.url,
          fileName: upload.fileName,
          focalPosition: currentCover?.focalPosition ?? "center",
        },
      },
    }, "cover");
  };

  const removeHeroImage = () => {
    const section = titleSection(lessonDocument);
    if (!section) return;
    const presentation = { ...section.presentation };
    delete presentation.cover;
    updateSection({ ...section, presentation }, "cover");
  };

  const attachOutcomesImage = (upload: PreparedImageUpload): void | string => {
    const section = lessonDocument.sections.find((candidate) => candidate.type === "outcomes");
    if (!section) return "Add a learning outcomes page before attaching an image.";
    const currentImage = section.presentation.image;
    if (!lessonImageReplacementFitsBudget(lessonDocument, currentImage?.url, upload.url)) {
      return "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
    }
    updateSection({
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
    }, "image");
  };

  const removeOutcomesImage = () => {
    const section = lessonDocument.sections.find((candidate) => candidate.type === "outcomes");
    if (!section) return;
    const presentation = { ...section.presentation };
    delete presentation.image;
    updateSection({ ...section, presentation }, "image");
  };

  const addableSectionTypes = LESSON_SECTION_TYPES.filter((type) => {
    if (type === "title" || type === "outcomes" || type === "completion") {
      return !lessonDocument.sections.some((section) => section.type === type);
    }
    return true;
  });

  const getSectionCapabilities = (section: LessonSection, index: number): LessonSectionAuthoringCapabilities => {
    const contentCount = lessonDocument.sections.filter((candidate) => candidate.type === "content").length;
    const pinned = section.type === "title" || section.type === "outcomes" || section.type === "completion";
    const next = lessonDocument.sections[index + 1];
    return {
      canRename: true,
      canMoveUp: !pinned && index > 2,
      canMoveDown: !pinned && index < lessonDocument.sections.length - 1 && next?.type !== "completion",
      canDelete: section.type !== "title"
        && section.type !== "outcomes"
        && !(section.type === "content" && contentCount <= 1),
    };
  };

  const addSection = (type: LessonSectionType, afterSectionId?: string) => {
    const id = nextSectionId(lessonDocument, type);
    const section = createDefaultLessonSection(type, id);
    if (type === "transition") section.body = "Introduce the next phase of learning.";
    if (type === "completion") section.body = "Review what you achieved and choose your next step.";
    let index = afterSectionId
      ? lessonDocument.sections.findIndex((candidate) => candidate.id === afterSectionId) + 1
      : lessonDocument.sections.length;
    if (type === "title") index = 0;
    else if (type === "outcomes") index = Math.min(1, lessonDocument.sections.length);
    else if (type === "completion") index = lessonDocument.sections.length;
    else {
      const completionIndex = lessonDocument.sections.findIndex((candidate) => candidate.type === "completion");
      if (completionIndex >= 0) index = Math.min(index, completionIndex);
      index = Math.max(2, index);
    }
    commitLesson(addLessonSection(lessonDocument, section, index));
    setSelection({ kind: "section", sectionId: id });
    setSettingsOpen(true);
    setActiveTool(null);
    scrollAuthorSectionIntoView(id);
  };

  const renameSection = (sectionId: string, title: string) => {
    const section = lessonDocument.sections.find((candidate) => candidate.id === sectionId);
    if (!section) return;
    updateSection({ ...section, title }, "title");
  };

  const moveSection = (sectionId: string, direction: "up" | "down") => {
    const index = lessonDocument.sections.findIndex((section) => section.id === sectionId);
    if (index < 0) return;
    const capabilities = getSectionCapabilities(lessonDocument.sections[index], index);
    if ((direction === "up" && !capabilities.canMoveUp) || (direction === "down" && !capabilities.canMoveDown)) return;
    commitLesson(reorderLessonSection(lessonDocument, sectionId, index + (direction === "up" ? -1 : 1)));
  };

  const deleteSection = (sectionId: string) => {
    const index = lessonDocument.sections.findIndex((section) => section.id === sectionId);
    if (index < 0 || !getSectionCapabilities(lessonDocument.sections[index], index).canDelete) return;
    const removedSection = lessonDocument.sections[index];
    const removedBlockIds = new Set(removedSection.blockIds);
    const removedAssetIds = new Set(lessonDocument.blocks.flatMap((block) =>
      removedBlockIds.has(block.id) && (block.kind === "image" || block.kind === "video")
        ? [block.assetId]
        : []));
    const nextBlocks = removedSection.blockIds.reduce(
      (current, blockId) => removeBlockAndClearInteractionTargets(current, blockId),
      lessonDocument.blocks,
    );
    const retainedAssetIds = new Set(nextBlocks.flatMap((block) =>
      block.kind === "image" || block.kind === "video" ? [block.assetId] : []));
    const nextAssets = lessonDocument.assets.filter((asset) =>
      !removedAssetIds.has(asset.id) || retainedAssetIds.has(asset.id));
    const nextDocument = removeLessonSection({
      ...lessonDocument,
      assets: nextAssets,
      blocks: nextBlocks,
    }, sectionId);
    commitLesson(nextDocument);
    const nextSection = nextDocument.sections[Math.min(index, nextDocument.sections.length - 1)];
    if (nextSection) setSelection({ kind: "section", sectionId: nextSection.id });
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
        : <BlockInspector block={currentBlock} availableBlocks={lessonDocument.blocks} asset={currentAsset} onUpdate={updateBlock} onUpdateAsset={updateAsset} onAttachImage={attachSelectedImage} onRemoveImage={removeSelectedImage} onClose={() => setSettingsOpen(false)} />)}
    </div>
    <WidgetTray widgets={lessonDocument.widgets} />
    {aiOpen && <AiLessonPanel open document={lessonDocument} onClose={() => setAiOpen(false)} onImport={importDocument} onSaveBrief={saveBrief} />}
    {publishOpen && <PublishReadinessDialog open document={lessonDocument} onClose={() => setPublishOpen(false)} returnFocusElement={publishReturnFocusElement} />}
  </main>;
}
