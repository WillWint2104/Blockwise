"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { LessonDocument } from "./lesson-document";
import {
  lessonDownloadName,
  parseLessonJson,
} from "./lesson-draft-storage";

export function LessonFileMenu({
  document,
  recoveryNotice,
  onImport,
  onRequestPublish,
}: {
  document: LessonDocument;
  recoveryNotice: string;
  onImport: (document: LessonDocument) => void;
  onRequestPublish: (returnFocusElement: HTMLElement) => void;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("pointerdown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const downloadFile = (contents: string, type: string, filename: string) => {
    const blob = new Blob([contents], { type });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.hidden = true;
    window.document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadJson = () => {
    downloadFile(JSON.stringify(document, null, 2), "application/json", lessonDownloadName(document));
    setErrors([]);
    setMessage("Downloaded a portable Blockwise lesson copy.");
  };

  const requestPublish = () => {
    const returnFocusElement = triggerRef.current;
    if (!returnFocusElement) return;
    setOpen(false);
    setErrors([]);
    setMessage("");
    onRequestPublish(returnFocusElement);
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5_000_000) {
      setMessage("");
      setErrors(["Lesson JSON must be smaller than 5 MB."]);
      return;
    }
    try {
      const parsed = parseLessonJson(await file.text());
      if (!parsed.ok) {
        setMessage("");
        setErrors(parsed.errors.slice(0, 5));
        return;
      }
      onImport(parsed.document);
      setErrors([]);
      setMessage("Imported as a recoverable lesson. Resolve any Needs review items before publishing; undo remains available.");
    } catch {
      setMessage("");
      setErrors(["The selected file could not be read. Try downloading or selecting it again."]);
    }
  };

  return <div className="lesson-file-menu" ref={wrapperRef}>
    <button
      ref={triggerRef}
      className="file-menu-trigger"
      onClick={() => setOpen((value) => !value)}
      aria-expanded={open}
      aria-controls="lesson-file-actions"
    >
      File <span className="file-menu-caret" aria-hidden="true" />
    </button>
    {open && <div id="lesson-file-actions" className="file-menu-popover" role="group" aria-label="Lesson file actions">
      <div className="file-menu-heading"><strong>Lesson files</strong><small>Authoring copy or GitHub Pages package</small></div>
      <button aria-haspopup="dialog" onClick={requestPublish}><span className="file-menu-icon" aria-hidden="true">P</span><span><strong>Publish web lesson</strong><small>Check readiness and download the GitHub Pages package</small></span></button>
      <button onClick={downloadJson}><span className="file-menu-icon" aria-hidden="true">D</span><span><strong>Download authoring copy</strong><small>Keep versioned Blockwise JSON</small></span></button>
      <button onClick={() => inputRef.current?.click()}><span className="file-menu-icon" aria-hidden="true">I</span><span><strong>Import lesson</strong><small>Validated before it changes the editor</small></span></button>
      <input ref={inputRef} type="file" accept="application/json,.json" onChange={importFile} hidden />
      <div className="file-recovery-note"><strong>Device recovery</strong><small>{recoveryNotice}</small></div>
      {(message || errors.length > 0) && <div className={errors.length ? "file-menu-result error" : "file-menu-result"} role="status">
        {message || errors.join(" ")}
      </div>}
    </div>}
  </div>;
}
