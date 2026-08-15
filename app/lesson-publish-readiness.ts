import type { LessonBlock, LessonDocument, LessonSection } from "./lesson-document";
import { validateLessonDocument } from "./lesson-document";

export type PublishIssueSeverity = "blocking" | "advisory";

export type PublishIssueGroupId =
  | "lesson"
  | "outcomes"
  | "design"
  | "content"
  | "media"
  | "questions"
  | "interactions"
  | "widgets"
  | "package";

export type LessonPublishIssue = {
  id: string;
  severity: PublishIssueSeverity;
  groupId: PublishIssueGroupId;
  title: string;
  detail: string;
  action: string;
};

export type LessonPublishIssueGroup = {
  id: PublishIssueGroupId;
  label: string;
  issues: LessonPublishIssue[];
};

export type LessonPublishReadiness = {
  status: "draft" | "ready-with-advisories" | "ready";
  canPublish: boolean;
  blockingCount: number;
  advisoryCount: number;
  groups: LessonPublishIssueGroup[];
};

export type LessonPackageDownloadPlan = {
  kind: "draft" | "public";
  filename: string;
  label: string;
  notice: string;
};

const GROUP_LABELS: Record<PublishIssueGroupId, string> = {
  lesson: "Lesson details",
  outcomes: "Learning outcomes",
  design: "Title and design",
  content: "Lesson content",
  media: "Images and video",
  questions: "Questions",
  interactions: "Buttons and interactions",
  widgets: "Lesson tools",
  package: "Web package",
};

const GROUP_ORDER = Object.keys(GROUP_LABELS) as PublishIssueGroupId[];

function blockFromError(document: LessonDocument, error: string): LessonBlock | undefined {
  const match = error.match(/^blocks\[(\d+)]/);
  if (match) return document.blocks[Number(match[1])];
  const assetMatch = error.match(/^assets\[(\d+)]/);
  const asset = assetMatch ? document.assets[Number(assetMatch[1])] : undefined;
  const unassignedBlockId = error.match(/^blocks\.(.+?) must be assigned/)?.[1];
  if (unassignedBlockId) return document.blocks.find((block) => block.id === unassignedBlockId);
  return asset
    ? document.blocks.find((block) =>
        (block.kind === "image" || block.kind === "video") && block.assetId === asset.id)
    : undefined;
}

function sectionFromError(document: LessonDocument, error: string): LessonSection | undefined {
  const match = error.match(/^sections\[(\d+)]/);
  return match ? document.sections[Number(match[1])] : undefined;
}

function groupForValidationError(
  document: LessonDocument,
  error: string,
): PublishIssueGroupId {
  const section = sectionFromError(document, error);
  if (section?.type === "title") return "design";
  if (section?.type === "outcomes") return "outcomes";
  if (section) return "content";
  if (error.startsWith("brief.outcomes")) return "outcomes";
  if (error.startsWith("brief.") || error === "brief is required.") return "lesson";
  if (error.startsWith("theme")) return "design";
  if (error.startsWith("assets") || /embedded lesson images/i.test(error)) return "media";
  if (error.startsWith("widgets")) return "widgets";

  const block = blockFromError(document, error);
  if (block?.kind === "question") return "questions";
  if (block?.kind === "button" || error.includes(".interactions")) return "interactions";
  if (block?.kind === "image" || block?.kind === "video") return "media";
  if (block) return "content";
  return "lesson";
}

function blockName(block: LessonBlock | undefined): string {
  const title = block?.title.trim();
  return title ? `“${title}”` : "the affected block";
}

