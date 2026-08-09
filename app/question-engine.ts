import type { QuestionBlock } from "./lesson-document";

export type NumericResponseResult = "empty" | "invalid" | "correct" | "incorrect";
export type QuestionGradeStatus = NumericResponseResult | "unconfigured";

export type QuestionResponse =
  | { questionType: "numeric"; raw: string }
  | { questionType: "single-choice"; optionId: string | null };

export type QuestionGrade = {
  status: QuestionGradeStatus;
  feedback: string;
  normalizedValue?: number;
};

const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const SIMPLE_FRACTION = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*\/\s*((?:\d+(?:\.\d*)?|\.\d+))$/;

export function parseNumericResponse(raw: string): number | null {
  const value = raw.trim().replace(/\u2212/g, "-");
  if (!value) return null;
  if (DECIMAL_NUMBER.test(value)) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const fraction = SIMPLE_FRACTION.exec(value);
  if (!fraction) return null;
  const numerator = Number(fraction[1]);
  const denominator = Number(fraction[2]);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  const parsed = numerator / denominator;
  return Number.isFinite(parsed) ? parsed : null;
}

const correctFeedback = (block: QuestionBlock) =>
  block.correctFeedback.trim() || "Your answer is correct.";

const incorrectFeedback = (block: QuestionBlock) =>
  block.incorrectFeedback.trim() || "Review the question and try again.";

export function questionCanBeGraded(block: QuestionBlock): boolean {
  if (block.reviewStatus !== "reviewed") return false;
  if (!block.correctFeedback.trim() || !block.incorrectFeedback.trim()) return false;
  if (block.questionType === "numeric") {
    return block.answer !== null
      && block.tolerance !== null
      && Number.isFinite(block.answer)
      && Number.isFinite(block.tolerance)
      && block.tolerance >= 0
      && (block.alternativeAnswers?.every(Number.isFinite) ?? true);
  }
  return block.options.length >= 2
    && block.options.length <= 8
    && block.options.every((option) => option.label.trim().length > 0)
    && block.correctOptionId !== null
    && block.options.some((option) => option.id === block.correctOptionId);
}

export function gradeQuestion(block: QuestionBlock, response: QuestionResponse): QuestionGrade {
  if (block.questionType === "numeric") {
    if (response.questionType !== "numeric") {
      return { status: "invalid", feedback: "This response does not match the question type." };
    }
    if (!questionCanBeGraded(block)) {
      return { status: "unconfigured", feedback: "This question needs a reviewed answer before it can be checked." };
    }
    const raw = response.raw;
    if (!raw.trim()) return { status: "empty", feedback: "Enter an answer before checking." };
    const value = parseNumericResponse(raw);
    if (value === null) return { status: "invalid", feedback: "Use a number or simple fraction, such as -2, 0.5, 1/2, or 3e2." };
    const acceptedAnswers = [block.answer!, ...(block.alternativeAnswers ?? [])];
    const tolerance = block.tolerance!;
    const isCorrect = acceptedAnswers.some((answer) => {
      const boundaryGuard = Number.EPSILON * Math.max(1, Math.abs(value), Math.abs(answer)) * 4;
      return Math.abs(value - answer) <= tolerance + boundaryGuard;
    });
    return {
      status: isCorrect ? "correct" : "incorrect",
      feedback: isCorrect ? correctFeedback(block) : incorrectFeedback(block),
      normalizedValue: value,
    };
  }

  if (response.questionType !== "single-choice") {
    return { status: "invalid", feedback: "This response does not match the question type." };
  }
  if (!questionCanBeGraded(block)) {
    return { status: "unconfigured", feedback: "This question needs reviewed choices and a correct answer before it can be checked." };
  }
  if (response.optionId === null) return { status: "empty", feedback: "Choose one answer before checking." };
  const selected = block.options.find((option) => option.id === response.optionId);
  if (!selected) return { status: "invalid", feedback: "That option is no longer available. Choose one of the displayed answers." };
  const isCorrect = selected.id === block.correctOptionId;
  return {
    status: isCorrect ? "correct" : "incorrect",
    feedback: isCorrect
      ? correctFeedback(block)
      : selected.feedback?.trim() || incorrectFeedback(block),
  };
}

export function evaluateNumericResponse(
  raw: string,
  answer: number,
  tolerance: number,
): NumericResponseResult {
  if (!raw.trim()) return "empty";
  const parsed = parseNumericResponse(raw);
  if (parsed === null) return "invalid";
  const boundaryGuard = Number.EPSILON * Math.max(1, Math.abs(parsed), Math.abs(answer)) * 4;
  return Math.abs(parsed - answer) <= tolerance + boundaryGuard ? "correct" : "incorrect";
}
