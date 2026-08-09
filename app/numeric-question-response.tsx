"use client";

import { useState } from "react";
import type { NumericQuestionBlock } from "./lesson-document";
import { gradeQuestion, questionCanBeGraded } from "./question-engine";

const statusLabel = (status: "empty" | "invalid" | "correct" | "incorrect" | "unconfigured") => {
  if (status === "correct") return "Correct";
  if (status === "incorrect") return "Not correct yet";
  if (status === "unconfigured") return "Setup required";
  return "Answer required";
};

export function NumericQuestionResponse({ block }: { block: NumericQuestionBlock }) {
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const configured = questionCanBeGraded(block);
  const grade = submitted ? gradeQuestion(block, { questionType: "numeric", raw: answer }) : null;
  const feedback = grade
    ? `${statusLabel(grade.status)}: ${grade.feedback}`
    : configured
      ? ""
      : "Setup required: this question needs a reviewed answer and tolerance.";
  const inputId = `${block.id}-numeric-answer`;
  const helpId = `${block.id}-numeric-help`;
  const feedbackId = `${block.id}-feedback`;

  return <form
    className="answer-row question-response"
    onClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => event.stopPropagation()}
    onSubmit={(event) => { event.preventDefault(); if (configured) setSubmitted(true); }}
  >
    <fieldset disabled={!configured}>
      <legend className="sr-only">{block.body}</legend>
      <label htmlFor={inputId}>Your answer</label>
      <small id={helpId}>Use a number or simple fraction, such as -2, 0.5, 1/2, or 3e2.</small>
      <div className="question-input-row">
        <input
          id={inputId}
          inputMode="decimal"
          enterKeyHint="done"
          value={answer}
          onChange={(event) => { setAnswer(event.target.value); setSubmitted(false); }}
          placeholder="Enter a number or fraction"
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
