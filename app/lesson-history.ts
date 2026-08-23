import type { LessonDocument } from "./lesson-document";

export const LESSON_HISTORY_LIMIT = 80;
export const HISTORY_COALESCE_WINDOW_MS = 900;

export type LessonHistoryState = {
  past: LessonDocument[];
  present: LessonDocument;
  future: LessonDocument[];
  lastGroup?: string;
  lastCommittedAt?: number;
};

export type LessonDocumentUpdater = (current: LessonDocument) => LessonDocument;
export type LessonDocumentUpdate = LessonDocument | LessonDocumentUpdater;

export type LessonHistoryAction =
  | {
      type: "commit";
      document: LessonDocumentUpdate;
      group?: string;
      at: number;
    }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "hydrate"; document: LessonDocument };

export function createLessonHistory(document: LessonDocument): LessonHistoryState {
  return { past: [], present: document, future: [] };
}

const appendBounded = (items: LessonDocument[], document: LessonDocument) =>
  [...items, document].slice(-LESSON_HISTORY_LIMIT);

export function lessonHistoryReducer(
  state: LessonHistoryState,
  action: LessonHistoryAction,
): LessonHistoryState {
  switch (action.type) {
    case "hydrate":
      return createLessonHistory(action.document);
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, LESSON_HISTORY_LIMIT),
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next) return state;
      return {
        past: appendBounded(state.past, state.present),
        present: next,
        future: state.future.slice(1),
      };
    }
    case "commit": {
      const nextDocument = typeof action.document === "function"
        ? action.document(state.present)
        : action.document;
      if (nextDocument === state.present) return state;
      const coalesces = Boolean(
        action.group
        && action.group === state.lastGroup
        && state.lastCommittedAt !== undefined
        && action.at - state.lastCommittedAt <= HISTORY_COALESCE_WINDOW_MS
        && state.future.length === 0,
      );
      return {
        past: coalesces ? state.past : appendBounded(state.past, state.present),
        present: nextDocument,
        future: [],
        lastGroup: action.group,
        lastCommittedAt: action.at,
      };
    }
  }
}