function validationIssueCopy(
  document: LessonDocument,
  error: string,
): Pick<LessonPublishIssue, "title" | "action"> {
  const block = blockFromError(document, error);
  const section = sectionFromError(document, error);
  const namedBlock = blockName(block);

  if (error === "title is required.") {
    return { title: "Add a lesson title", action: "Select the title page and enter the learner-facing lesson title." };
  }
  if (error.startsWith("brief.sourceTitle")) {
    return { title: "Name the source material", action: "Open AI lesson and complete the curated source title." };
  }
  if (error.startsWith("brief.sourceSummary")) {
    return { title: "Complete the curated source summary", action: "Open AI lesson and provide at least 40 characters of source content." };
  }
  if (error.startsWith("brief.audience")) {
    return { title: "Describe the learners", action: "Open AI lesson and add the audience and expected prior knowledge." };
  }
  if (error.startsWith("brief.outcomes")) {
    return { title: "Add a clear learning outcome", action: "Select Learning outcomes and add at least one complete outcome." };
  }
  if (error.startsWith("brief.durationMinutes")) {
    return { title: "Set a valid lesson duration", action: "Open AI lesson and choose a duration from 1 to 240 minutes." };
  }
  if (error.startsWith("brief.inclusions")) {
    return { title: "Add a required lesson inclusion", action: "Open AI lesson and list what this lesson must contain." };
  }
  if (section?.type === "outcomes" && error.includes(".presentation.image.altText")) {
    return { title: "Describe the outcomes image", action: "Select Learning outcomes and add meaningful alternative text for the image." };
  }
  if (section?.type === "outcomes" && error.includes(".presentation.syllabusLinks")) {
    return { title: "Repair a syllabus reference", action: "Select Learning outcomes and complete or remove the affected syllabus link." };
  }
  if (section?.type === "title" && error.includes(".presentation.cover")) {
    return { title: "Repair the title image", action: "Select the title page and replace or remove the affected cover image setting." };
  }
  if (section?.type === "title" && error.includes(".presentation")) {
    return { title: "Repair the title design", action: "Select the title page and restore a complete supported presentation setting." };
  }
  if (section && (section.type === "content" || section.type === "practice" || section.type === "recap") && error.includes(".presentation")) {
    return { title: `Repair ${section.title || "page"} pacing`, action: "Select the affected page and choose a supported layout and page size." };
  }
  if (section && error.includes(".title")) {
    return { title: "Name the lesson page", action: "Open Pages, select the affected page, and add its learner-facing title." };
  }
  if (section && error.includes(".body")) {
    return { title: `Complete ${section.title || "the lesson page"}`, action: "Select the affected page and add its supporting text." };
  }
  if (error.startsWith("theme")) {
    return { title: "Repair the lesson design settings", action: "Open Design or the title page and restore a complete supported setting." };
  }
  if (error.startsWith("assets")) {
    if (error.includes("transcript")) {
      return { title: "Add the required video transcript", action: `Select ${namedBlock} and add a complete transcript before publishing.` };
    }
    if (error.includes("altTextDraft")) {
      return { title: "Describe an image", action: `Select ${namedBlock} and add meaningful alternative text.` };
    }
    return { title: "Repair a media asset", action: `Select ${namedBlock} and complete, replace, or remove its media.` };
  }
  if (block?.kind === "question") {
    if (error.includes("reviewStatus")) {
      return { title: `Review question ${namedBlock}`, action: "Open the question settings, verify the answer and feedback, then mark it reviewed." };
    }
    return { title: `Complete question ${namedBlock}`, action: "Open the question settings and complete its answer, choices, and feedback." };
  }
  if (block?.kind === "button" || error.includes(".interactions")) {
    return { title: `Repair the action on ${namedBlock}`, action: "Open the block settings and choose a complete supported click action and target." };
  }
  if (block) {
    return { title: `Complete ${namedBlock}`, action: "Select the block and complete the highlighted content settings." };
  }
  if (error.startsWith("widgets")) {
    return { title: "Repair a lesson tool", action: "Remove the unavailable tool or reconnect it from the Interact menu." };
  }
  if (/embedded lesson images/i.test(error)) {
    return { title: "Reduce uploaded image size", action: "Remove or replace an uploaded image so the lesson stays portable." };
  }
  return { title: "Resolve a lesson document issue", action: "Return to Build and complete the affected lesson setting." };
}

function validationIssue(
  document: LessonDocument,
  error: string,
  index: number,
): LessonPublishIssue {
  const copy = validationIssueCopy(document, error);
  return {
    id: `validation-${index}`,
    severity: "blocking",
    groupId: groupForValidationError(document, error),
    title: copy.title,
    detail: error,
    action: copy.action,
  };
}

type ValidationExportCoverage = { key: string; target: string };

function indexedPath(error: string, collection: string): number | undefined {
  const match = error.match(new RegExp(`^${collection}\\[(\\d+)]`));
  return match ? Number(match[1]) : undefined;
}

