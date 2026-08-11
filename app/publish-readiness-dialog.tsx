"use client";

import { useEffect, useRef, useState } from "react";
import type { LessonDocument } from "./lesson-document";
import {
  createLessonWebPackage,
  type LessonWebPackageExport,
} from "./lesson-package-export";
import {
  createLessonPackageDownloadPlan,
  createLessonPublishReadiness,
  type LessonPublishReadiness,
} from "./lesson-publish-readiness";

type PublishReadinessDialogProps = {
  open: boolean;
  document: LessonDocument;
  onClose: () => void;
  returnFocusElement?: HTMLElement | null;
  createPackage?: typeof createLessonWebPackage;
};

export type PublishCheckState = {
  checking: boolean;
  lessonPackage?: LessonWebPackageExport;
  readiness: LessonPublishReadiness;
  downloadNotice: string;
};

export function createPendingPublishCheckState(
  lesson: LessonDocument,
): PublishCheckState {
  return {
    checking: true,
    lessonPackage: undefined,
    readiness: createLessonPublishReadiness(lesson),
    downloadNotice: "",
  };
}

export function createCompletedPublishCheckState(
  lesson: LessonDocument,
  lessonPackage: LessonWebPackageExport,
): PublishCheckState {
  return {
    checking: false,
    lessonPackage,
    readiness: createLessonPublishReadiness(lesson, lessonPackage.warnings),
    downloadNotice: "",
  };
}

export function createFailedPublishCheckState(
  lesson: LessonDocument,
): PublishCheckState {
  return {
    checking: false,
    lessonPackage: undefined,
    readiness: createLessonPublishReadiness(
      lesson,
      [],
      "The GitHub Pages package could not be prepared.",
    ),
    downloadNotice: "",
  };
}

export function choosePublishReturnFocus(
  requestedElement: HTMLElement | null | undefined,
  previouslyFocusedElement: HTMLElement | null | undefined,
): HTMLElement | null {
  if (requestedElement?.isConnected) return requestedElement;
  if (previouslyFocusedElement?.isConnected) return previouslyFocusedElement;
  return null;
}

