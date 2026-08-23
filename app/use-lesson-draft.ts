"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { LessonDocument } from "./lesson-document";
import {
  LESSON_DRAFT_STORAGE_KEY,
  parseLessonDraft,
  serializeLessonDraft,
} from "./lesson-draft-storage";
import {
  createLessonHistory,
  lessonHistoryReducer,
  type LessonDocumentUpdate,
} from "./lesson-history";

export type LocalSaveState = "restoring" | "saving" | "saved" | "error";

export const LESSON_DRAFT_QUARANTINE_STORAGE_KEY = "blockwise:lesson-draft:quarantine:v1";

type LessonDraftQuarantineStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function quarantineInvalidLessonDraft(
  storage: LessonDraftQuarantineStorage,
  serialized: string,
): boolean {
  try {
    if (storage.getItem(LESSON_DRAFT_QUARANTINE_STORAGE_KEY) !== serialized) {
      storage.setItem(LESSON_DRAFT_QUARANTINE_STORAGE_KEY, serialized);
    }
  } catch {
    return false;
  }

  try {
    storage.removeItem(LESSON_DRAFT_STORAGE_KEY);
  } catch {
    // The exact invalid payload is already safe under the quarantine key.
  }
  return true;
}

export function persistLessonDraftIfAllowed(
  storage: Pick<Storage, "setItem">,
  document: LessonDocument,
  blocked: boolean,
  savedAt = new Date().toISOString(),
): string | null {
  if (blocked) return null;
  storage.setItem(LESSON_DRAFT_STORAGE_KEY, serializeLessonDraft(document, savedAt));
  return savedAt;
}

export function useLessonDraft(initialDocument: LessonDocument) {
  const [history, dispatch] = useReducer(
    lessonHistoryReducer,
    initialDocument,
    createLessonHistory,
  );
  const [hydrated, setHydrated] = useState(false);
  const [saveState, setSaveState] = useState<LocalSaveState>("restoring");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState("Checking this device for a recoverable draft.");
  const presentRef = useRef(history.present);
  const persistenceBlockedRef = useRef(false);

  useEffect(() => {
    presentRef.current = history.present;
  }, [history.present]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const serialized = window.localStorage.getItem(LESSON_DRAFT_STORAGE_KEY);
        if (!serialized) {
          setRecoveryNotice("Local recovery is ready for this lesson.");
        } else {
          const parsed = parseLessonDraft(serialized);
          if (parsed.ok) {
            presentRef.current = parsed.document;
            dispatch({ type: "hydrate", document: parsed.document });
            setSavedAt(parsed.savedAt ?? null);
            setRecoveryNotice("Recovered the most recent valid draft from this device.");
          } else {
            const preserved = quarantineInvalidLessonDraft(window.localStorage, serialized);
            persistenceBlockedRef.current = !preserved;
            if (preserved) {
              setRecoveryNotice("The previous local draft was invalid. Blockwise preserved its original recovery data and opened the safe starter lesson.");
            } else {
              setSaveState("error");
              setRecoveryNotice("The previous local draft was invalid and could not be copied safely. Its original recovery data will remain untouched until you make an edit.");
            }
          }
        }
        if (!persistenceBlockedRef.current) setSaveState("saved");
      } catch {
        setSaveState("error");
        setRecoveryNotice("This browser blocked local recovery. Download JSON copies regularly.");
      } finally {
        setHydrated(true);
      }
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      try {
        const persistedAt = persistLessonDraftIfAllowed(
          window.localStorage,
          history.present,
          persistenceBlockedRef.current,
        );
        if (!persistedAt) return;
        setSavedAt(persistedAt);
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [history.present, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const persistImmediately = () => {
      try {
        persistLessonDraftIfAllowed(
          window.localStorage,
          presentRef.current,
          persistenceBlockedRef.current,
        );
      } catch {
        // The visible save state already explains that local recovery is unavailable.
      }
    };
    window.addEventListener("pagehide", persistImmediately);
    return () => window.removeEventListener("pagehide", persistImmediately);
  }, [hydrated]);

  const commit = useCallback((update: LessonDocumentUpdate, group?: string): LessonDocument => {
    const current = presentRef.current;
    const document = typeof update === "function"
      ? update(current)
      : update;
    if (document === current) return current;
    presentRef.current = document;
    persistenceBlockedRef.current = false;
    setSaveState("saving");
    dispatch({ type: "commit", document, group, at: Date.now() });
    return document;
  }, []);
  const undo = useCallback(() => {
    const previous = history.past.at(-1);
    if (!previous) return;
    presentRef.current = previous;
    setSaveState("saving");
    dispatch({ type: "undo" });
  }, [history.past]);
  const redo = useCallback(() => {
    const next = history.future[0];
    if (!next) return;
    presentRef.current = next;
    setSaveState("saving");
    dispatch({ type: "redo" });
  }, [history.future]);

  return {
    document: history.present,
    commit,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    saveState,
    savedAt,
    recoveryNotice,
  };
}
