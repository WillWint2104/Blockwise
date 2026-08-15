import { AlgebraicExpressionQuestionResponse } from "./algebraic-expression-question-response";
import type { QuestionBlock } from "./lesson-document";
import { MultipleSelectQuestionResponse } from "./multiple-select-question-response";
import { NumericQuestionResponse } from "./numeric-question-response";
import { questionCanBeGraded } from "./question-engine";
import { SingleChoiceQuestionResponse } from "./single-choice-question-response";

export function QuestionResponse({ block, mode }: { block: QuestionBlock; mode: "build" | "preview" }) {
  if (mode === "build") {
    const typeLabel = block.questionType === "numeric"
      ? "Numeric response"
      : block.questionType === "single-choice"
        ? "Single choice"
        : block.questionType === "multiple-select"
          ? "Multiple select"
          : "Algebraic expression";
    const detail = block.questionType === "numeric"
      ? "Number, decimal, exponent, or simple fraction"
      : block.questionType === "single-choice"
        ? `${block.options.length} answer options`
        : block.questionType === "multiple-select"
          ? `${block.options.length} answer options; select all that apply`
          : "Equivalent algebraic expressions are accepted";
    return <div className="question-author-preview">
      <span>{typeLabel}</span>
      <strong>{questionCanBeGraded(block) ? "Ready to test in Preview" : "Answer setup needs review"}</strong>
      <small>{detail}. Learner responses are available in Preview mode.</small>
    </div>;
  }

  if (block.questionType === "numeric") return <NumericQuestionResponse block={block} />;
  if (block.questionType === "single-choice") return <SingleChoiceQuestionResponse block={block} />;
  if (block.questionType === "multiple-select") return <MultipleSelectQuestionResponse block={block} />;
  return <AlgebraicExpressionQuestionResponse block={block} />;
}