function downloadWebPackage(lessonPackage: LessonWebPackageExport, filename: string) {
  const ownedBytes = new Uint8Array(lessonPackage.bytes.byteLength);
  ownedBytes.set(lessonPackage.bytes);
  const url = URL.createObjectURL(new Blob([ownedBytes.buffer], { type: lessonPackage.mimeType }));
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  window.document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function statusCopy(readiness: LessonPublishReadiness) {
  if (readiness.status === "draft") {
    return {
      eyebrow: "Draft — publishing paused",
      title: `${readiness.blockingCount} item${readiness.blockingCount === 1 ? "" : "s"} must be fixed`,
      body: "Your lesson remains saved and usable in Preview. Complete the items below before creating a public learner package.",
    };
  }
  if (readiness.status === "ready-with-advisories") {
    return {
      eyebrow: "Ready with recommendations",
      title: "The learner package can be published",
      body: "The lesson passes the publishing gate. Review the optional improvements below or download the package now.",
    };
  }
  return {
    eyebrow: "Ready to publish",
    title: "The learner package is complete",
    body: "All required checks passed. Download the portable package for your GitHub Pages lesson.",
  };
}

export function PublishReadinessDialog({
  open,
  document: lesson,
  onClose,
  returnFocusElement,
  createPackage = createLessonWebPackage,
}: PublishReadinessDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [checkState, setCheckState] = useState<PublishCheckState>(() =>
    createPendingPublishCheckState(lesson),
  );
  const { checking, lessonPackage, readiness, downloadNotice } = checkState;

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const requestedFocus = returnFocusElement;
    const previouslyFocused = window.document.activeElement as HTMLElement | null;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    return () => {
      if (dialog?.open && typeof dialog.close === "function") dialog.close();
      window.requestAnimationFrame(() => {
        choosePublishReturnFocus(requestedFocus, previouslyFocused)?.focus();
      });
    };
  }, [open, returnFocusElement]);

  useEffect(() => {
    if (!open) return;
    let active = true;

    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setCheckState(createPendingPublishCheckState(lesson));
      try {
        const draftPackage = await createPackage(lesson, { publicationStatus: "draft" });
        if (!active) return;
        if (draftPackage.publicationStatus !== "draft") {
          setCheckState(createFailedPublishCheckState(lesson));
          return;
        }
        const draftState = createCompletedPublishCheckState(lesson, draftPackage);
        if (!draftState.readiness.canPublish) {
          setCheckState(draftState);
          return;
        }

        const readyPackage = await createPackage(lesson, { publicationStatus: "ready" });
        if (!active) return;
        const readyState = createCompletedPublishCheckState(lesson, readyPackage);
        if (!readyState.readiness.canPublish || readyPackage.publicationStatus !== "ready") {
          setCheckState(createFailedPublishCheckState(lesson));
          return;
        }
        setCheckState(readyState);
      } catch {
        if (!active) return;
        setCheckState(createFailedPublishCheckState(lesson));
      }
    })();

    return () => { active = false; };
  }, [createPackage, lesson, open]);

  if (!open) return null;

  const copy = statusCopy(readiness);
  const downloadPlan = lessonPackage
    ? createLessonPackageDownloadPlan(readiness, lessonPackage.filename)
    : undefined;
  const downloadPackage = () => {
    if (!lessonPackage || !downloadPlan || checking) return;
    downloadWebPackage(lessonPackage, downloadPlan.filename);
    setCheckState((current) => ({
      ...current,
      downloadNotice: `Downloaded ${downloadPlan.filename}. ${downloadPlan.notice}`,
    }));
  };

  return <dialog
    ref={dialogRef}
    className="publish-dialog"
    aria-modal="true"
    aria-labelledby="publish-dialog-title"
    aria-describedby="publish-dialog-summary"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
  >
    <div className="publish-panel">
      <header className="publish-panel-head">
        <div className="publish-mark" aria-hidden="true">P</div>
        <div><small>GITHUB PAGES</small><h2 id="publish-dialog-title">Publish lesson</h2></div>
        <button type="button" onClick={onClose} aria-label="Close publishing readiness">{"\u00d7"}</button>
      </header>

      <div className="publish-panel-body" aria-busy={checking}>
        {checking ? <div className="publish-checking" id="publish-dialog-summary" role="status" aria-live="polite">
          <span className="publish-spinner" aria-hidden="true" />
          <div><strong>Checking the learner package</strong><p>Validating lesson content and collecting its companion files.</p></div>
        </div> : <>
          <section className={`publish-summary ${readiness.status}`} id="publish-dialog-summary" aria-live="polite">
            <span>{copy.eyebrow}</span>
            <h3>{copy.title}</h3>
            <p>{copy.body}</p>
            {(readiness.blockingCount > 0 || readiness.advisoryCount > 0) && <div className="publish-counts" aria-label="Publishing issue totals">
              {readiness.blockingCount > 0 && <strong>{readiness.blockingCount} must fix</strong>}
              {readiness.advisoryCount > 0 && <span>{readiness.advisoryCount} recommended</span>}
            </div>}
          </section>

          {readiness.groups.length > 0 && <div className="publish-issue-groups" aria-label="Publishing checks">
            {readiness.groups.map((group) => <section className="publish-issue-group" key={group.id}>
              <header><h3>{group.label}</h3><span>{group.issues.length}</span></header>
              <ul>{group.issues.map((issue) => <li className={issue.severity} key={issue.id}>
                <span className="publish-issue-state">{issue.severity === "blocking" ? "Must fix" : "Recommended"}</span>
                <strong>{issue.title}</strong>
                <p>{issue.action}</p>
                <details><summary>Technical detail</summary><code>{issue.detail}</code></details>
              </li>)}</ul>
            </section>)}
          </div>}

          {lessonPackage && downloadPlan && <section className={`publish-destination ${downloadPlan.kind}`}>
            <div><small>{downloadPlan.kind === "draft" ? "DRAFT TEST PACKAGE" : "WEB PACKAGE"}</small><h3>{downloadPlan.filename}</h3></div>
            <p>{downloadPlan.kind === "draft"
              ? "For private testing only. Extract this ZIP outside published/ and serve it over localhost; it is deliberately rejected by the public validator."
              : <>The ZIP keeps <code>index.html</code> together with any required lesson tools. Extract it, preserve its folders, then publish those files through GitHub Pages.</>}</p>
            <span>{lessonPackage.files.length} file{lessonPackage.files.length === 1 ? "" : "s"} included</span>
          </section>}
        </>}
      </div>

      <footer className="publish-panel-footer">
        <div>
          <strong>{readiness.canPublish && !checking ? "Portable learner lesson" : lessonPackage && !checking ? "Draft testing package" : "Authoring draft stays local"}</strong>
          <span>{readiness.canPublish && !checking ? "No Blockwise account is required for learners." : lessonPackage && !checking ? "Keep it private until every must-fix item is resolved." : "Return to Build to resolve required items."}</span>
        </div>
        <div className="publish-panel-actions">
          <button type="button" className="publish-secondary" onClick={onClose}>{readiness.canPublish && !checking ? "Not yet" : "Back to editing"}</button>
          <button type="button" className={`publish-primary ${downloadPlan?.kind ?? ""}`} onClick={downloadPackage} disabled={checking || !lessonPackage}>
            {checking ? "Checking…" : downloadPlan?.label ?? "Package unavailable"}
          </button>
        </div>
      </footer>
      {downloadNotice && <p className="publish-download-notice" role="status" aria-live="polite">{downloadNotice}</p>}
    </div>
  </dialog>;
}
