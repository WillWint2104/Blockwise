import assert from "node:assert/strict";
import test from "node:test";
import type { ButtonBlock, QuestionBlock } from "../app/lesson-document";
import { BLOCK_SCHEMA_VERSION, starterLessonDocument } from "../app/lesson-document";
import {
  createLessonPackageDownloadPlan,
  createLessonPublishReadiness,
} from "../app/lesson-publish-readiness";
import { changeQuestionType } from "../app/question-authoring";

const lessonCopy = () => structuredClone(starterLessonDocument);

test("groups document failures into actionable publishing work", () => {
  const lesson = lessonCopy();
  lesson.title = "";
  const question = lesson.blocks.find((block) => block.kind === "question") as QuestionBlock;
  question.reviewStatus = "draft";

  const readiness = createLessonPublishReadiness(lesson);

  assert.equal(readiness.status, "draft");
  assert.equal(readiness.canPublish, false);
  assert.equal(readiness.blockingCount, 2);
  assert.deepEqual(readiness.groups.map((group) => group.id), ["lesson", "questions"]);
  assert.equal(readiness.groups[0].issues[0].title, "Add a lesson title");
  assert.match(readiness.groups[0].issues[0].action, /title page/i);
  assert.match(readiness.groups[1].issues[0].title, new RegExp(question.title));
  assert.match(readiness.groups[1].issues[0].action, /mark it reviewed/i);
});

test("maps canonical section presentation failures to their authoring page", () => {
  const lesson = lessonCopy();
  const outcomes = lesson.sections.find((section) => section.type === "outcomes");
  assert.ok(outcomes?.type === "outcomes");
  outcomes.presentation.image = {
    url: "https://media.example.edu/outcomes.png",
    altText: "",
    placement: "right",
  };

  const readiness = createLessonPublishReadiness(lesson);
  const issue = readiness.groups.find((group) => group.id === "outcomes")?.issues[0];

  assert.equal(readiness.canPublish, false);
  assert.equal(issue?.title, "Describe the outcomes image");
  assert.match(issue?.action ?? "", /Learning outcomes/i);
});

test("export omissions block publishing while fallback advice remains optional", () => {
  const lesson = lessonCopy();
  const readiness = createLessonPublishReadiness(lesson, [
    "2 media blocks are unfinished.",
    "1 embed block has no external fallback page.",
  ]);

  assert.equal(readiness.status, "draft");
  assert.equal(readiness.canPublish, false);
  assert.equal(readiness.blockingCount, 1);
  assert.equal(readiness.advisoryCount, 1);
  assert.equal(readiness.groups.find((group) => group.id === "media")?.issues[0].severity, "blocking");
  assert.equal(readiness.groups.find((group) => group.id === "content")?.issues[0].severity, "advisory");
});

test("a valid lesson with only recommendations remains publishable", () => {
  const readiness = createLessonPublishReadiness(lessonCopy(), [
    "1 embed block has no external fallback page.",
  ]);

  assert.equal(readiness.status, "ready-with-advisories");
  assert.equal(readiness.canPublish, true);
  assert.equal(readiness.blockingCount, 0);
  assert.equal(readiness.advisoryCount, 1);
});

test("a clean export is ready and a package failure creates an actionable blocker", () => {
  const ready = createLessonPublishReadiness(lessonCopy());
  assert.equal(ready.status, "ready");
  assert.equal(ready.canPublish, true);
  assert.deepEqual(ready.groups, []);

  const failed = createLessonPublishReadiness(
    lessonCopy(),
    [],
    "The GitHub Pages package could not be prepared.",
  );
  assert.equal(failed.status, "draft");
  assert.equal(failed.canPublish, false);
  assert.equal(failed.groups.at(-1)?.id, "package");
  assert.match(failed.groups.at(-1)?.issues[0].action ?? "", /reopen publish/i);
});

test("keeps a package-load failure visible alongside existing draft blockers", () => {
  const lesson = lessonCopy();
  lesson.title = "";
  const failed = createLessonPublishReadiness(
    lesson,
    [],
    "The GitHub Pages package could not be prepared.",
  );

  assert.equal(failed.canPublish, false);
  assert.equal(failed.blockingCount, 2);
  assert.deepEqual(failed.groups.map((group) => group.id), ["lesson", "package"]);
  assert.equal(failed.groups.at(-1)?.issues[0].title, "Prepare the web package again");
});

test("deduplicates export summaries already represented by exact validation work", () => {
  const lesson = lessonCopy();
  const image = lesson.assets.find((asset) => asset.kind === "image");
  assert.ok(image);
  image.status = "ready";
  image.url = "https://media.example.edu/gradient.png";
  const video = lesson.assets.find((asset) => asset.kind === "video");
  assert.ok(video);
  video.status = "ready";
  video.url = "https://media.example.edu/gradient.mp4";
  video.transcript = "";
  const question = lesson.blocks.find((block) => block.kind === "question") as QuestionBlock;
  question.reviewStatus = "draft";

  const readiness = createLessonPublishReadiness(lesson, [
    "1 media block is unfinished.",
    "1 question block is not ready for learner checking.",
  ]);

  assert.equal(readiness.groups.find((group) => group.id === "media")?.issues.length, 1);
  assert.equal(readiness.groups.find((group) => group.id === "questions")?.issues.length, 1);
  assert.equal(readiness.blockingCount, 2);
});

