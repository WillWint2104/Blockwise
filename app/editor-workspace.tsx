"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { AiLessonPanel } from "./ai-lesson-panel";
import { AuthoringContextDrawer, type AuthoringTool } from "./authoring-context-drawer";
import { AuthoringToolRail } from "./authoring-tool-rail";
import { BlockInspector } from "./block-settings-panel";
import { createDefaultBlock } from "./block-registry";
import { CourseOutline, LessonRail } from "./course-outline";
import { CourseStructure } from "./course-structure";
import { ContentSectionInspector } from "./content-section-settings-panel";
import { LessonCanvas } from "./lesson-editor-canvas";
import { LessonFileMenu } from "./lesson-file-menu";
import { MAX_LESSON_EMBEDDED_IMAGE_SOURCE_CHARS, isEmbeddedImageSource } from "./image-source";
import { TitlePageInspector } from "./title-page-settings-panel";
import { OutcomesSectionInspector } from "./outcomes-section-settings-panel";
import { PublishReadinessDialog } from "./publish-readiness-dialog";
import type { AssetIntent, BlockKind, LessonBlock, LessonBrief, LessonContentPresentation, LessonDocument, LessonOutcomesPresentation } from "./lesson-document";
import { resolveLessonOutcomesPresentation, starterLessonDocument, validateLessonDocument } from "./lesson-document";
import { applyLessonTheme, type LessonThemePresetId } from "./lesson-themes";
import { applyImageUpload, type PreparedImageUpload } from "./media-authoring";
import { useLessonDraft } from "./use-lesson-draft";
import { WidgetTray } from "./adaptive-widget-tray";

type AuthoringSelection =
  | { kind: "block"; blockId: string }
  | { kind: "section"; sectionType: "hero" | "outcomes" | "content" };

