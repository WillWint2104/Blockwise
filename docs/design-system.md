# Blockwise lesson design system

Blockwise lessons should feel like one considered learning experience, not a stack of unrelated cards. Section roles control the lesson's large-scale rhythm, base blocks provide consistent learning and interaction anatomy, and themes supply a distinct visual personality without changing meaning or behaviour.

## Composition model

A lesson normally moves through:

1. a theme-composed hero;
2. a theme-composed outcomes overview;
3. one or more teaching and practice sections, separated only when a genuine chapter transition is useful;
4. a concise recap; and
5. a theme-composed completion experience.

Designed sections use their own section schema and are presented as intentional pages. They must not be simulated with decorative text, spacer, or callout blocks. Block-authored sections use a paced editorial flow. Blocks should share alignment, spacing, and surface relationships so adjacent content reads as a sequence rather than as independent widgets.

The default rhythm is spacious introduction, focused explanation, purposeful change of medium, active check, and breathing room. Avoid repeated blocks with identical visual weight, card-inside-card framing, arbitrary dividers, and consecutive full-width media unless the learning sequence requires them.

## Section policy

`app/lesson-section-registry.ts` is the source of truth. The current policy is exact:

| Section type | Default presentation | Blocks | Allowed block kinds |
| --- | --- | --- | --- |
| `title` | `immersive-hero` | No | None |
| `outcomes` | `outcome-overview` | No | None |
| `transition` | `chapter-transition` | No | None |
| `content` | `editorial-flow` | Yes | `text`, `callout`, `image`, `video`, `iframe`, `code`, `button`, `question` |
| `practice` | `guided-practice` | Yes | `question`, `text`, `callout`, `image`, `iframe`, `code`, `button` |
| `recap` | `summary` | Yes | `text`, `callout`, `image`, `button`, `question` |
| `completion` | `celebration` | No | None |

The designed roles are `title`, `outcomes`, `transition`, and `completion`. The block-authored roles are `content`, `practice`, and `recap`.

- **Title:** establishes lesson identity, subject, tone, duration, and a clear start action. It is immersive but must not delay access to learning.
- **Outcomes:** presents a short, scannable promise of what the learner will know or do. Outcomes are structured section content, not repeated callout blocks.
- **Transition:** introduces a meaningful new phase and provides visual breathing room. Do not add one merely to decorate every section.
- **Content:** develops one idea through explanation, media, examples, and checks. It should read as a continuous editorial composition.
- **Practice:** is question-led and keeps guidance close to the learner action that needs it.
- **Recap:** compresses the lesson into the few ideas worth retaining and may include one final check.
- **Completion:** confirms progress and provides one clear next action. It is a closing experience, not another content card.

Changing this policy requires updating the registry, its tests, section schemas, authoring controls, learner rendering, validation, and export together.

### Section pacing

Outcomes and block-authored content share a small, registered pacing contract:

- `scroll` presents every item in one continuous section;
- `chunked` groups items into learner pages using `itemsPerPage`; and
- `single` presents one outcome or block at a time, regardless of `itemsPerPage`.

`itemsPerPage` is a whole number from 1 to 12. Build mode keeps every item visible and marks page boundaries so authors can edit the complete section. Preview and standalone HTML show Previous and Next controls for multi-page `chunked` and `single` sections. Pacing changes how content is revealed, not its stored order, accessibility, or meaning. Omitted legacy settings resolve to scrolling; content additionally resolves to the registered `flow` layout.

Lesson schema `1.3` stores these choices on each section's `presentation`. Outcomes store `mode` and `itemsPerPage`; every `content`, `practice`, or `recap` section stores its own `mode`, `itemsPerPage`, and `layout`. Section IDs are stable, and `blockIds` are the sole membership and ordering authority. Schema 1.2 section graphs are preserved during migration; schema 1.0 and 1.1 documents migrate deterministically into title, outcomes, and content sections. Deprecated top-level presentation fields are read during migration and then removed.

The content layouts `flow`, `cards`, and `spotlight` are controlled compositions, not permission for arbitrary styling. They must preserve the same document order, readable width, keyboard order, and responsive collapse.

