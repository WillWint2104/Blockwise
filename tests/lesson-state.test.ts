import assert from "node:assert/strict";
import test from "node:test";
import { validateLessonDraft } from "../app/lesson-draft-validation";
import type {
  ButtonBlock,
  LessonContentSection,
  LessonDocument,
  LessonOutcomesSection,
} from "../app/lesson-document";
import {
  BLOCK_SCHEMA_VERSION,
  resolveLessonContentPresentation,
  resolveLessonOutcomesPresentation,
  starterLessonDocument,
  validateLessonDocument,
} from "../app/lesson-document";
import {
  createLessonHistory,
  lessonHistoryReducer,
} from "../app/lesson-history";
import {
  lessonDownloadName,
  LESSON_DRAFT_STORAGE_KEY,
  parseLessonDraft,
  parseLessonJson,
  serializeLessonDraft,
} from "../app/lesson-draft-storage";
import {
  LESSON_DRAFT_QUARANTINE_STORAGE_KEY,
  persistLessonDraftIfAllowed,
  quarantineInvalidLessonDraft,
} from "../app/use-lesson-draft";
import {
  evaluateNumericResponse,
  parseNumericResponse,
} from "../app/question-engine";

const copyLesson = (): LessonDocument => structuredClone(starterLessonDocument);

function getOutcomesSection(document: LessonDocument): LessonOutcomesSection {
  const section = document.sections.find((candidate): candidate is LessonOutcomesSection => candidate.type === "outcomes");
  assert.ok(section, "lesson should contain an outcomes section");
  return section;
}

function getContentSection(document: LessonDocument): LessonContentSection {
  const section = document.sections.find((candidate): candidate is LessonContentSection => candidate.type === "content");
  assert.ok(section, "lesson should contain a content section");
  return section;
}

test("coalesces nearby field edits into one undo step", () => {
  const original = copyLesson();
  const firstEdit = { ...original, title: "Gradient" };
  const secondEdit = { ...firstEdit, title: "Gradient and rate of change" };
  let history = createLessonHistory(original);

  history = lessonHistoryReducer(history, {
    type: "commit",
    document: firstEdit,
    group: "lesson:title",
    at: 100,
  });
  history = lessonHistoryReducer(history, {
    type: "commit",
    document: secondEdit,
    group: "lesson:title",
    at: 500,
  });

  assert.equal(history.past.length, 1);
  history = lessonHistoryReducer(history, { type: "undo" });
  assert.equal(history.present.title, original.title);
  assert.equal(history.future[0].title, secondEdit.title);
  history = lessonHistoryReducer(history, { type: "redo" });
  assert.equal(history.present.title, secondEdit.title);
});

test("queued functional commits compose against reducer-order state and coalesce into one undo step", () => {
  const original = copyLesson();
  let history = createLessonHistory(original);

  history = lessonHistoryReducer(history, {
    type: "commit",
    document: (current) => ({ ...current, title: "Gradient" }),
    group: "lesson:combined-edit",
    at: 100,
  });
  history = lessonHistoryReducer(history, {
    type: "commit",
    document: (current) => ({
      ...current,
      brief: { ...current.brief, audience: "Year 9 mathematics students" },
    }),
    group: "lesson:combined-edit",
    at: 500,
  });

  assert.equal(history.present.title, "Gradient");
  assert.equal(history.present.brief.audience, "Year 9 mathematics students");
  assert.equal(history.past.length, 1);
  assert.deepEqual(history.past[0], original);
  assert.deepEqual(original, copyLesson(), "functional commits leave the original document untouched");

  history = lessonHistoryReducer(history, { type: "undo" });
  assert.deepEqual(history.present, original);
  history = lessonHistoryReducer(history, { type: "redo" });
  assert.equal(history.present.title, "Gradient");
  assert.equal(history.present.brief.audience, "Year 9 mathematics students");
});

test("a functional no-op commit preserves history identity", () => {
  const history = createLessonHistory(copyLesson());
  const unchanged = lessonHistoryReducer(history, {
    type: "commit",
    document: (current) => current,
    at: 100,
  });

  assert.equal(unchanged, history);
});