function validationExportCoverage(
  document: LessonDocument,
  error: string,
): ValidationExportCoverage | undefined {
  const section = sectionFromError(document, error);
  if (section?.type === "title" && error.includes(".presentation.cover")) {
    return { key: "cover-image", target: section.id };
  }
  if (section?.type === "outcomes" && error.includes(".presentation.image")) {
    return { key: "outcomes-image", target: section.id };
  }
  if (section?.type === "outcomes" && error.includes(".presentation.syllabusLinks")) {
    const index = error.match(/\.syllabusLinks\[(\d+)]/)?.[1];
    return { key: "syllabus-links", target: `${section.id}:${index ?? error}` };
  }
  const assetIndex = indexedPath(error, "assets");
  if (assetIndex !== undefined) {
    return { key: "media", target: document.assets[assetIndex]?.id ?? `asset-${assetIndex}` };
  }
  if (/embedded lesson images/i.test(error)) return undefined;
  const widgetIndex = indexedPath(error, "widgets");
  if (widgetIndex !== undefined) {
    return { key: "widgets", target: document.widgets[widgetIndex]?.id ?? `widget-${widgetIndex}` };
  }
  const block = blockFromError(document, error);
  if (block?.kind === "button") return { key: "buttons", target: block.id };
  if (error.includes(".interactions")) {
    const interactionIndex = error.match(/\.interactions\[(\d+)]/)?.[1] ?? error;
    return block ? { key: "interactions", target: `${block.id}:${interactionIndex}` } : undefined;
  }
  if (block?.kind === "question") return { key: "questions", target: block.id };
  if (block?.kind === "image" || block?.kind === "video") return { key: "media", target: block.id };
  if (block?.kind === "iframe") {
    return { key: error.includes("fallbackUrl") ? "embed-fallbacks" : "embeds", target: block.id };
  }
  return undefined;
}

function groupForExportWarning(warning: string): PublishIssueGroupId {
  const value = warning.toLowerCase();
  if (/widget|companion|calculator|tool/.test(value)) return "widgets";
  if (/question/.test(value)) return "questions";
  if (/interaction|button/.test(value)) return "interactions";
  if (/syllabus|outcome/.test(value)) return "outcomes";
  if (/image|video|media|cover/.test(value)) return "media";
  if (/embed|iframe|content block/.test(value)) return "content";
  return "package";
}

function exportWarningIssue(warning: string, index: number): LessonPublishIssue {
  const lower = warning.toLowerCase();
  const isFallbackAdvice = /no external fallback|missing (an )?external fallback/.test(lower);
  const groupId = groupForExportWarning(warning);
  let title = "Resolve a web export issue";
  let action = "Return to Build and complete the affected content before publishing.";

  if (/media block/.test(lower)) {
    title = "Finish lesson media";
    action = "Complete, replace, or remove every unfinished image and video block.";
  } else if (/cover/.test(lower)) {
    title = "Repair the title image";
    action = "Select the title page and replace or remove the unsafe cover image.";
  } else if (/outcomes image/.test(lower)) {
    title = "Finish the outcomes image";
    action = "Select Learning outcomes and complete or remove its image.";
  } else if (/question/.test(lower)) {
    title = "Finish learner question checking";
    action = "Complete and review each question answer and its feedback.";
  } else if (/syllabus link/.test(lower)) {
    title = "Finish syllabus references";
    action = "Complete or remove each affected syllabus link in Learning outcomes.";
  } else if (/button block/.test(lower)) {
    title = "Finish button actions";
    action = "Give each button one complete supported click action.";
  } else if (/additional button interaction/.test(lower)) {
    title = "Use one action per button";
    action = "Keep one primary click action on each button, and move any other actions to separate buttons or block controls.";
  } else if (/block interaction.*(?:incomplete|unsafe)/.test(lower)) {
    title = "Finish block interactions";
    action = "Complete the label, secure link, or target for every affected block action.";
  } else if (/interaction/.test(lower)) {
    title = "Replace unsupported interactions";
    action = "Edit the affected blocks so every interaction works in standalone HTML.";
  } else if (isFallbackAdvice) {
    title = "Add an embed fallback link";
    action = "Add an external HTTPS fallback page so learners can open the content if embedding is blocked.";
  } else if (/embed block/.test(lower)) {
    title = "Finish embedded content";
    action = "Add a secure source and accessible title to each embed, or remove the block.";
  } else if (/widget|companion|calculator|tool/.test(lower)) {
    title = "Complete lesson tool files";
    action = "Reconnect the affected tool or remove its chip before creating the web package.";
  }

  return {
    id: `export-${index}`,
    severity: isFallbackAdvice ? "advisory" : "blocking",
    groupId,
    title,
    detail: warning,
    action,
  };
}

