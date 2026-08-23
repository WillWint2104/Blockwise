# Blockwise

Blockwise is a modular e-learning authoring system for creating interactive, accessible courses one block at a time.

## Current prototype

The first vertical slice includes:

- a block-based lesson canvas
- text, callout, image, video, iframe, code, reusable Button, and mathematics question blocks
- inline block selection, duplication, deletion, and editable settings
- build and learner preview modes
- a compact authoring Pages drawer for adding, selecting, renaming, reordering, and safely deleting lesson sections
- a collapsible learner section navigator with location progress in Preview and exported lessons
- scroll, chunked, and one-item pacing stored independently on outcomes, content, practice, and recap sections
- outcome-page images with top, left, right, or background placement and per-outcome syllabus links
- shared interaction authoring on every block for reading focus, note highlighting, secure links, and modal detail
- author-defined Button labels, symbols, styles, alignment, and primary click actions
- learner position progress across the current lesson
- numeric questions with decimals, exponents, simple fractions, tolerance, and alternative accepted values
- single-choice questions with stable options and targeted distractor feedback
- multiple-select questions with an exact answer set and targeted distractor feedback
- algebraic-expression questions with bounded, exact polynomial equivalence (no `eval` or external maths service)
- native, accessible learner controls with persistent announced feedback
- bounded undo and redo, including keyboard shortcuts
- automatic device-local draft recovery
- validated Blockwise JSON download and import
- standalone, security-hardened HTML lesson export for static hosting
- draggable, resizable lesson widgets with the supplied calculator
- a registered composition policy separating theme-designed lesson sections from block-authored teaching, practice, and recap
- five controlled learner themes: Corporate Green, Business Studies, Classroom, Studio, and High Contrast
- responsive layouts

## Run locally

Requires Node.js 22.13 or newer.

    corepack pnpm install
    corepack pnpm dev

Open http://localhost:3000. Run `corepack pnpm build` to verify a production build.

## Publish learner lessons

GitHub Pages deploys only reviewed learner exports placed under `published/`; it never deploys the Blockwise authoring application. See [Publishing learner lessons with GitHub Pages](docs/publishing-github-pages.md) for the folder contract, validation command, one-time Pages setting, stable lesson URLs, and rollback process.

## Direction

The current product is a device-local authoring tool for individual lessons. Authors can download validated Blockwise JSON for continued editing and create a portable learner ZIP for static hosting, including GitHub Pages. The package keeps `index.html` together with referenced lesson tools such as the calculator. Account-backed storage and the future multi-lesson learning hub are deliberately outside this phase.

[Design system and lesson composition](docs/design-system.md) defines section pacing, outcomes presentation, shared block interactions, export parity, theme boundaries, and the visual review gate.

Next milestones include more mathematics question types and notation, richer constrained text authoring, more interaction triggers, additional probability and graphing widgets, persistent multi-lesson courses, and shared assets. Lesson schema `1.3` automatically migrates schema 1.0, 1.1, and 1.2 lessons; the 1.2 section graph is preserved, while device-local recovery remains a draft safety net rather than account-backed storage.
