# Fault Line V2: decision log

Last updated in the precision correction pass, 2026-12-10, at HEAD `bbd7c81`. The correction report is `v2-spec-correction-report.md`.

**Statuses**

| Status | Meaning |
|---|---|
| **Accepted** | The owner set the direction explicitly |
| **Conditional** | Accepted only under the stated condition. Not yet approved for implementation beyond that |
| **Deferred/Open** | Left open, or moved to a later decision point |
| **Rejected** | Not selected |

A decision is marked owner-approved only where the owner set its direction explicitly in the correction brief. Evidence references point to the workspace research archive `research/fault-line-v2/`, which is read-only. Where this log differs from research file 07 or 13, **this log supersedes the research archive**. Example: Dagre was "accepted" in ADR-V2-01 and is now conditional.

## Decisions
| ID | Decision | Rationale and evidence | Status |
|---|---|---|---|
| D-01 | Embedded Relate 1.5.0 remains the only graph engine. The canonical store `data/faultline.rl` stays immutable (SHA-256 `cc2b8fb9…1d0c`) | Programme constraint. Every V2 template was validated read-only on the store, with medians of 1–88 ms and a slowest of 618 ms (research file 06 §5) | **Accepted** (owner) |
| D-02 | Keep React Flow 13 as the V2 renderer, provisionally. Implement server-side grouping, stable objects with isolated selection, and LOD first. Reconsider the renderer only if the real V2 implementation fails its acceptance budgets at the V2.1 gate (NX-T15) | Isolated harness (`rfopt`): selection at the 33 ms floor and +25 expansion in 105 ms at 250 nodes. Rich DOM nodes, built-in accessibility, existing tests (research files 06 and 07) | **Conditional** (owner): retained subject to the V2.1 gate |
| D-03 | Cytoscape.js is a documented fallback candidate only. No migration on the strength of the isolated renderer benchmark alone | It was the fastest renderer measured, but migration cost is high (research file 07 §4). Revisit only if the optimised, grouped React Flow implementation fails the measured requirements | **Deferred/Open** (owner): fallback only |
| D-04 | Sigma.js is not selected for V2 and is not added | Label culling (26–53 labels drawn), no card nodes, no DOM accessibility, performance not shown without a GPU (research file 06 §4.3) | **Rejected** (owner) |
| D-05 | `@dagrejs/dagre` is **not approved** as a runtime dependency. The existing deterministic layered layout is the V2 baseline. Dagre may be compared in an isolated, non-runtime visual experiment (NX-T11, optional). It can be promoted to a runtime dependency only after a representative visual comparison shows a material benefit (crossings, directional readability, hierarchy, stability and time, not time alone) **and** the owner explicitly approves | Layout time alone does not justify a dependency. The existing layered layout costs 11 ms at 250 nodes and 43 ms at 500 (research file 06 §3) | **Conditional** (owner): not approved now |
| D-06 | `elkjs` stays rejected | EPL-2.0/GPL-3.0 licence (research file 05 §1) | **Rejected** (owner) |
| D-07 | Workspace and Brief share one child spec (IW). Part B (Brief) keeps its own later gate and can be deferred without blocking Part A | The two parts share one data model | **Accepted** (owner) |
| D-08 | Workspace persistence uses browser `localStorage` plus JSON export/import. No server-side persistence and no new database | No server write path. The small volume fits within a byte budget (IW-D§1) | **Accepted** (owner) |
| D-09 | Bounded visual graph. At most 250 visual node elements (stored nodes plus presentation groups) and 500 visual edge elements (stored relationships plus presentation connectors). Initial open: the focus plus **at most 24 first-ring visual node elements in total**, counting inline stored nodes and groups together. Further summary buckets are deferred to an off-canvas list. Budget is reserved before mutation. Pages are 25 (maximum 50) | Interaction budgets were met at 250 nodes in the isolated harness. Readable capacity is about 25 cards at 1440×900 (research file 06 §4.5). The accounting was made precise in the correction pass (P0-04) | **Accepted** (owner), with the corrected accounting |
| D-10 | Server-side hub grouping with facets. Groups and connectors are presentation-only and never count as evidence | North Cove has 878 relationships and Hospira 960. The facet query takes 20–36 ms (research file 08 §6). The deterministic first-ring allocation is specified in NX-D§6.3 | **Accepted** (owner) |
| D-11 | Three path query modes (manufacturing, declaration, evidence), with server-side path-kind classification. CONTAINS, HAS_PACKAGE and FOR_PACKAGE are never traversed. In the Workspace and the Brief, path results are **Derived graph results (path)**, never direct facts | Unconstrained paths run through label-operation declarations and shared registrants (research file 08 §8) | **Accepted** (owner) |
| D-12 | Concentration uses the current label-version snapshot only (`versionScope = CURRENT`). No global as-of concentration claim | The as-of flag covers only the North Cove scan scope (research file 08 §5) | **Accepted** (owner) |
| D-13 | Temporal is a two-version comparison with an explicit coverage statement (`EXPLICIT_VERSION_PAIR`). It is not a complete history or timeline | 200 documents have 2 stored versions and none has more (research file 08 §5) | **Accepted** (owner) |
| D-14 | No new data ingestion in V2 | Source-quality review (research file 04). Any refresh would be a new store with a new hash and its own spec | **Accepted** (owner) |
| D-15 | Search covers events, zero-pads FEI, accepts package NDCs and resolves presets to stored keys. Previews are batched (one query per result type). The truncation copy is "More results available — refine your query" unless a count template gives an exact number | Baseline findings F-01, F-21 and F-22. Correction-pass probe: batched preview takes 13 ms for 8 hub establishments | **Accepted** (owner) |
| D-16 | LOD thresholds: card ≥ 0.75, pill ≥ 0.40, dot below. Nothing renders under 9 px on screen. Card text is 12/14/12 px (type/title/identifier), pill text 24 px, edge labels 12 px | At 0.75 the smallest card text renders at 9 px; at 0.40 pill text renders at 9.6 px (DS-D§5.2) | **Accepted** (owner), with the exact typography |
| D-17 | One coherent dark theme across Guided and V2. Visual-only: Guided behaviour, test IDs, wording and figures are unchanged. Archived screenshots are updated only in explicit gate tasks | Consistency (DS-R1.2). The Guided tests act as the guard | **Accepted** (owner) |
| D-18 | Phase order V2.0 → V2.1 → V2.2 → V2.3 → V2.4 → gated V2.5 → V2.6. V2.2 and V2.3 may run in parallel after V2.1. Graph-grammar DS tasks run inside V2.1. No V2.2 task depends on V2.4: CSV export is in V2.2, tray capture in V2.4 | Validated as acyclic, with phase order respected (correction report) | **Accepted** (owner) |
| D-19 | Specs are canonical in the repository under `fault-line/.kiro/specs/fault-line-v2*/`. Workspace-level relative symlinks exist only to help Kiro discover them. There is exactly one editable copy | Version control for spec history. Checksums were unchanged by the move (correction report §2) | **Accepted** (owner) |
| D-20 | Research file names follow the brief's Part 12 list. The Part 5 names `graph-library-comparison.md`, `graph-performance-benchmark.md` and `graph-architecture-decision.md` correspond to files 05, 06 and 07 | Avoids duplicate documents | **Accepted** |
| D-21 | Six top-level evidence categories. Category 2 is **Derived graph result** (`DERIVED_GRAPH_RESULT`), with subtypes `PATH`, `AGGREGATE` and `COMPARISON`. The full mapping is in V2-D§14 | A path or comparison is computed, not a single stored fact (correction-pass P0-03) | **Accepted** |
| D-22 | Explicit version scope on every result (`ALL_STORED_VERSIONS`, `CURRENT`, `NORTH_COVE_ASOF_2024_09_25`, `EXPLICIT_VERSION_PAIR`, `NOT_APPLICABLE`), recorded separately from `registrationBasis` (DECRS 2026-12-04) | Removes the ambiguous `null` snapshot (P1-03) | **Accepted** |
| D-23 | Registrant status has three states: `CURRENT_REGISTRANT`, `NOT_IN_CURRENT_DECRS` and `UNRESOLVED`. "None" is never used. The status is derived from the `REGISTERED_BY` relationship plus `identity_basis` | Correction-pass probe: of 554 establishments, 408 are current and 146 not in DECRS. Among the 85 shared establishments: 41 / 39 / 5 / 0 (P1-02) | **Accepted** |
| D-24 | Fixed statements are defined once (V2-D§13). The wording allowlist is exact-string only and holds 8 statements | Resolves the Temporal wording conflict (P0-01) and prevents paraphrase drift (P1-01) | **Accepted** |
| D-25 | DS-R1.4 interactive component boundary and graph-stroke contrast. Add the semantic token `--border-interactive: var(--text-4)` (4.91:1 on surface-0) for the boundaries of interactive controls and for graph strokes. Hover boundaries may use `--text-3` (7.02:1). `--border` (1.66:1) and `--border-strong` (2.31:1) keep their DS-D§2 values for decorative separators and non-interactive outlines. Detail below, in "D-25 detail" | DS-R1.4 requires 3:1 for UI component boundaries and graph strokes against surface-0, and the DS-D§2 border tokens do not reach it. Classification follows the interaction, not the HTML element. Evidence: `tests/design/contrast.test.ts`, `tests/design/interactive-border-guard.ts`, DS-T1 verification | **Accepted** (owner), implemented in DS-T1, 2026-12-10 |