### Outcomes presentation

Outcomes remain structured section content. An outcomes section may add one informative image with a required text alternative and a registered placement: `top`, `left`, `right`, or `background`. Sources may be a validated browser-processed PNG, JPEG, or WebP upload embedded in the lesson, or a credential-free HTTPS image URL. Themes may adapt the responsive composition but must preserve the authored placement intent and alternative text.

Each outcome may also provide one labelled syllabus reference. The reference is attached by outcome index, must use credential-free HTTPS, and opens the official source in a new tab with an explicit accessibility cue. Incomplete or unsafe references remain authoring work and are omitted from learner export.

The outcomes section's `presentation` may contain optional `image` (`url`, optional `fileName`, `altText`, `placement`) and `syllabusLinks` entries (`outcomeIndex`, `label`, `url`).

### Lesson title presentation

A title section may provide one optional `presentation.cover`. The cover is section-level presentation, never a lesson block and never part of the editable block flow. Its source may be a validated browser-processed PNG, JPEG, or WebP upload embedded in the lesson, or a complete credential-free HTTPS URL. Its focal position must use the registered 3 by 3 grid (`top-left`, `top-center`, `top-right`, `center-left`, `center`, `center-right`, `bottom-left`, `bottom-center`, or `bottom-right`). Unsafe, incomplete, or unsupported values are omitted and the selected theme's normal title surface remains visible.

The cover image is decorative: learner output renders it with empty alternative text and hides it from assistive technology. Any image that teaches, labels, compares, or otherwise carries learning meaning belongs in an image block with useful alternative text instead.

The title section's `presentation` is the canonical title-page contract. It records `variant: "immersive-hero"`, the registered overlay (`off`, `soft`, `balanced`, or `strong`), whether the theme pattern and decorative motif are shown, and the optional cover. Arbitrary CSS, inline styles, and unregistered presentation values remain unsupported.

Legacy `heroCover` and `heroPresentation` values are accepted only by the schema migration boundary. They are copied into the title section, resolved against the established balanced overlay and visible pattern/motif defaults, and omitted from canonical schema 1.3 output. Build, Preview, and standalone export consume only the section value and must apply it identically; exported Content Security Policy allows only the validated cover image origin.

## Base-block invariants

Every block kind owns a stable semantic and interaction contract across themes:

- meaningful heading order and optional label;
- readable content and media region;
- captions, alternative text, transcripts, or fallback links where applicable;
- controls with clear names, states, and feedback;
- consistent selected, focused, disabled, correct, incorrect, and incomplete states;
- predictable padding, alignment, and responsive behaviour;
- authoring metadata and handles that never appear in learner output.

Base blocks own hierarchy, reading width, content order, interaction placement, feedback anatomy, keyboard behaviour, and minimum spacing. Fix the base block when a problem occurs in every theme—for example cramped content, unclear hierarchy, weak affordance, or broken mobile composition.

Themes own palette, typography personality, corner and border character, elevation, background rhythm, media treatment, emphasis treatment, and density within approved bounds. A theme may compose designed sections differently, but it must not reorder learning content, hide required information, change an answer model, or create theme-specific block markup.

## Block interactions and Button blocks

Every block may own an ordered set of explicit learner click actions. Authors add, label, reorder, target, and remove actions in Block settings; the Interact drawer reflects the currently selected block and its configured behavior. Actions never make the whole content card an ambiguous click target. Preview and published lessons instead render named native controls after the block content.

The shared action registry supports:

- `open-link`, which opens a validated credential-free HTTPS destination in a new tab;
- `focus`, which brings the current block or another selected lesson block into reading focus;
- `toggle-note`, which highlights or clears a selected target block; and
- `open-modal`, which presents a selected target block in a dismissible dialog.

Targets are selected from existing lesson blocks rather than entered as raw identifiers. Highlight and modal actions require a valid target; focus defaults to the source block when no target is set. Deleting a target clears every reference to it across all block kinds so the incomplete draft remains visible and repairable. Incomplete actions remain disabled and block public publishing rather than silently performing an unsafe fallback.

