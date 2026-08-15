"use client";

import { useState } from "react";
import type { AlgebraicExpressionQuestionBlock } from "./lesson-document";
import { gradeQuestion, questionCanBeGraded } from "./question-engine";

const statusLabel = (status: "empty" | "invalid" | "correct" | "incorrect" | "unconfigured") => {
  if (status === "correct") return "Correct";
  if (status === "incorrect") return "Not correct yet";
  if (status === "invalid") return "Check the format";
  if (status === "unconfigured") return "Setup required";
  return "Answer required";
};

export function AlgebraicExpressionQuestionResponse({ block }: { block: AlgebraicExpressionQuestionBlock }) {
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const configured = questionCanBeGraded(block);
  const grade = submitted
    ? gradeQuestion(block, { questionType: "algebraic-expression", raw: answer })
    : null;
  const feedback = grade
    ? `${statusLabel(grade.status)}: ${grade.feedback}`
    : configured
      ? ""
      : "Setup required: this question needs a reviewed algebraic answer.";
  const inputId = `${block.id}-algebraic-answer`;
  const helpId = `${block.id}-algebraic-help`;
  const feedbackId = `${block.id}-feedback`;

  return <form
    className="answer-row question-response algebraic-expression-response"
    onClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => event.stopPropagation()}
    onSubmit={(event) => { event.preventDefault(); if (configured) setSubmitted(true); }}
  >
    <fieldset disabled={!configured}>
      <legend className="sr-only">{block.body}</legend>
      <label htmlFor={inputId}>Your expression</label>
      <small id={helpId}>
        Use single-letter variables and parentheses. You can use implicit multiplication (2x),
        plus (+), minus (-), multiplication (*), division by constants, and whole-number powers (x^2).
      </small>
      <div className="question-input-row">
        <input
          id={inputId}
          type="text"
          inputMode="text"
          enterKeyHint="done"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={answer}
          onChange={(event) => { setAnswer(event.target.value); setSubmitted(false); }}
          placeholder="Enter an expression, such as 2x + 3"
          aria-describedby={`${helpId} ${feedbackId}`}
          aria-invalid={grade?.status === "empty" || grade?.status === "invalid" ? true : undefined}
        />
        <button type="submit">Check</button>
      </div>
    </fieldset>
    <div
      id={feedbackId}
      className={`question-feedback ${grade?.status ?? (!configured ? "unconfigured" : "idle")}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {feedback}
    </div>
  </form>;
}