test("a new edit after undo clears the redo branch", () => {
  const original = copyLesson();
  let history = createLessonHistory(original);
  history = lessonHistoryReducer(history, {
    type: "commit",
    document: { ...original, title: "First edit" },
    at: 100,
  });
  history = lessonHistoryReducer(history, { type: "undo" });
  history = lessonHistoryReducer(history, {
    type: "commit",
    document: { ...original, title: "Replacement edit" },
    at: 200,
  });

  assert.equal(history.present.title, "Replacement edit");
  assert.equal(history.future.length, 0);
});

test("round-trips validated lesson files and local recovery envelopes", () => {
  const lesson = copyLesson();
  const portable = parseLessonJson(JSON.stringify(lesson));
  assert.equal(portable.ok, true);
  if (portable.ok) assert.deepEqual(portable.document, lesson);

  const savedAt = "2026-07-23T03:00:00.000Z";
  const recovered = parseLessonDraft(serializeLessonDraft(lesson, savedAt));
  assert.equal(recovered.ok, true);
  if (recovered.ok) {
    assert.deepEqual(recovered.document, lesson);
    assert.equal(recovered.savedAt, savedAt);
  }
  assert.equal(lessonDownloadName(lesson), "gradient-and-change.blockwise.json");
});

test("quarantines the exact invalid local draft before clearing the active recovery key", () => {
  const invalidRaw = "{\"envelopeVersion\":1,\"document\":\"unfinished recovery\"}";
  const entries = new Map<string, string>([[LESSON_DRAFT_STORAGE_KEY, invalidRaw]]);
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };

  assert.equal(quarantineInvalidLessonDraft(storage, invalidRaw), true);
  assert.equal(entries.get(LESSON_DRAFT_QUARANTINE_STORAGE_KEY), invalidRaw);
  assert.equal(entries.has(LESSON_DRAFT_STORAGE_KEY), false);
});

test("retains an invalid active draft and blocks persistence when quarantine storage fails", () => {
  const invalidRaw = "invalid recovery bytes that must not be replaced";
  const entries = new Map<string, string>([[LESSON_DRAFT_STORAGE_KEY, invalidRaw]]);
  let activeKeyRemoved = false;
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === LESSON_DRAFT_QUARANTINE_STORAGE_KEY) throw new Error("quota exceeded");
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      if (key === LESSON_DRAFT_STORAGE_KEY) activeKeyRemoved = true;
      entries.delete(key);
    },
  };

  assert.equal(quarantineInvalidLessonDraft(storage, invalidRaw), false);
  assert.equal(activeKeyRemoved, false);
  assert.equal(entries.get(LESSON_DRAFT_STORAGE_KEY), invalidRaw);

  const persistedAt = persistLessonDraftIfAllowed(
    storage,
    { ...copyLesson(), title: "Safe starter must not overwrite recovery" },
    true,
    "2026-08-23T00:00:00.000Z",
  );
  assert.equal(persistedAt, null);
  assert.equal(entries.get(LESSON_DRAFT_STORAGE_KEY), invalidRaw);
});

test("an allowed persistence replaces the active key after an explicit edit", () => {
  const entries = new Map<string, string>([[LESSON_DRAFT_STORAGE_KEY, "invalid recovery"]]);
  const storage = {
    setItem: (key: string, value: string) => { entries.set(key, value); },
  };
  const edited = { ...copyLesson(), title: "Explicitly edited lesson" };
  const savedAt = "2026-08-23T01:02:03.000Z";

  assert.equal(persistLessonDraftIfAllowed(storage, edited, false, savedAt), savedAt);
  const recovered = parseLessonDraft(entries.get(LESSON_DRAFT_STORAGE_KEY) ?? "");
  assert.equal(recovered.ok, true);
  if (recovered.ok) {
    assert.equal(recovered.document.title, edited.title);
    assert.equal(recovered.savedAt, savedAt);
  }
});