function exportWarningDedupeKey(warning: string): string | undefined {
  const lower = warning.toLowerCase();
  if (/title cover|cover image/.test(lower)) return "cover-image";
  if (/outcomes image/.test(lower)) return "outcomes-image";
  if (/syllabus link/.test(lower)) return "syllabus-links";
  if (/media block|image block|video block/.test(lower)) return "media";
  if (/question block/.test(lower)) return "questions";
  if (/button block/.test(lower)) return "buttons";
  if (/unsupported interaction|interaction.*not implemented|block interaction.*(?:incomplete|unsafe)|additional button interaction/.test(lower)) return "interactions";
  if (/no external fallback|missing (an )?external fallback/.test(lower)) return "embed-fallbacks";
  if (/embed block/.test(lower)) return "embeds";
  if (/widget|companion|calculator|lesson tool/.test(lower)) return "widgets";
  return undefined;
}

function exportWarningCoverageCount(warning: string, key: string): number | undefined {
  const count = Number(warning.match(/^\s*(\d+)\b/)?.[1]);
  if (Number.isInteger(count) && count > 0) return count;
  return key === "cover-image" || key === "outcomes-image" ? 1 : undefined;
}

export function createLessonPublishReadiness(
  document: LessonDocument,
  exportWarnings: readonly string[] = [],
  packageError?: string,
): LessonPublishReadiness {
  const validation = validateLessonDocument(document);
  const validationErrors = validation.ok ? [] : validation.errors;
  const issues: LessonPublishIssue[] = validationErrors.length === 0
    ? []
    : validationErrors.map((error, index) => validationIssue(document, error, index));

  const validationCoverage = new Map<string, Set<string>>();
  validationErrors.forEach((error) => {
    const coverage = validationExportCoverage(document, error);
    if (!coverage) return;
    const targets = validationCoverage.get(coverage.key) ?? new Set<string>();
    targets.add(coverage.target);
    validationCoverage.set(coverage.key, targets);
  });

  issues.push(...exportWarnings.flatMap((warning, index) => {
    const key = exportWarningDedupeKey(warning);
    const requiredCoverage = key ? exportWarningCoverageCount(warning, key) : undefined;
    const coveredTargets = key ? validationCoverage.get(key)?.size ?? 0 : 0;
    return requiredCoverage !== undefined && coveredTargets >= requiredCoverage
      ? []
      : [exportWarningIssue(warning, index)];
  }));
  if (packageError) {
    issues.push({
      id: "package-error",
      severity: "blocking",
      groupId: "package",
      title: "Prepare the web package again",
      detail: packageError,
      action: "Close and reopen Publish. If it still fails, keep an authoring copy before trying again.",
    });
  }

  const blockingCount = issues.filter((issue) => issue.severity === "blocking").length;
  const advisoryCount = issues.length - blockingCount;
  const groups = GROUP_ORDER.flatMap((id) => {
    const groupedIssues = issues.filter((issue) => issue.groupId === id);
    return groupedIssues.length ? [{ id, label: GROUP_LABELS[id], issues: groupedIssues }] : [];
  });

  return {
    status: blockingCount > 0 ? "draft" : advisoryCount > 0 ? "ready-with-advisories" : "ready",
    canPublish: blockingCount === 0,
    blockingCount,
    advisoryCount,
    groups,
  };
}

export function createLessonPackageDownloadPlan(
  readiness: LessonPublishReadiness,
  packageFilename: string,
): LessonPackageDownloadPlan {
  if (readiness.canPublish) {
    return {
      kind: "public",
      filename: packageFilename,
      label: "Download web package",
      notice: "This package passed the public publishing checks.",
    };
  }

  const filename = /\.zip$/i.test(packageFilename)
    ? packageFilename.replace(/\.zip$/i, "-draft.zip")
    : `${packageFilename}-draft.zip`;
  return {
    kind: "draft",
    filename,
    label: "Download draft package",
    notice: "Testing only — this draft still contains items that must be fixed before public publishing.",
  };
}