## Questions
| ID | Question | Direction | Status |
|---|---|---|---|
| Q-01 | Practitioner validation | No practitioner-validation claim until sessions actually occur. The internal walkthrough (V2-T6.5) is separate. V2-T6.6 prepares the protocol only | **Deferred/Open** |
| Q-02 | Where the specs live | Repository-canonical (D-19) | **Accepted** (owner) |
| Q-03 | Guided theme | One dark theme, visual only (D-17) | **Accepted** (owner) |
| Q-04 | Demo hardware | Left open. The current WSL, software-rendered measurements are a baseline only. Re-measure on the actual target machine at V2.6, once it is selected (V2-T6.3) | **Deferred/Open** |
| Q-05 | Data refresh | Out of V2 scope (D-14) | **Rejected** for V2 |
| Q-06 | Dagre dependency | Not approved. Conditional on a visual comparison plus explicit owner approval (D-05) | **Conditional** |
| Q-07 | Evidence Brief | Gated until V2.4 Workspace acceptance (IW-T6) and an explicit owner go/no-go at V2-T5.0. Not authorised now | **Deferred/Open** |
| Q-08 | Old vNext routes | Remove a vNext route only in the same task that replaces its consumers and updates its tests (NX-T4, MC-T2, TE-T2) | **Accepted** (owner) |
| Q-09 | axe-core | No new dependency now. Use the existing Playwright and manual checks (V2-T6.4). Any future axe-core proposal needs separate approval | **Rejected** for now |
| Q-10 | Commits | No commits in the correction pass. During implementation, phase commits happen only after owner review and approval. Kiro never auto-commits | **Accepted** (owner) |