test("rejects malformed or structurally invalid lesson files", () => {
  const malformed = parseLessonJson("{not-json}");
  assert.equal(malformed.ok, false);

  const missingTitle = structuredClone(starterLessonDocument) as unknown as Record<string, unknown>;
  delete missingTitle.title;
  const invalid = parseLessonJson(JSON.stringify(missingTitle));
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.ok(invalid.errors.some((error) => error.includes("title")));
});

test("numeric grading distinguishes blank, invalid, correct, and incorrect responses", () => {
  assert.equal(evaluateNumericResponse("", 0, 0), "empty");
  assert.equal(evaluateNumericResponse("   ", 0, 0), "empty");
  assert.equal(evaluateNumericResponse("1abc", 1, 0), "invalid");
  assert.equal(evaluateNumericResponse("2.04", 2, 0.05), "correct");
  assert.equal(evaluateNumericResponse("2.06", 2, 0.05), "incorrect");
  assert.equal(parseNumericResponse("-3.5e2"), -350);
});

test("section presentation defaults remain concise and are persisted on canonical sections", () => {
  assert.deepEqual(resolveLessonOutcomesPresentation(), { mode: "scroll", itemsPerPage: 3 });
  assert.deepEqual(resolveLessonContentPresentation(), { mode: "scroll", itemsPerPage: 3, layout: "flow" });
  const outcomes = getOutcomesSection(starterLessonDocument);
  const content = getContentSection(starterLessonDocument);
  assert.deepEqual(outcomes.presentation, {
    variant: "outcome-overview",
    mode: "chunked",
    itemsPerPage: 2,
  });
  assert.deepEqual(content.presentation, {
    variant: "editorial-flow",
    mode: "chunked",
    itemsPerPage: 3,
    layout: "flow",
  });

  const parsed = parseLessonJson(JSON.stringify(copyLesson()));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(getOutcomesSection(parsed.document).presentation, outcomes.presentation);
    assert.deepEqual(getContentSection(parsed.document).presentation, content.presentation);
  }
});

test("validates outcomes media, placement, syllabus destinations, and pacing", () => {
  for (const placement of ["top", "left", "right", "background"] as const) {
    const lesson = copyLesson();
    lesson.brief.outcomes.push("Connect gradient to a real-world rate of change.");
    getOutcomesSection(lesson).presentation = {
      variant: "outcome-overview",
      mode: "chunked",
      itemsPerPage: 2,
      image: {
        url: "https://cdn.example.com/outcomes.webp",
        altText: "A coordinate grid linking a line's gradient to a constant rate.",
        placement,
      },
      syllabusLinks: [{
        outcomeIndex: 1,
        label: "View syllabus outcome",
        url: "https://curriculum.example.edu/mathematics/gradient",
      }],
    };
    getContentSection(lesson).presentation = {
      variant: "editorial-flow",
      mode: "single",
      itemsPerPage: 1,
      layout: "spotlight",
    };
    assert.equal(validateLessonDocument(lesson).ok, true, placement);
    assert.equal(validateLessonDraft(lesson).ok, true, placement);
  }
});

test("keeps incomplete outcome alt text recoverable but rejects unsafe publication settings", () => {
  const draft = copyLesson();
  getOutcomesSection(draft).presentation = {
    variant: "outcome-overview",
    mode: "single",
    itemsPerPage: 1,
    image: {
      url: "https://cdn.example.com/outcomes.webp",
      altText: "",
      placement: "background",
    },
  };
  assert.equal(validateLessonDraft(draft).ok, true);
  const publication = validateLessonDocument(draft);
  assert.equal(publication.ok, false);
  if (!publication.ok) assert.ok(publication.errors.some((error) => error.includes("altText")));

  const invalidCases: Array<[string, (candidate: LessonDocument) => void]> = [
    ["mode", (candidate) => { (getOutcomesSection(candidate).presentation as unknown as Record<string, unknown>).mode = "carousel"; }],
    ["itemsPerPage", (candidate) => { (getContentSection(candidate).presentation as unknown as Record<string, unknown>).itemsPerPage = 13; }],
    ["placement", (candidate) => {
      (getOutcomesSection(candidate).presentation as unknown as Record<string, unknown>).image = {
        url: "https://cdn.example.com/outcomes.webp",
        altText: "Outcome diagram",
        placement: "centre",
      };
    }],
    ["outcomeIndex", (candidate) => {
      (getOutcomesSection(candidate).presentation as unknown as Record<string, unknown>).syllabusLinks = [{
        outcomeIndex: 99,
        label: "View syllabus",
        url: "https://curriculum.example.edu/outcome",
      }];
    }],
    ["secure", (candidate) => {
      (getOutcomesSection(candidate).presentation as unknown as Record<string, unknown>).syllabusLinks = [{
        outcomeIndex: 0,
        label: "View syllabus",
        url: "http://curriculum.example.edu/outcome",
      }];
    }],
  ];
  for (const [expected, mutate] of invalidCases) {
    const candidate = copyLesson();
    mutate(candidate);
    const result = validateLessonDocument(candidate);
    assert.equal(result.ok, false, expected);
    if (!result.ok) assert.ok(result.errors.some((error) => error.includes(expected)), expected);
  }
});

