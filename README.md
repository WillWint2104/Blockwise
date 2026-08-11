# Blockwise

Blockwise is a modular e-learning authoring system for creating interactive, accessible courses one block at a time.

## Current prototype

The first vertical slice includes:

- a block-based lesson canvas
- text, callout, image, video, iframe, code, reusable Button, and mathematics question blocks
- inline block selection, duplication, deletion, and editable settings
- build and learner preview modes
- a collapsible section and lesson outline
- scroll, chunked, and one-item section pacing for outcomes and lesson content
- outcome-page images with top, left, right, or background placement and per-outcome syllabus links
- author-defined Button labels, symbols, styles, alignment, and click interactions
- course progress
- numeric questions with decimals, exponents, simple fractions, tolerance, and alternative accepted values
- single-choice questions with stable options and targeted distractor feedback
- native, accessible learner controls with persistent announced feedback
- bounded undo and redo, including keyboard shortcuts
- automatic device-local draft recovery
- validated Blockwise JSON download and import
- standalone, security-hardened HTML lesson export for static hosting
- draggable, resizable lesson widgets with the supplied calculator
- a registered composition policy separating theme-designed lesson sections from block-authored teaching, practice, and recap
- four controlled learner themes: Corporate Green, Classroom, Studio, and High Contrast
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

[Design system and lesson composition](docs/design-system.md) defines section pacing, outcomes presentation, Button interactions, export parity, theme boundaries, and the visual review gate.

Next milestones include deeper mathematics equivalence, persistent multi-lesson courses and shared assets, drag-and-drop ordering, more interaction types, and a secure multi-file export for packaged widgets and companion media. Lesson schema `1.1` automatically migrates legacy numeric lessons, while device-local recovery remains a draft safety net rather than account-backed storage.