## D-25 detail
**Title:** DS-R1.4 — Interactive component boundary and graph-stroke contrast
**Date:** 2026-12-10
**Status:** Accepted and implemented (task DS-T1).

### Context
DS-R1.4 specifies a minimum contrast ratio of 3:1 for UI component boundaries and graph strokes against `surface-0`. Measured against `surface-0`:

| Token | Value | Contrast |
|---|---|---:|
| `--border` | `#2a3b4e` | 1.66:1 |
| `--border-strong` | `#3a5169` | 2.31:1 |
| `--text-3` | `#8aa0b5` | 7.02:1 |
| `--text-4` | `#6f8499` | 4.91:1 |

The original border tokens do not meet the 3:1 threshold.

### Decision
Introduce and use the semantic token `--border-interactive: var(--text-4);`. It gives 4.91:1 against `surface-0`. Use it for the interactive component boundaries and graph strokes covered by DS-R1.4. Interactive hover boundaries may use `--text-3` (7.02:1). Keep the original `--border` and `--border-strong` values for decorative separators and non-interactive outlines. The decision adds a semantic alias and changes no DS-D§2 token value.

### Explicitly covered usages
- `.fl-input` boundaries.
- `.fl-btn` boundaries and hover state.
- React Flow controls.
- Idle graph node borders.
- Graph edge-label and MiniMap borders.
- Temporal timeline axis.
- Inspector path-step button.
- Clickable establishment row in ConcentrationView. It is included because it has an `onClick` interaction, even though its visible boundary is a row separator.

### Scope distinction
Not every border is interactive. Non-interactive section dividers, panel separators, cards, chips and popover outlines may keep the original decorative border tokens. The Guided light-palette ProductTable styling is outside this dark-surface token decision.

### Rationale
A visible boundary that belongs to an interactive control must meet the component-boundary contrast requirement. Its classification depends on its actual interaction, not on its HTML element or its look. Separating interactive and decorative border semantics keeps the original visual design where it is decorative and meets the requirement where it applies.

### Verification evidence
- `tests/design/contrast.test.ts` computes WCAG contrast from the token values, asserts `--border-interactive` and the hover colour at 3:1 or more on `surface-0`, and checks that the covered usages resolve to them. It logs `--border` and `--border-strong` without asserting 3:1, because they are decorative.
- `tests/design/interactive-border-guard.ts` is a source scanner used by that test file. It flags any `<button>`, `<a>`, `<input>`, `<select>`, `<textarea>` or `onClick` element in `web/src/**/*.tsx` whose border resolves to `--border`, `--border-strong` or a `--surface-*` token. Its decorative allowlist is a closed list and is currently empty.
- DS-T1 verification: `tests/design/` 82 passed, `npm test` 634 passed, `npm run test:e2e -- --workers=4` 130 passed, and build, lint and typecheck exit 0.

This decision does not prove compliance for components outside the audited scope. The guard is a scanner, not a JSX parser, and its limits are documented in its file.