test("routes incomplete multiple-select and algebraic questions to actionable question work", () => {
  for (const questionType of ["multiple-select", "algebraic-expression"] as const) {
    const lesson = lessonCopy();
    const existing = lesson.blocks.find((block) => block.kind === "question");
    assert.ok(existing?.kind === "question");
    const question = changeQuestionType(existing, questionType);
    question.title = questionType === "multiple-select" ? "Select equivalent forms" : "Write an equivalent form";
    lesson.blocks = lesson.blocks.map((block) => block.id === question.id ? question : block);

    const readiness = createLessonPublishReadiness(lesson, [
      "1 question block is not ready for learner checking.",
    ]);
    const questionIssues = readiness.groups.find((group) => group.id === "questions")?.issues ?? [];

    assert.equal(readiness.canPublish, false);
    assert.ok(questionIssues.length > 0);
    assert.ok(questionIssues.every((issue) => issue.severity === "blocking"));
    assert.ok(questionIssues.some((issue) => issue.title.includes(question.title)));
    assert.ok(questionIssues.some((issue) => /question settings/i.test(issue.action)));
    assert.equal(questionIssues.some((issue) => issue.detail === "1 question block is not ready for learner checking."), false);
  }
});

test("keeps an aggregate warning when validation covers only one of several affected blocks", () => {
  const lesson = lessonCopy();
  const video = lesson.assets.find((asset) => asset.kind === "video");
  assert.ok(video);
  video.status = "ready";
  video.url = "https://media.example.edu/gradient.mp4";
  video.transcript = "";

  const readiness = createLessonPublishReadiness(lesson, [
    "2 media blocks are unfinished.",
  ]);
  const mediaIssues = readiness.groups.find((group) => group.id === "media")?.issues ?? [];

  assert.equal(mediaIssues.length, 2);
  assert.ok(mediaIssues.some((issue) => issue.detail === "2 media blocks are unfinished."));
});

test("deduplicates a button action warning against its exact validation blocker", () => {
  const lesson = lessonCopy();
  const button: ButtonBlock = {
    id: "button-unsafe-link",
    kind: "button",
    version: BLOCK_SCHEMA_VERSION,
    variant: "action",
    title: "Open notes",
    body: "Open the supporting notes.",
    label: "Open notes",
    style: "primary",
    alignment: "left",
    interactions: [{
      id: "button-unsafe-link-click",
      trigger: "click",
      action: "open-link",
      label: "Open notes",
      url: "http://unsafe.example.edu/notes",
    }],
  };
  lesson.blocks.push(button);
  const contentSection = lesson.sections.find((section) => section.type === "content");
  assert.ok(contentSection?.type === "content");
  contentSection.blockIds.push(button.id);

  const readiness = createLessonPublishReadiness(lesson, [
    "1 button block has no usable click action.",
  ]);
  const interactionIssues = readiness.groups.find((group) => group.id === "interactions")?.issues ?? [];

  assert.equal(interactionIssues.length, 1);
  assert.match(interactionIssues[0].title, /Repair the action/);
});

test("maps generic block interaction warnings to actionable publish work", () => {
  const mapped = createLessonPublishReadiness(lessonCopy(), [
    "1 block interaction is incomplete or unsafe and will be disabled.",
  ]);
  const mappedIssue = mapped.groups.find((group) => group.id === "interactions")?.issues[0];
  assert.equal(mappedIssue?.title, "Finish block interactions");
  assert.match(mappedIssue?.action ?? "", /label, secure link, or target/i);

  const invalid = lessonCopy();
  const text = invalid.blocks.find((block) => block.kind === "text");
  assert.ok(text?.kind === "text");
  text.interactions = [{
    id: "unsafe-generic-link",
    trigger: "click",
    action: "open-link",
    label: "Open source",
    url: "http://unsafe.example.edu/source",
  }];
  const deduplicated = createLessonPublishReadiness(invalid, [
    "1 block interaction is incomplete or unsafe and will be disabled.",
  ]);
  const interactionIssues = deduplicated.groups.find((group) => group.id === "interactions")?.issues ?? [];
  assert.equal(interactionIssues.length, 1);
  assert.match(interactionIssues[0].title, /Repair the action/);
});

test("explains the one-primary-action contract for button blocks", () => {
  const readiness = createLessonPublishReadiness(lessonCopy(), [
    "1 additional button interaction cannot be represented because a button uses one primary click action.",
  ]);
  const issue = readiness.groups.find((group) => group.id === "interactions")?.issues[0];
  assert.equal(issue?.title, "Use one action per button");
  assert.match(issue?.action ?? "", /separate buttons or block controls/i);
});

test("names blocked downloads as drafts while preserving the public-ready filename", () => {
  const draftReadiness = createLessonPublishReadiness(lessonCopy(), ["1 media block is unfinished."]);
  const draftPlan = createLessonPackageDownloadPlan(draftReadiness, "gradient-and-change.zip");
  assert.deepEqual(draftPlan, {
    kind: "draft",
    filename: "gradient-and-change-draft.zip",
    label: "Download draft package",
    notice: "Testing only — this draft still contains items that must be fixed before public publishing.",
  });

  const publicReadiness = createLessonPublishReadiness(lessonCopy());
  const publicPlan = createLessonPackageDownloadPlan(publicReadiness, "gradient-and-change.zip");
  assert.equal(publicPlan.kind, "public");
  assert.equal(publicPlan.filename, "gradient-and-change.zip");
  assert.equal(publicPlan.label, "Download web package");
});
