"use client";

import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { LessonSection } from "./lesson-document";
import {
  getLessonSectionDefinition,
  sectionAcceptsBlocks,
  type LessonSectionType,
} from "./lesson-section-registry";

export type LessonSectionMoveDirection = "up" | "down";

export type LessonSectionAuthoringCapabilities = Readonly<{
  canRename: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
}>;

export type LessonSectionsDrawerProps = {
  sections: readonly LessonSection[];
  selectedSectionId?: string;
  addableSectionTypes: readonly LessonSectionType[];
  getCapabilities: (
    section: LessonSection,
    index: number,
  ) => LessonSectionAuthoringCapabilities;
  onSelect: (sectionId: string) => void;
  onAdd: (type: LessonSectionType, afterSectionId?: string) => void;
  onRename: (sectionId: string, title: string) => void;
  onMove: (
    sectionId: string,
    direction: LessonSectionMoveDirection,
  ) => void;
  onDelete: (sectionId: string) => void;
  onClose?: () => void;
};

function sectionDisplayTitle(section: LessonSection): string {
  return section.title.trim() || getLessonSectionDefinition(section.type).label;
}

function sectionPositionLabel(index: number, count: number): string {
  return `Position ${index + 1} of ${count}`;
}

export function LessonSectionsDrawer({
  sections,
  selectedSectionId,
  addableSectionTypes,
  getCapabilities,
  onSelect,
  onAdd,
  onRename,
  onMove,
  onDelete,
  onClose,
}: LessonSectionsDrawerProps) {
  const idPrefix = useId();
  const addPanelId = `${idPrefix}-add-panel`;
  const drawerRef = useRef<HTMLElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const renameOpenerRef = useRef<HTMLButtonElement | null>(null);
  const deleteOpenerRef = useRef<HTMLButtonElement | null>(null);
  const [addChooserOpen, setAddChooserOpen] = useState(false);
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [deleteSectionId, setDeleteSectionId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const activeRenamingSectionId = renamingSectionId !== null &&
    sections.some((section) => section.id === renamingSectionId)
    ? renamingSectionId
    : null;

  const restoreRenameOpenerFocus = () => {
    const opener = renameOpenerRef.current;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => opener?.focus());
    } else {
      opener?.focus();
    }
  };

  const handleDrawerKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      (!addChooserOpen && activeRenamingSectionId === null && deleteSectionId === null)
    ) return;
    event.preventDefault();
    event.stopPropagation();
    if (deleteSectionId !== null) {
      setDeleteSectionId(null);
      deleteOpenerRef.current?.focus();
      return;
    }
    if (activeRenamingSectionId !== null) {
      setRenamingSectionId(null);
      setRenameValue("");
      restoreRenameOpenerFocus();
      return;
    }
    setAddChooserOpen(false);
    addButtonRef.current?.focus();
  };

  const beginRename = (
    event: ReactMouseEvent<HTMLButtonElement>,
    section: LessonSection,
  ) => {
    renameOpenerRef.current = event.currentTarget;
    setAddChooserOpen(false);
    setRenamingSectionId(section.id);
    setRenameValue(section.title);
  };

  const cancelRename = () => {
    setRenamingSectionId(null);
    setRenameValue("");
    restoreRenameOpenerFocus();
  };

  const submitRename = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (activeRenamingSectionId === null) return;
    const title = renameValue.trim();
    if (!title) return;
    onRename(activeRenamingSectionId, title);
    setAnnouncement(`Renamed section to ${title}.`);
    setRenamingSectionId(null);
    setRenameValue("");
    restoreRenameOpenerFocus();
  };

  const moveSection = (
    section: LessonSection,
    index: number,
    direction: LessonSectionMoveDirection,
  ) => {
    onMove(section.id, direction);
    const nextIndex = direction === "up" ? index - 1 : index + 1;
    setAnnouncement(
      `Moved ${sectionDisplayTitle(section)} to position ${nextIndex + 1} of ${sections.length}.`,
    );
  };

  const handleAddChooserKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    if (event.key !== "Home" && event.key !== "End") return;
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "button:not(:disabled)",
    );
    if (!buttons.length) return;
    event.preventDefault();
    buttons[event.key === "Home" ? 0 : buttons.length - 1]?.focus();
  };

  return (
    <section
      ref={drawerRef}
      className="lesson-sections-drawer"
      aria-labelledby={`${idPrefix}-title`}
      onKeyDown={handleDrawerKeyDown}
    >
      <header className="lesson-sections-drawer-header">
        <div>
          <span className="lesson-sections-eyebrow">Lesson structure</span>
          <h2 id={`${idPrefix}-title`}>Pages</h2>
          <p>Select a page to edit it, or change the learner sequence.</p>
        </div>
        {onClose && (
          <button
            className="lesson-sections-close"
            type="button"
            onClick={onClose}
            aria-label="Close pages drawer"
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </header>

      <div className="lesson-sections-create">
        <button
          ref={addButtonRef}
          className="lesson-sections-add"
          type="button"
          disabled={addableSectionTypes.length === 0}
          aria-expanded={addChooserOpen}
          aria-controls={addPanelId}
          onClick={() => {
            setRenamingSectionId(null);
            setAddChooserOpen((open) => !open);
          }}
        >
          <span aria-hidden="true">+</span>
          Add page
        </button>

        <div
          id={addPanelId}
          className="lesson-sections-add-panel"
          hidden={!addChooserOpen}
          role="group"
          aria-label="Page types"
          onKeyDown={handleAddChooserKeyDown}
        >
          {addableSectionTypes.map((type) => {
            const definition = getLessonSectionDefinition(type);
            return (
              <button
                type="button"
                key={type}
                onClick={() => {
                  onAdd(type, selectedSectionId);
                  setAddChooserOpen(false);
                  setAnnouncement(`${definition.label} page requested.`);
                  if (typeof requestAnimationFrame === "function") {
                    requestAnimationFrame(() => addButtonRef.current?.focus());
                  }
                }}
              >
                <span className={`lesson-section-type-mark type-${type}`} aria-hidden="true" />
                <span>
                  <strong>{definition.label}</strong>
                  <small>{definition.purpose}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <nav className="lesson-sections-author-nav" aria-label="Lesson pages">
        <ol>
          {sections.map((section, index) => {
            const selected = section.id === selectedSectionId;
            const definition = getLessonSectionDefinition(section.type);
            const capabilities = getCapabilities(section, index);
            const title = sectionDisplayTitle(section);
            const renaming = section.id === activeRenamingSectionId;
            const renameInputId = `${idPrefix}-rename-${encodeURIComponent(section.id)}`;
            return (
              <li
                key={section.id}
                className={selected ? "lesson-section-author-row selected" : "lesson-section-author-row"}
                data-section-id={section.id}
              >
                <button
                  type="button"
                  className="lesson-section-author-select"
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onSelect(section.id)}
                >
                  <span className="lesson-section-author-number" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="lesson-section-author-copy">
                    <strong>{title}</strong>
                    <small>
                      {definition.label}
                      {sectionAcceptsBlocks(section.type)
                        ? ` · ${section.blockIds.length} ${section.blockIds.length === 1 ? "block" : "blocks"}`
                        : " · Designed page"}
                    </small>
                  </span>
                  <span className="sr-only">{sectionPositionLabel(index, sections.length)}</span>
                </button>

                <div
                  className="lesson-section-author-actions"
                  hidden={!selected || renaming}
                  role="group"
                  aria-label={`Actions for ${title}`}
                >
                  <button
                    type="button"
                    disabled={!capabilities.canRename}
                    onClick={(event) => beginRename(event, section)}
                    aria-label={`Rename ${title}`}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    disabled={!capabilities.canMoveUp}
                    onClick={() => moveSection(section, index, "up")}
                    aria-label={`Move ${title} up`}
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    disabled={!capabilities.canMoveDown}
                    onClick={() => moveSection(section, index, "down")}
                    aria-label={`Move ${title} down`}
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                  <button
                    type="button"
                    className="lesson-section-delete"
                    disabled={!capabilities.canDelete}
                    onClick={(event) => {
                      deleteOpenerRef.current = event.currentTarget;
                      setDeleteSectionId(section.id);
                    }}
                    aria-label={`Delete ${title}`}
                  >
                    Delete
                  </button>
                </div>

                {renaming && (
                  <form className="lesson-section-rename" onSubmit={submitRename}>
                    <label htmlFor={renameInputId}>Page name</label>
                    <input
                      id={renameInputId}
                      value={renameValue}
                      onChange={(event) => setRenameValue(event.target.value)}
                      maxLength={80}
                      autoFocus
                    />
                    <div>
                      <button type="submit" disabled={!renameValue.trim()}>
                        Save
                      </button>
                      <button type="button" onClick={cancelRename}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {deleteSectionId && (() => {
        const section = sections.find((candidate) => candidate.id === deleteSectionId);
        if (!section) return null;
        const title = sectionDisplayTitle(section);
        return <div className="lesson-section-delete-backdrop">
          <section
            className="lesson-section-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${idPrefix}-delete-title`}
            aria-describedby={`${idPrefix}-delete-description`}
          >
            <span className="lesson-section-delete-mark" aria-hidden="true">!</span>
            <h3 id={`${idPrefix}-delete-title`}>Delete {title}?</h3>
            <p id={`${idPrefix}-delete-description`}>
              {section.blockIds.length
                ? `This also removes ${section.blockIds.length} ${section.blockIds.length === 1 ? "block" : "blocks"} from the lesson.`
                : "This page will be removed from the lesson."}
            </p>
            <div>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  setDeleteSectionId(null);
                  deleteOpenerRef.current?.focus();
                }}
              >Cancel</button>
              <button
                type="button"
                className="confirm-delete"
                onClick={() => {
                  onDelete(section.id);
                  setDeleteSectionId(null);
                  setAnnouncement(`Deleted ${title}.`);
                  if (typeof requestAnimationFrame === "function") {
                    requestAnimationFrame(() => drawerRef.current?.querySelector<HTMLButtonElement>("[aria-current='true']")?.focus());
                  }
                }}
              >Delete page</button>
            </div>
          </section>
        </div>;
      })()}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </section>
  );
}
