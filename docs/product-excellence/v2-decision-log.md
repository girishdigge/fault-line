# Fault Line V2: decision log

Status key: **Proposed** (in the specs, awaiting owner approval), **Accepted**, **Superseded**. All entries are dated 2026-12-10 and proposed until the specs are approved. Evidence references point to the workspace research directory `research/fault-line-v2/`.

| ID | Decision | Rationale and evidence | Status |
|---|---|---|---|
| D-01 | Keep embedded Relate 1.5.0 as the only graph engine. No new database. The packaged store stays immutable | Programme constraint. Every V2 template was validated on the store: medians 1–88 ms, slowest 618 ms (file 06 §5) | Proposed |
| D-02 | Keep React Flow 13 as the renderer (ADR-V2-01) | With stable objects and className selection, select is at the 33 ms floor and expand +25 takes 105 ms at 250 nodes. Rich DOM nodes, built-in a11y, existing tests (files 06, 07) | Proposed |
| D-03 | Cytoscape.js is the documented fallback if a requirement exceeds 500 visible elements | Fastest renderer measured (select 190 ms at 1,000 nodes) but costly to migrate (file 07 §4) | Proposed |
| D-04 | Reject Sigma.js for V2 | Label culling (26–53 labels drawn), no card nodes, no DOM a11y, unproven performance without a GPU (file 06 §4.3) | Proposed |
| D-05 | Add `@dagrejs/dagre` 3.1.4 (MIT) for the layered layouts | Crossing reduction that the current layered layout lacks; 120–182 ms at 250 nodes; maintained (2026-11-24 release) | Proposed |
| D-06 | Refuse `elkjs` | EPL-2.0/GPL-3.0 licence; no benefit over dagre for our layouts (file 05 §1) | Proposed |
| D-07 | Five child specs; Workspace and Brief share one (IW) | One data model; the brief is a rendering of the evidence collection; Part B is gated and can be dropped alone | Proposed |
| D-08 | Workspace persistence in browser `localStorage` plus JSON export/import | No server write path, no new database, small volume; the byte budget is enforced (IW-D§1) | Proposed |
| D-09 | Visible budget 250 nodes / 500 relationships; initial open ≤ 1 + 24; pages of 25 (max 50) | Interaction budgets met at 250 (rfopt); force layout 347 ms at 250 and 1.9 s at 500; about 25 readable cards fit at 1440×900 (file 06 §4.5) | Proposed |
| D-10 | Server-side hub grouping with facets; groups are presentation-only | North Cove 878 and Hospira 960 relationships; facet query 20–36 ms (file 08 §6, probe-templates.log) | Proposed |
| D-11 | Three path modes (manufacturing, declaration, evidence) with server-side path-kind classification; CONTAINS, HAS_PACKAGE and FOR_PACKAGE never traversed | Unconstrained paths go through label-operation declarations and shared registrants (file 08 §8). Relate honours the `all()` predicate on `allShortestPaths` | Proposed |
| D-12 | Concentration offered for the current snapshot only | The as-of flag covers the North Cove scan scope only (file 08 §5) | Proposed |
| D-13 | Temporal is a two-version comparison with a coverage statement; no slider | 200 documents have 2 versions; none has more (file 08 §5) | Proposed |
| D-14 | No new data ingestion in V2 | Source quality review (file 04). Any refresh is a new store with a new hash and a separate spec | Proposed |
| D-15 | Search adds events, FEI zero-padding and package NDCs; presets resolve to stored keys | F-01, F-21, F-22 (baseline audit) | Proposed |
| D-16 | LOD thresholds: card ≥ 0.75, pill ≥ 0.40, dot below; no text under 9 px. Card text 12/14/12 px (type/title/identifier), pill 24 px, edge labels 12 px | At 0.75 the smallest card text renders at 9 px; at 0.40 pill text renders at 9.6 px (DS-D§5.2). The current 9/12/10 px card text causes F-06 | Proposed |
| D-17 | One dark theme for every view, Guided included (visual only; IDs, strings and figures unchanged) | Consistency (DS-R1.2); Guided tests are kept as the guard | Proposed (see Q-03) |
| D-18 | Programme order: V2.0 → V2.1 → V2.2 → V2.3 → V2.4 → V2.5 (gated) → V2.6. Graph-grammar DS tasks run inside V2.1 | MC 68/80 before TE 59/80; they may run in parallel. DS-T5–T7 depend on the NX state model | Proposed |
| D-19 | Specs live at the workspace root `.kiro/specs/` (next to `fault-line-workbench`), outside the git repository | Kiro's native spec location and the established convention | Proposed (see Q-02) |
| D-20 | Research files use the numbered names of the brief's Part 12 list. Part 5's `graph-library-comparison.md`, `graph-performance-benchmark.md` and `graph-architecture-decision.md` are files 05, 06 and 07 | Avoid duplicate documents | Proposed |
