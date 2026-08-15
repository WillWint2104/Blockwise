import type {
  AlgebraicExpressionQuestionBlock,
  ChoiceOption,
  MultipleSelectQuestionBlock,
  NumericQuestionBlock,
  QuestionBlock,
  SingleChoiceQuestionBlock,
} from "./lesson-document";
import { parseAlgebraicExpression } from "./question-engine";

export type QuestionType = QuestionBlock["questionType"];

export const QUESTION_TYPE_OPTIONS: ReadonlyArray<{
  value: QuestionType;
  label: string;
  detail: string;
}> = [
  { value: "numeric", label: "Numeric", detail: "Numbers, decimals, exponents, or simple fractions" },
  { value: "single-choice", label: "Single choice", detail: "One correct option; true/false uses two options" },
  { value: "multiple-select", label: "Multiple select", detail: "Learners choose every correct option" },
  { value: "algebraic-expression", label: "Algebraic expression", detail: "Equivalent expressions using standard maths syntax" },
];

export type ChoiceQuestionBlock = SingleChoiceQuestionBlock | MultipleSelectQuestionBlock;

const defaultOptions = (): ChoiceOption[] => [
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
  switch (questionType) {
    case "numeric":
      return {
        ...shared,
        variant: "numeric-check",
        questionType,
        answer: null,
        tolerance: null,
      } satisfies NumericQuestionBlock;
    case "single-choice":
      return {
        ...shared,
        variant: "single-choice",
        questionType,
        options: defaultOptions(),
        correctOptionId: null,
      } satisfies SingleChoiceQuestionBlock;
    case "multiple-select":
      return {
        ...shared,
        variant: "multiple-select",
        questionType,
        options: defaultOptions(),
        correctOptionIds: [],
      } satisfies MultipleSelectQuestionBlock;
    case "algebraic-expression":
      return {
        ...shared,
        variant: "algebraic-expression",
        questionType,
        answer: null,
      } satisfies AlgebraicExpressionQuestionBlock;
  }
}

const nextOptionId = (options: ChoiceOption[]) => {
  let index = options.length + 1;
  let id = `option-${index}`;
  const existing = new Set(options.map((option) => option.id));
  while (existing.has(id)) { index += 1; id = `option-${index}`; }
  return id;
};

export function addQuestionOption<T extends ChoiceQuestionBlock>(block: T): T {
  if (block.options.length >= 8) return block;
  const id = nextOptionId(block.options);
  return {
    ...block,
    options: [...block.options, { id, label: `Option ${block.options.length + 1}` }],
    reviewStatus: "draft",
  } as T;
}

export function updateQuestionOption<T extends ChoiceQuestionBlock>(
  block: T,
  optionId: string,
  patch: Partial<Pick<ChoiceOption, "label" | "feedback">>,
): T {
  return {
    ...block,
    options: block.options.map((option) => option.id === optionId ? { ...option, ...patch } : option),
    reviewStatus: "draft",
  } as T;
}

export function removeQuestionOption<T extends ChoiceQuestionBlock>(block: T, optionId: string): T {
  if (block.options.length <= 2) return block;
  const answerPatch = block.questionType === "single-choice"
    ? { correctOptionId: block.correctOptionId === optionId ? null : block.correctOptionId }
    : { correctOptionIds: block.correctOptionIds.filter((id) => id !== optionId) };
  return {
    ...block,
    options: block.options.filter((option) => option.id !== optionId),
    ...answerPatch,
    reviewStatus: "draft",
  } as T;
}

export function reorderQuestionOption<T extends ChoiceQuestionBlock>(
  block: T,
  optionId: string,
  destinationIndex: number,
): T {
  const sourceIndex = block.options.findIndex((option) => option.id === optionId);
  const boundedDestination = Math.max(0, Math.min(destinationIndex, block.options.length - 1));
  if (sourceIndex < 0 || sourceIndex === boundedDestination) return block;
  const options = [...block.options];
  const [option] = options.splice(sourceIndex, 1);
  options.splice(boundedDestination, 0, option);
  return { ...block, options, reviewStatus: "draft" } as T;
}

export function setQuestionOptionCorrect<T extends ChoiceQuestionBlock>(
  block: T,
  optionId: string,
  correct: boolean,
): T {
  if (!block.options.some((option) => option.id === optionId)) return block;
  if (block.questionType === "single-choice") {
    return {
      ...block,
      correctOptionId: correct ? optionId : null,
      reviewStatus: "draft",
    } as T;
  }
  const selected = new Set(block.correctOptionIds);
  if (correct) selected.add(optionId);
  else selected.delete(optionId);
  return {
    ...block,
    correctOptionIds: block.options.map((option) => option.id).filter((id) => selected.has(id)),
    reviewStatus: "draft",
  } as T;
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
  if (block.questionType === "algebraic-expression") {
    return block.answer !== null && parseAlgebraicExpression(block.answer) !== null;
  }
  const ids = new Set(block.options.map((option) => option.id));
  const choicesReady = block.options.length >= 2
    && block.options.length <= 8
    && block.options.every((option) => option.label.trim().length > 0);
  if (!choicesReady) return false;
  if (block.questionType === "single-choice") {
    return block.correctOptionId !== null && ids.has(block.correctOptionId);
  }
  const correctIds = new Set(block.correctOptionIds);
  return correctIds.size >= 1
    && correctIds.size === block.correctOptionIds.length
    && block.correctOptionIds.every((id) => ids.has(id));
}
