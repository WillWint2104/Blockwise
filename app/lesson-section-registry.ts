import type { BlockKind } from "./lesson-document";

export const LESSON_SECTION_TYPES = [
  "title",
  "outcomes",
  "transition",
  "content",
  "practice",
  "recap",
  "completion",
] as const;

export type LessonSectionType = (typeof LESSON_SECTION_TYPES)[number];

export type LessonSectionPresentation =
  | "immersive-hero"
  | "outcome-overview"
  | "chapter-transition"
  | "editorial-flow"
  | "guided-practice"
  | "summary"
  | "celebration";

interface LessonSectionDefinitionBase {
  type: LessonSectionType;
  label: string;
  purpose: string;
  defaultPresentation: LessonSectionPresentation;
}

interface DesignedLessonSectionDefinition
  extends LessonSectionDefinitionBase {
  acceptsBlocks: false;
  allowedBlockKinds: readonly [];
}

interface BlockLessonSectionDefinition extends LessonSectionDefinitionBase {
  acceptsBlocks: true;
  allowedBlockKinds: readonly BlockKind[];
}

export type LessonSectionDefinition =
  | DesignedLessonSectionDefinition
  | BlockLessonSectionDefinition;

/**
 * Sections that are composed by the theme rather than the block editor.
 * Their content belongs to the section schema so every theme can present it
 * as one intentional page instead of a stack of card-like blocks.
 */
export const DESIGNED_LESSON_SECTION_TYPES = [
  "title",
  "outcomes",
  "transition",
  "completion",
] as const satisfies readonly LessonSectionType[];

/** Sections whose content is authored as a paced sequence of blocks. */
export const BLOCK_LESSON_SECTION_TYPES = [
  "content",
  "practice",
  "recap",
] as const satisfies readonly LessonSectionType[];

export const LESSON_SECTION_REGISTRY = {
  title: {
    type: "title",
    label: "Lesson title",
    purpose:
      "Introduce the lesson, its subject, and its visual tone without competing content.",
    defaultPresentation: "immersive-hero",
    acceptsBlocks: false,
    allowedBlockKinds: [],
  },
  outcomes: {
    type: "outcomes",
    label: "Learning outcomes",
    purpose:
      "Set clear expectations for what learners will know or be able to do.",
    defaultPresentation: "outcome-overview",
    acceptsBlocks: false,
    allowedBlockKinds: [],
  },
  transition: {
    type: "transition",
    label: "Section transition",
    purpose:
      "Create a spacious visual pause and introduce the next phase of learning.",
    defaultPresentation: "chapter-transition",
    acceptsBlocks: false,
    allowedBlockKinds: [],
  },
  content: {
    type: "content",
    label: "Teaching content",
    purpose:
      "Develop an idea through a coherent sequence of explanation, media, examples, and checks.",
    defaultPresentation: "editorial-flow",
    acceptsBlocks: true,
    allowedBlockKinds: [
      "text",
      "callout",
      "image",
      "video",
      "iframe",
      "code",
      "button",
      "question",
    ],
  },
  practice: {
    type: "practice",
    label: "Guided practice",
    purpose:
      "Give learners an active, question-led sequence with enough support to make progress.",
    defaultPresentation: "guided-practice",
    acceptsBlocks: true,
    allowedBlockKinds: [
      "question",
      "text",
      "callout",
      "image",
      "iframe",
      "code",
      "button",
    ],
  },
  recap: {
    type: "recap",
    label: "Lesson recap",
    purpose:
      "Consolidate key ideas and provide a concise final check before completion.",
    defaultPresentation: "summary",
    acceptsBlocks: true,
    allowedBlockKinds: ["text", "callout", "image", "button", "question"],
  },
  completion: {
    type: "completion",
    label: "Lesson completion",
    purpose:
      "Confirm progress, reinforce achievement, and provide a clear next action.",
    defaultPresentation: "celebration",
    acceptsBlocks: false,
    allowedBlockKinds: [],
  },
} as const satisfies Record<LessonSectionType, LessonSectionDefinition>;

export function isLessonSectionType(
  value: unknown,
): value is LessonSectionType {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(LESSON_SECTION_REGISTRY, value)
  );
}

export function getLessonSectionDefinition<TType extends LessonSectionType>(
  type: TType,
): (typeof LESSON_SECTION_REGISTRY)[TType] {
  return LESSON_SECTION_REGISTRY[type];
}

export function sectionAcceptsBlocks(type: LessonSectionType): boolean {
  return LESSON_SECTION_REGISTRY[type].acceptsBlocks;
}

export function getAllowedBlockKinds(
  type: LessonSectionType,
): readonly BlockKind[] {
  return LESSON_SECTION_REGISTRY[type].allowedBlockKinds;
}

export function isBlockKindAllowedInSection(
  type: LessonSectionType,
  blockKind: BlockKind,
): boolean {
  const allowedBlockKinds: readonly BlockKind[] =
    LESSON_SECTION_REGISTRY[type].allowedBlockKinds;
  return allowedBlockKinds.includes(blockKind);
}