test("button blocks keep incomplete drafts recoverable and require publishable presentation fields", () => {
  const lesson = copyLesson();
  const button: ButtonBlock = {
    id: "block-syllabus-button",
    kind: "button",
    version: BLOCK_SCHEMA_VERSION,
    variant: "action",
    title: "Syllabus action",
    body: "Open the curriculum outcome related to this lesson.",
    label: "View syllabus",
    symbol: "\u2197",
    style: "primary",
    alignment: "center",
    interactions: [{
      id: "interaction-syllabus",
      trigger: "click",
      action: "open-link",
      label: "View syllabus",
      url: "https://curriculum.example.edu/outcome",
    }],
  };
  lesson.blocks.push(button);
  getContentSection(lesson).blockIds.push(button.id);
  assert.equal(validateLessonDocument(lesson).ok, true);

  button.label = "";
  assert.equal(validateLessonDraft(lesson).ok, true);
  const missingLabel = validateLessonDocument(lesson);
  assert.equal(missingLabel.ok, false);
  if (!missingLabel.ok) assert.ok(missingLabel.errors.some((error) => error.includes("label")));

  button.label = "View syllabus";
  button.symbol = "123456789";
  const longSymbol = validateLessonDocument(lesson);
  assert.equal(longSymbol.ok, false);
  if (!longSymbol.ok) assert.ok(longSymbol.errors.some((error) => error.includes("symbol")));

  button.symbol = undefined;
  button.interactions = [{
    id: "interaction-link-draft",
    trigger: "click",
    action: "open-link",
    label: "Add destination",
  }];
  assert.equal(validateLessonDraft(lesson).ok, true);
  const unfinishedLink = validateLessonDocument(lesson);
  assert.equal(unfinishedLink.ok, false);
  if (!unfinishedLink.ok) assert.ok(unfinishedLink.errors.some((error) => error.includes("secure URL")));

  button.interactions = [{
    id: "interaction-reveal-draft",
    trigger: "click",
    action: "toggle-note",
    label: "Choose note",
  }];
  assert.equal(validateLessonDraft(lesson).ok, true);
  const unfinishedTarget = validateLessonDocument(lesson);
  assert.equal(unfinishedTarget.ok, false);
  if (!unfinishedTarget.ok) assert.ok(unfinishedTarget.errors.some((error) => error.includes("targetId")));

  button.interactions = [{
    id: "interaction-focus-missing",
    trigger: "click",
    action: "focus",
    label: "Focus missing example",
    targetId: "block-does-not-exist",
  }];
  const invalidDraftTarget = validateLessonDraft(lesson);
  assert.equal(invalidDraftTarget.ok, false);
  if (!invalidDraftTarget.ok) assert.ok(invalidDraftTarget.errors.some((error) => error.includes("targetId")));
  const invalidPublicationTarget = validateLessonDocument(lesson);
  assert.equal(invalidPublicationTarget.ok, false);
  if (!invalidPublicationTarget.ok) assert.ok(invalidPublicationTarget.errors.some((error) => error.includes("targetId")));
});