Controls use native keyboard behavior (Enter for links; Enter and Space for buttons), preserve visible focus, expose pressed state where relevant, reveal cross-page targets before moving focus, and return focus appropriately when a dialog closes. Interaction IDs must be unique within their block. Each stored action records `id`, `trigger: "click"`, `action`, a learner-facing `label`, and either `url` for `open-link` or `targetId` when the action targets another block.

`button` is a reusable block kind for an intentional learner action. Its visible `label` is required and supplies the accessible name. An optional decorative `symbol` is limited to eight characters and hidden from assistive technology. Authors choose a registered style (`primary`, `secondary`, or `text`) and alignment (`left`, `center`, or `right`); themes style those roles without changing their priority or behaviour.

A Button owns one primary click action:

- `open-link` opens a validated credential-free HTTPS destination in a new tab;
- `focus` brings the Button itself or another selected lesson block into reading focus;
- `toggle-note` highlights or clears a selected target block; and
- `open-modal` presents a selected target block in a dismissible dialog.

In lesson JSON, a Button stores `label`, optional `symbol`, `style`, `alignment`, and the shared `interactions` array. A Button intentionally represents only its first action as the styled primary control; additional actions belong on separate Button blocks or on the relevant content block.

## Mathematics question contracts

Question blocks currently support numeric, single-choice, multiple-select, and algebraic-expression responses. Every public question requires a reviewed answer plus non-empty correct and retry feedback. Choice option IDs are stable; multiple-select grading compares the exact set of selected IDs, independent of selection order.

Algebraic-expression grading uses an internal deterministic polynomial engine in both Preview and portable export. It accepts integer and decimal constants, ASCII single-letter variables, parentheses, unary and binary `+`/`-`, explicit or implicit multiplication, division by a nonzero constant, and literal nonnegative whole-number powers. Variables are case-insensitive. Expressions are expanded and compared with reduced rational coefficients, so answers such as `(x + 1)(x - 1)` and `x^2 - 1` are equivalent without executing authored or learner text.

The algebra grammar is deliberately bounded: at most 512 input characters/tokens, 24 levels of nesting, total degree and exponents up to 20, 512 expanded terms, and 256 coefficient digits. Functions, equations, inequalities, radicals, variable denominators, and arbitrary JavaScript are not accepted. Extending those forms requires a new reviewed question contract rather than weakening these limits.

## Themes

- **Classroom:** calm green, warm paper, editorial headings, generous spacing, soft boundaries, and restrained depth. It should feel thoughtful and approachable rather than nostalgic or ornamental.
- **Corporate Green:** professional green, clean neutrals, modern sans-serif typography, disciplined spacing, subtle boundaries, and low-elevation depth. It should feel polished and credible without becoming dashboard-like or visually sterile.
- **Business Studies:** deep corporate ink, boardroom teal, a restrained brass focus accent, compact geometry, and report-like spacing. It should feel executive and analytical while retaining the same learning anatomy as every other theme.
- **Studio:** electric blue, clean white, modern sans-serif typography, crisper grids, slightly tighter rhythm, and precise media framing. It should feel energetic without becoming dashboard-like.
- **High Contrast:** black, white, and gold, heavier boundaries, square geometry, no decorative shadows, and unmistakable states. Gold is an accent or focus signal, never the only carrier of meaning.

All themes must preserve the same content hierarchy, readable line lengths, target sizes, focus visibility, state differentiation, and section policy.

## Controlled variants

A variant is a named, registered layout contract—not free-form styling. The current contracts include `prose`, `key-idea`, `focus-image`, `inline-player`, `responsive`, `display`, `action`, `numeric-check`, `single-choice`, `multiple-select`, and `algebraic-expression`. New variants may be introduced only when they express a recurring learning purpose that cannot be handled by content alone.

Each new variant must define:

1. its learning purpose and compatible block kind;
2. required and optional data;
3. build, preview, responsive, and exported rendering;
4. interaction and accessibility behaviour;
5. behaviour in every supported theme; and
6. validation and automated tests.

