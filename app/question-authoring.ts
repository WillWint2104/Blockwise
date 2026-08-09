import type {
  NumericQuestionBlock,
  QuestionBlock,
  QuestionOption,
  SingleChoiceQuestionBlock,
} from "./lesson-document";

export type QuestionType = QuestionBlock["questionType"];

export const QUESTION_TYPE_OPTIONS: ReadonlyArray<{
  value: QuestionType;
  label: string;
  detail: string;
}> = [
  { value: "numeric", label: "Numeric", detail: "Numbers, decimals, exponents, or simple fractions" },
  { value: "single-choice", label: "Single choice", detail: "One correct option; true/false uses two options" },
];

const defaultOptions = (): QuestionOption[] => [
  { id: "option-a", label: "First option" },
  { id: "option-b", label: "Second option" },
  { id: "option-c", label: "Third option" },
];

const sharedQuestionFields = (block: QuestionBlock) => ({
  id: block.id,
  kind: block.kind,
  version: block.version,
  title: block.title,
  body: block.body,
  interactions: block.interactions,
  locked: block.locked,
  correctFeedback: block.correctFeedback,
  incorrectFeedback: block.incorrectFeedback,
  reviewStatus: "draft" as const,
});

export function changeQuestionType(block: QuestionBlock, questionType: QuestionType): QuestionBlock {
  if (block.questionType === questionType) return block;
  const shared = sharedQuestionFields(block);
  if (questionType === "numeric") {
    return {
      ...shared,
      variant: "numeric-check",
      questionType,
      answer: null,
      tolerance: null,
    } satisfies NumericQuestionBlock;
  }
  return {
    ...shared,
    variant: "single-choice",
    questionType,
    options: defaultOptions(),
    correctOptionId: null,
  } satisfies SingleChoiceQuestionBlock;
}

const nextOptionId = (options: QuestionOption[]) => {
  let index = options.length + 1;
  let id = `option-${index}`;
  const existing = new Set(options.map((option) => option.id));
  while (existing.has(id)) { index += 1; id = `option-${index}`; }
  return id;
};

export function addQuestionOption(block: SingleChoiceQuestionBlock): SingleChoiceQuestionBlock {
  if (block.options.length >= 8) return block;
  const id = nextOptionId(block.options);
  return {
    ...block,
    options: [...block.options, { id, label: `Option ${block.options.length + 1}` }],
    reviewStatus: "draft",
  };
}

export function updateQuestionOption(
  block: SingleChoiceQuestionBlock,
  optionId: string,
  patch: Partial<Pick<QuestionOption, "label" | "feedback">>,
): SingleChoiceQuestionBlock {
  return {
    ...block,
    options: block.options.map((option) => option.id === optionId ? { ...option, ...patch } : option),
    reviewStatus: "draft",
  };
}

export function removeQuestionOption(block: SingleChoiceQuestionBlock, optionId: string): SingleChoiceQuestionBlock {
  if (block.options.length <= 2) return block;
  return {
    ...block,
    options: block.options.filter((option) => option.id !== optionId),
    correctOptionId: block.correctOptionId === optionId ? null : block.correctOptionId,
    reviewStatus: "draft",
  };
}

export function questionIsReviewable(block: QuestionBlock): boolean {
  const feedbackReady = block.correctFeedback.trim().length > 0 && block.incorrectFeedback.trim().length > 0;
  if (!feedbackReady) return false;
  if (block.questionType === "numeric") {
    return block.answer !== null
      && Number.isFinite(block.answer)
      && block.tolerance !== null
      && Number.isFinite(block.tolerance)
      && block.tolerance >= 0
      && (block.alternativeAnswers?.every(Number.isFinite) ?? true);
  }
  const ids = new Set(block.options.map((option) => option.id));
  return block.options.length >= 2
    && block.options.length <= 8
    && block.options.every((option) => option.label.trim().length > 0)
    && block.correctOptionId !== null
    && ids.has(block.correctOptionId);
}
