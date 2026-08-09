import type { QuestionBlock } from "./lesson-document";
import { NumericQuestionResponse } from "./numeric-question-response";
import { questionCanBeGraded } from "./question-engine";
import { SingleChoiceQuestionResponse } from "./single-choice-question-response";

export function QuestionResponse({ block, mode }: { block: QuestionBlock; mode: "build" | "preview" }) {
  if (mode === "build") {
    const typeLabel = block.questionType === "numeric" ? "Numeric response" : "Single choice";
    const detail = block.questionType === "numeric"
      ? "Number, decimal, exponent, or simple fraction"
      : `${block.options.length} answer options`;
    return <div className="question-author-preview">
      <span>{typeLabel}</span>
      <strong>{questionCanBeGraded(block) ? "Ready to test in Preview" : "Answer setup needs review"}</strong>
      <small>{detail}. Learner responses are available in Preview mode.</small>
    </div>;
  }
  return block.questionType === "numeric"
    ? <NumericQuestionResponse block={block} />
    : <SingleChoiceQuestionResponse block={block} />;
}