Do not use one-off margins, arbitrary colours, raw CSS classes, or visual variants to repair weak content. Prefer a small set of purposeful variants such as standard reading, compact explanation, prominent media, or supported practice only after each is registered.

## AI authoring guardrails

AI may assemble and populate only registered section types, block kinds, variants, interactions, widgets, and theme presets. It must never emit arbitrary HTML, CSS, JavaScript, class names, style attributes, design tokens, or unregistered schema fields.

AI-authored lessons must:

- follow the section policy and allowed-block lists;
- work from supplied content, outcomes, duration, learner context, and author constraints;
- use placeholders explicitly for missing images, videos, embeds, or widgets;
- preserve source attribution and author review requirements;
- prefer coherent pacing over filling every available section;
- produce deterministic, schema-valid JSON; and
- remain a draft until validation and human review succeed.

Theme choice may influence tone, pacing, and registered presentation selection, but it must not alter facts, outcomes, question correctness, or accessibility requirements.

## Portable lesson export

The current publishing target is one portable web package per lesson for static hosting, including GitHub Pages. Its `index.html` contains the theme, responsive lesson styles, section pagers, reviewed question checking, and supported block interactions without requiring the Blockwise authoring application or an application server. Uploaded images are embedded within the lesson budget; validated remote images, video, and embeds retain their HTTPS sources. Referenced registered widgets are added as companion files while their chips and floating windows remain part of the learner page.

Export must resolve the same section pacing, outcomes image placement, syllabus references, block order, interaction order, and cross-page targets as Preview. It applies a restrictive Content Security Policy derived from validated media origins. Unsafe or incomplete images and links are omitted or disabled, unusable Buttons and block actions prevent public publishing, and author-facing warnings identify unfinished media, questions, embeds, syllabus references, or actions.

This is intentionally a single-lesson export. It does not provide accounts, analytics, learner data collection, cross-lesson progress, or a course hub. The Publish readiness gate must pass before its ZIP is treated as public; incomplete lessons may produce a clearly labelled draft package for private testing. Device-local recovery and JSON download remain the editing path; the exported learner files are not the source document for re-import.

## Responsive and accessibility requirements

- Support a useful learner layout from 320 CSS pixels through large displays without horizontal page scrolling.
- Keep prose near 45–75 characters per line; allow media and interactive content to use wider controlled regions.
- Preserve content order and meaning when columns collapse. Never rely on visual position alone in instructions.
- Use semantic landmarks and one logical heading hierarchy per lesson.
- Meet WCAG AA contrast at minimum, including text, controls, states, and focus indicators.
- Provide visible keyboard focus, complete keyboard operation, and a logical focus order.
- Use touch targets of at least 44 by 44 CSS pixels where practical.
- Never communicate status through colour alone; pair it with text, icons, shape, or position.
- Require useful alternative text for informative images, captions or transcripts for instructional video, and accessible titles plus fallback links for embeds.
- Announce question feedback and state changes without unexpectedly moving focus.
- Respect reduced-motion preferences and remain usable at 200% zoom and with text enlargement.
- Test learner output independently from authoring chrome.

## Visual review gate

Review a representative complete lesson in Build and Preview at desktop, tablet, and mobile widths in every supported theme. Score each criterion from 0 (fails) to 2 (strong):

| Criterion | Review question |
| --- | --- |
| Hierarchy | Is the current section, primary idea, and learner action obvious? |
| Cohesion | Do sections and blocks feel intentionally related rather than assembled? |
| Pacing | Is there enough breathing room and meaningful variation in density? |
| Readability | Are typography, line length, contrast, and media scale comfortable? |
| Differentiation | Are explanation, emphasis, media, and assessment roles distinct? |
| Theme integrity | Does the theme feel recognisable without changing the lesson contract? |
| Responsive quality | Does composition remain deliberate after reflow, not merely fit? |
| Interaction clarity | Are interactive elements discoverable, predictable, and clearly stateful? |

A design is ready only when every criterion scores at least 1, the total is at least 14/16, and all accessibility requirements pass. Any issue reproduced across themes is a base-system issue; an issue isolated to one theme belongs to that theme's tokens or presentation.
