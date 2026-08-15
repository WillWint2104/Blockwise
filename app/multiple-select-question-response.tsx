"use client";

import { useState } from "react";
import type { MultipleSelectQuestionBlock } from "./lesson-document";
import { gradeQuestion, questionCanBeGraded } from "./question-engine";

const statusLabel = (status: "empty" | "invalid" | "correct" | "incorrect" | "unconfigured") => {
  if (status === "correct") return "Correct";
  if (status === "incorrect") return "Not correct yet";
  if (status === "invalid") return "Check your answer";
  if (status === "unconfigured") return "Setup required";
  return "Answer required";
};

export function MultipleSelectQuestionResponse({ block }: { block: MultipleSelectQuestionBlock }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const configured = questionCanBeGraded(block);
  const grade = submitted
    ? gradeQuestion(block, { questionType: "multiple-select", optionIds: selected })
    : null;
  const feedback = grade
    ? `${statusLabel(grade.status)}: ${grade.feedback}`
    : configured
      ? ""
      : "Setup required: this question needs reviewed choices and at least one correct answer.";
  const instructionId = `${block.id}-multiple-select-instruction`;
  const feedbackId = `${block.id}-feedback`;

  const toggleOption = (optionId: string) => {
    setSelected((current) => current.includes(optionId)
      ? current.filter((id) => id !== optionId)
      : [...current, optionId]);
    setSubmitted(false);
  };

  return <form
    className="answer-row question-response choice-response multiple-select-response"
    onClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => event.stopPropagation()}
    onSubmit={(event) => { event.preventDefault(); if (configured) setSubmitted(true); }}
  >
    <fieldset
      disabled={!configured}
      aria-describedby={`${instructionId} ${feedbackId}`}
      aria-invalid={grade?.status === "empty" || grade?.status === "invalid" ? true : undefined}
    >
      <legend className="sr-only">{block.body}</legend>
      <span className="choice-instruction" id={instructionId}>Select all answers that apply</span>
      <div className="question-options">
        {block.options.map((option) => {
          const optionId = `${block.id}-${option.id}`;
          return <label className="question-option" htmlFor={optionId} key={option.id}>
            <input
              id={optionId}
              type="checkbox"
              name={`${block.id}-multiple-select`}
              value={option.id}
              checked={selected.includes(option.id)}
              onChange={() => toggleOption(option.id)}
            />
            <span>{option.label || "Untitled option"}</span>
          </label>;
        })}
      </div>
      <button type="submit">Check answers</button>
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
