"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import type { LessonDocument } from "./lesson-document";
import {
  LESSON_DRAFT_STORAGE_KEY,
  parseLessonDraft,
  serializeLessonDraft,
} from "./lesson-draft-storage";
import {
  createLessonHistory,
  lessonHistoryReducer,
} from "./lesson-history";

export type LocalSaveState = "restoring" | "saving" | "saved" | "error";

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
            dispatch({ type: "hydrate", document: parsed.document });
            setSavedAt(parsed.savedAt ?? null);
            setRecoveryNotice("Recovered the most recent valid draft from this device.");
          } else {
            setRecoveryNotice("The previous local draft was invalid, so Blockwise opened the safe starter lesson.");
          }
        }
        setSaveState("saved");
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
        const now = new Date().toISOString();
        window.localStorage.setItem(
          LESSON_DRAFT_STORAGE_KEY,
          serializeLessonDraft(history.present, now),
        );
        setSavedAt(now);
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
        window.localStorage.setItem(
          LESSON_DRAFT_STORAGE_KEY,
          serializeLessonDraft(history.present),
        );
      } catch {
        // The visible save state already explains that local recovery is unavailable.
      }
    };
    window.addEventListener("pagehide", persistImmediately);
    return () => window.removeEventListener("pagehide", persistImmediately);
  }, [history.present, hydrated]);

  const commit = useCallback((document: LessonDocument, group?: string) => {
    setSaveState("saving");
    dispatch({ type: "commit", document, group, at: Date.now() });
  }, []);
  const undo = useCallback(() => {
    if (history.past.length === 0) return;
    setSaveState("saving");
    dispatch({ type: "undo" });
  }, [history.past.length]);
  const redo = useCallback(() => {
    if (history.future.length === 0) return;
    setSaveState("saving");
    dispatch({ type: "redo" });
  }, [history.future.length]);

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
