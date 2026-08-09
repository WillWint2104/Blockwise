"use client";

import { useState } from "react";
import type { SingleChoiceQuestionBlock } from "./lesson-document";
import { gradeQuestion, questionCanBeGraded } from "./question-engine";

const statusLabel = (status: "empty" | "invalid" | "correct" | "incorrect" | "unconfigured") => {
  if (status === "correct") return "Correct";
  if (status === "incorrect") return "Not correct yet";
  if (status === "unconfigured") return "Setup required";
  return "Answer required";
};

export function SingleChoiceQuestionResponse({ block }: { block: SingleChoiceQuestionBlock }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const configured = questionCanBeGraded(block);
  const grade = submitted
    ? gradeQuestion(block, { questionType: "single-choice", optionId: selected })
    : null;
  const feedback = grade
    ? `${statusLabel(grade.status)}: ${grade.feedback}`
    : configured
      ? ""
      : "Setup required: this question needs reviewed choices and a correct answer.";
  const feedbackId = `${block.id}-feedback`;

  return <form
    className="answer-row question-response choice-response"
    onClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => event.stopPropagation()}
    onSubmit={(event) => { event.preventDefault(); if (configured) setSubmitted(true); }}
  >
    <fieldset
      disabled={!configured}
      aria-describedby={feedbackId}
      aria-invalid={grade?.status === "empty" || grade?.status === "invalid" ? true : undefined}
    >
      <legend className="sr-only">{block.body}</legend>
      <span className="choice-instruction">Select one answer</span>
      <div className="question-options">
        {block.options.map((option) => {
          const optionId = `${block.id}-${option.id}`;
          return <label className="question-option" htmlFor={optionId} key={option.id}>
            <input
              id={optionId}
              type="radio"
              name={`${block.id}-choice`}
              value={option.id}
              checked={selected === option.id}
              onChange={() => { setSelected(option.id); setSubmitted(false); }}
            />
            <span>{option.label || "Untitled option"}</span>
          </label>;
        })}
      </div>
      <button type="submit">Check answer</button>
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