export function countLessonEmbeddedImageSourceChars(document: LessonDocument): number {
  return document.assets.reduce(
    (total, asset) => total + (asset.kind === "image" && isEmbeddedImageSource(asset.url) ? asset.url.length : 0),
    (isEmbeddedImageSource(document.heroCover?.url) ? document.heroCover.url.length : 0)
      + (isEmbeddedImageSource(document.outcomesPresentation?.image?.url) ? document.outcomesPresentation.image.url.length : 0),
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
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [outlinePinned, setOutlinePinned] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [structureOpen, setStructureOpen] = useState(false);
  const [currentLesson, setCurrentLesson] = useState(3);
  const [aiOpen, setAiOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishReturnFocusElement, setPublishReturnFocusElement] = useState<HTMLElement | null>(null);
  const [activeTool, setActiveTool] = useState<AuthoringTool | null>(null);
  const insertionCursor = useRef<number | null>(null);
  const shareButtonRef = useRef<HTMLButtonElement>(null);
  const activeBlockId = selection.kind === "block" ? selection.blockId : undefined;
  const currentBlock = activeBlockId
    ? lessonDocument.blocks.find((block) => block.id === activeBlockId)
    : undefined;
  const currentAsset = currentBlock && (currentBlock.kind === "image" || currentBlock.kind === "video")
    ? lessonDocument.assets.find((asset) => asset.id === currentBlock.assetId)
    : undefined;
  const validation = validateLessonDocument(lessonDocument);
  const heroCoverSignature = !lessonDocument.heroCover
    ? "none"
    : isEmbeddedImageSource(lessonDocument.heroCover.url)
      ? `embedded:${lessonDocument.heroCover.fileName ?? "image"}:${lessonDocument.heroCover.url.length}`
      : lessonDocument.heroCover.url;

  const prepareInsertionAfterSelection = () => {
    if (selection.kind === "section") {
      insertionCursor.current = selection.sectionType === "content" ? lessonDocument.blocks.length : 0;
      return;
    }
    const selectedIndex = lessonDocument.blocks.findIndex((block) => block.id === selection.blockId);
    insertionCursor.current = selectedIndex >= 0 ? selectedIndex + 1 : lessonDocument.blocks.length;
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
      if (key === "o" && mode === "build") setOutlineOpen((value) => !value);
      if ((event.key === "/" || (modifier && key === "k")) && mode === "build") {
        event.preventDefault();
        prepareInsertionAfterSelection();
        setStructureOpen(false);
        setActiveTool("blocks");
      }
      if (event.key === "Escape") setOutlineOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const selectLesson = (index: number) => {
    setCurrentLesson(index);
    setStructureOpen(false);
    if (!outlinePinned) setOutlineOpen(false);
  };

  const selectBlock = (blockId: string) => {
    setSelection({ kind: "block", blockId });
    setSettingsOpen(true);
    setActiveTool(null);
    if (!outlinePinned) setOutlineOpen(false);
  };

  const selectSection = (sectionType: "hero" | "outcomes" | "content") => {
    setSelection({ kind: "section", sectionType });
    setSettingsOpen(true);
    setActiveTool(null);
    if (!outlinePinned) setOutlineOpen(false);
  };

  const replaceBlocks = (blocks: LessonBlock[]) => commitLesson({ ...lessonDocument, blocks });
  const updateBlock = (updatedBlock: LessonBlock, historyGroup?: string) => commitLesson({
    ...lessonDocument,
    blocks: lessonDocument.blocks.map((block) => block.id === updatedBlock.id ? updatedBlock : block),
  }, historyGroup ? `block:${updatedBlock.id}:${historyGroup}` : undefined);
  const updateAsset = (updatedAsset: AssetIntent, historyGroup?: string) => commitLesson({
    ...lessonDocument,
    assets: lessonDocument.assets.map((asset) => asset.id === updatedAsset.id ? updatedAsset : asset),
  }, historyGroup ? `asset:${updatedAsset.id}:${historyGroup}` : undefined);
  const saveBrief = (brief: LessonBrief) => commitLesson({ ...lessonDocument, brief });

  const importDocument = (document: LessonDocument) => {
    commitLesson(document);
    setSelection(document.blocks[0]
      ? { kind: "block", blockId: document.blocks[0].id }
      : { kind: "section", sectionType: "hero" });
    setMode("build");
    setSettingsOpen(true);
    setStructureOpen(false);
    setOutlineOpen(false);
    setOutlinePinned(false);
    setActiveTool(null);
    setAiOpen(false);
  };

  const toggleTool = (tool: AuthoringTool) => {
    if (activeTool === tool) { setActiveTool(null); return; }
    setStructureOpen(false);
    if (tool === "blocks") prepareInsertionAfterSelection();
    setActiveTool(tool);
  };

  const openBlockLibrary = (insertIndex: number) => {
    insertionCursor.current = insertIndex;
    setStructureOpen(false);
    setActiveTool("blocks");
  };

  const insertBlock = (kind: BlockKind) => {
    const block = createDefaultBlock(kind);
    const selectedIndex = lessonDocument.blocks.findIndex((item) => item.id === activeBlockId);
    const fallbackIndex = selectedIndex >= 0 ? selectedIndex + 1 : lessonDocument.blocks.length;
    const index = Math.max(0, Math.min(insertionCursor.current ?? fallbackIndex, lessonDocument.blocks.length));
    insertionCursor.current = index + 1;
    const assets = block.kind === "image" || block.kind === "video" ? [...lessonDocument.assets, placeholderAsset(block)] : lessonDocument.assets;
    commitLesson({ ...lessonDocument, assets, blocks: [...lessonDocument.blocks.slice(0, index), block, ...lessonDocument.blocks.slice(index)] });
    setSelection({ kind: "block", blockId: block.id });
    setSettingsOpen(true);
  };

  const changeTheme = (presetId: LessonThemePresetId) => {
    commitLesson(applyLessonTheme(lessonDocument, presetId));
  };

  const changeTitle = (title: string) => {
    commitLesson({ ...lessonDocument, title }, "lesson:title");
  };

  const changeHeroCover = (heroCover: LessonDocument["heroCover"]) => {
    const nextDocument = { ...lessonDocument };
    if (heroCover) nextDocument.heroCover = { ...heroCover };
    else delete nextDocument.heroCover;
    commitLesson(nextDocument, "lesson:hero-cover");
  };

  const changeHeroPresentation = (heroPresentation: NonNullable<LessonDocument["heroPresentation"]>) => {
    commitLesson({ ...lessonDocument, heroPresentation: { ...heroPresentation } }, "lesson:hero-presentation");
  };

  const changeOutcomes = (outcomes: string[]) => {
    commitLesson({
      ...lessonDocument,
      brief: { ...lessonDocument.brief, outcomes },
    }, "lesson:outcomes");
  };

  const changeOutcomesPresentation = (outcomesPresentation: LessonOutcomesPresentation) => {
    commitLesson({ ...lessonDocument, outcomesPresentation }, "lesson:outcomes-presentation");
  };

  const changeOutcomeStructure = (
    outcomes: string[],
    outcomesPresentation: LessonOutcomesPresentation,
  ) => {
    commitLesson({
      ...lessonDocument,
      brief: { ...lessonDocument.brief, outcomes },
      outcomesPresentation,
    }, "lesson:outcome-structure");
  };

  const changeContentPresentation = (contentPresentation: LessonContentPresentation) => {
    commitLesson({ ...lessonDocument, contentPresentation }, "lesson:content-presentation");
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
    updateAsset({
      ...currentAsset,
      status: "placeholder",
      url: undefined,
      fileName: undefined,
    }, "source");
  };

  const attachHeroImage = (upload: PreparedImageUpload): void | string => {
    if (!lessonImageReplacementFitsBudget(lessonDocument, lessonDocument.heroCover?.url, upload.url)) {
      return "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
    }
    changeHeroCover({
      url: upload.url,
      fileName: upload.fileName,
      focalPosition: lessonDocument.heroCover?.focalPosition ?? "center",
    });
  };

  const removeHeroImage = () => changeHeroCover(undefined);

  const attachOutcomesImage = (upload: PreparedImageUpload): void | string => {
    const currentPresentation = resolveLessonOutcomesPresentation(lessonDocument.outcomesPresentation);
    if (!lessonImageReplacementFitsBudget(lessonDocument, currentPresentation.image?.url, upload.url)) {
      return "This image would exceed the lesson's portable-image budget. Remove another uploaded image or choose a smaller file.";
    }
    changeOutcomesPresentation({
      ...currentPresentation,
      image: {
        url: upload.url,
        fileName: upload.fileName,
        altText: currentPresentation.image?.altText ?? "",
        placement: currentPresentation.image?.placement ?? "right",
      },
    });
  };

  const removeOutcomesImage = () => {
    const currentPresentation = resolveLessonOutcomesPresentation(lessonDocument.outcomesPresentation);
    const nextPresentation = { ...currentPresentation };
    delete nextPresentation.image;
    changeOutcomesPresentation(nextPresentation);
  };

  const handleWorkspaceClick = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href="#course-structure"]');
    if (!link) return;
    event.preventDefault();
    setActiveTool(null);
    setStructureOpen(true);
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

  return <main className="app-shell" onClick={handleWorkspaceClick}>
    <header className="topbar">
      <div className="brand-mark">B</div>
      <div className="course-identity"><span className="eyebrow">BLOCKWISE LESSON</span><strong>{lessonDocument.title}</strong><span className={`save-state ${saveState}`} title={saveTitle}><i /> {saveLabel}</span></div>
      <div className="top-actions">
        <span className={validation.ok ? "schema-state" : "schema-state needs-review"} title={validation.ok ? "This lesson conforms to the current Blockwise document contract" : "This draft needs attention before publishing"}>{validation.ok ? `\u2713 Schema ${lessonDocument.schemaVersion}` : "! Needs review"}</span>
        <button className="ai-launch" onClick={() => { setActiveTool(null); setAiOpen(true); }}><span aria-hidden="true">{"\u2726"}</span> AI lesson</button>
        <LessonFileMenu document={lessonDocument} recoveryNotice={recoveryNotice} onImport={importDocument} onRequestPublish={openPublish} />
        <button className="icon-button" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" onClick={undo} disabled={!canUndo}>{"\u21b6"}</button><button className="icon-button" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" onClick={redo} disabled={!canRedo}>{"\u21b7"}</button>
        <div className="mode-toggle"><button className={mode === "build" ? "active" : ""} onClick={() => { setMode("build"); setStructureOpen(false); }}>Build</button><button className={mode === "preview" ? "active" : ""} onClick={() => { setMode("preview"); setActiveTool(null); setOutlineOpen(false); setOutlinePinned(false); setStructureOpen(false); }}>Preview</button></div>
        <button ref={shareButtonRef} className="share-button" aria-haspopup="dialog" aria-expanded={publishOpen} onClick={(event) => openPublish(event.currentTarget)}>Share</button><button className="avatar">WW</button>
      </div>
    </header>
    <div className={`workspace ${mode} ${settingsOpen && mode === "build" && !structureOpen ? "settings-visible" : ""} ${outlinePinned && outlineOpen ? "outline-pinned" : ""} ${structureOpen ? "structure-open" : ""}`}>
      {mode === "build" && <AuthoringToolRail activeTool={activeTool} onSelect={toggleTool} />}
      {mode === "build" && !structureOpen && <AuthoringContextDrawer activeTool={activeTool} theme={lessonDocument.theme} onThemeChange={changeTheme} onClose={() => setActiveTool(null)} onInsertBlock={insertBlock} onOpenAi={() => { setActiveTool(null); setAiOpen(true); }} />}
      {structureOpen ? <CourseStructure onBack={() => setStructureOpen(false)} /> : <LessonCanvas title={lessonDocument.title} blocks={lessonDocument.blocks} assets={lessonDocument.assets} brief={lessonDocument.brief} theme={lessonDocument.theme} heroCover={lessonDocument.heroCover} heroPresentation={lessonDocument.heroPresentation} outcomesPresentation={lessonDocument.outcomesPresentation} contentPresentation={lessonDocument.contentPresentation} mode={mode} selectedBlockId={activeBlockId} selectedSection={selection.kind === "section" ? selection.sectionType : undefined} currentLesson={currentLesson} settingsOpen={settingsOpen} onSelectSection={selectSection} onAttachHeroImage={attachHeroImage} onRemoveHeroImage={removeHeroImage} onAttachSelectedImage={attachSelectedImage} onRemoveSelectedImage={removeSelectedImage} onSelectBlock={selectBlock} onSetBlocks={replaceBlocks} onSelectLesson={selectLesson} onOpenOutline={() => setOutlineOpen(true)} onOpenSettings={() => setSettingsOpen(true)} onOpenBlockLibrary={openBlockLibrary} />}
      {mode === "build" && settingsOpen && !structureOpen && (selection.kind === "section"
        ? selection.sectionType === "hero"
          ? <TitlePageInspector
              key={heroCoverSignature + ":" + (lessonDocument.heroCover?.focalPosition ?? "center")}
              title={lessonDocument.title}
              heroCover={lessonDocument.heroCover}
              heroPresentation={lessonDocument.heroPresentation}
              onTitleChange={changeTitle}
              onHeroCoverChange={changeHeroCover}
              onAttachImage={attachHeroImage}
              onHeroPresentationChange={changeHeroPresentation}
              onClose={() => setSettingsOpen(false)}
            />
          : selection.sectionType === "outcomes"
            ? <OutcomesSectionInspector
                outcomes={lessonDocument.brief.outcomes}
                presentation={lessonDocument.outcomesPresentation}
                onOutcomesChange={changeOutcomes}
                onOutcomeStructureChange={changeOutcomeStructure}
                onPresentationChange={changeOutcomesPresentation}
                onAttachImage={attachOutcomesImage}
                onRemoveImage={removeOutcomesImage}
                onClose={() => setSettingsOpen(false)}
              />
            : <ContentSectionInspector
                blockCount={lessonDocument.blocks.length}
                presentation={lessonDocument.contentPresentation}
                onPresentationChange={changeContentPresentation}
                onClose={() => setSettingsOpen(false)}
              />
        : <BlockInspector block={currentBlock} availableBlocks={lessonDocument.blocks} asset={currentAsset} onUpdate={updateBlock} onUpdateAsset={updateAsset} onAttachImage={attachSelectedImage} onRemoveImage={removeSelectedImage} onClose={() => setSettingsOpen(false)} />)}
      {mode === "build" && !structureOpen && <CourseOutline currentLesson={currentLesson} onSelectLesson={selectLesson} open={outlineOpen} pinned={outlinePinned} onClose={() => { setOutlineOpen(false); setOutlinePinned(false); }} onTogglePin={() => setOutlinePinned((value) => !value)} onOpenStructure={() => { setStructureOpen(true); setActiveTool(null); setOutlineOpen(false); setOutlinePinned(false); }} />}
      {mode === "build" && !structureOpen && <LessonRail currentLesson={currentLesson} open={outlineOpen} onToggle={() => setOutlineOpen((value) => !value)} />}
    </div>
    <WidgetTray widgets={lessonDocument.widgets} />
    {aiOpen && <AiLessonPanel open document={lessonDocument} onClose={() => setAiOpen(false)} onImport={importDocument} onSaveBrief={saveBrief} />}
    {publishOpen && <PublishReadinessDialog open document={lessonDocument} onClose={() => setPublishOpen(false)} returnFocusElement={publishReturnFocusElement} />}
  </main>;
}

