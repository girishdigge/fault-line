# Requirements Document — Fault Line V2 (parent programme spec)

**Product:** FAULT LINE V2 — Pharmaceutical Manufacturing Network Intelligence. *See the factory behind the label.*
**Promise (unchanged):** Fault Line connects medicine products, labelers, regulatory label versions and physical manufacturing establishments, revealing shared-site concentration and helping analysts inspect the evidence behind potential manufacturing dependency exposure.
**Status:** specification under owner review. Corrected in the precision pass of 2026-12-10 (`docs/product-excellence/v2-spec-correction-report.md`). No application code is written under this spec until a separate V2.0 start decision.

## Introduction
V2 turns the current workbench into a graph-first investigation product. The current workbench is Guided G1–G4 plus the vNext explorer, concentration and label-version views. V2 follows **Investigate → Discover → Explore → Verify → Compare → Assess → Communicate**, on the same read-only Relate store.

**Recorded baseline** (historical; re-verified by V2-T0.1 before any code change). See `docs/product-excellence/v2-baseline-audit.md`:
- Planning baseline: branch `main`, HEAD `b46b158f0dde5652502d12283b8cf4611b4a1e66`. Build, lint and typecheck clean; Vitest 387/387; Playwright 115/115.
- At this correction pass HEAD is `bbd7c81e17a78c3aaf9a654e238352ca9baca4bd` ("v2 research", documentation only).
- Store `data/faultline.rl`: SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, 2,969,600 bytes, 47,283 nodes, 83,085 relationships, Relate 1.5.0.

## Path conventions
- Paths are relative to the `fault-line` repository root unless stated otherwise.
- `research/fault-line-v2/` means the workspace research archive at `../research/fault-line-v2/` relative to the repository root. It is read-only evidence and not version-controlled.

## Spec structure (linked child specs)
**Canonical, version-controlled location:** `.kiro/specs/` inside the `fault-line` repository. The workspace-level folders `../.kiro/specs/fault-line-v2*` are relative symbolic links to these folders, kept only so that Kiro can discover the specs when the parent directory is opened. There is exactly one editable copy (decision D-19).

| Spec | Folder (`.kiro/specs/`) | Prefix | Phase |
|---|---|---|---|
| Parent (this) | `fault-line-v2/` | V2-R / V2-D / V2-T | all |
| Design system | `fault-line-v2-design-system/` | DS- | V2.0–V2.1 |
| Network Explorer | `fault-line-v2-network-explorer/` | NX- | V2.1 |
| Manufacturing Concentration Intelligence | `fault-line-v2-concentration/` | MC- | V2.2 |
| Temporal Evidence Intelligence | `fault-line-v2-temporal-evidence/` | TE- | V2.3 |
| Investigation Workspace and Evidence Brief | `fault-line-v2-investigation-workspace/` | IW- | V2.4–V2.5 |

The Workspace and the Brief share one spec because they share one data model. The Brief keeps its own later gate (D-07).

## Glossary (programme-wide)
| Term | Meaning |
|---|---|
| Packaged store | `data/faultline.rl`: immutable, opened read-only, hash-verified at start-up |
| Stored element | A node or relationship in the packaged store (`n<id>`, `r<id>`) |
| Presentation group | A UI-only aggregate of stored relationships (NX glossary). Never a stored element |
| Presentation connector | The line drawn between a node and one of its presentation groups. A visual aid; never a stored relationship |
| Visual node element | A stored node or a presentation group drawn on the canvas. Visual node elements count toward the node budget (V2-R5.4) |
| Visual edge element | A stored relationship or a presentation connector drawn on the canvas. Visual edge elements count toward the edge budget |
| Version scope | The label-version basis of a result. One of `ALL_STORED_VERSIONS`, `CURRENT`, `NORTH_COVE_ASOF_2024_09_25`, `EXPLICIT_VERSION_PAIR` or `NOT_APPLICABLE` (V2-D§6) |
| Registration information | Content derived from the current DECRS registration link: a stored `REGISTERED_BY` relationship; a count, preview row, summary bucket, group or path step of `REGISTERED_BY` relationships; a registrant reached through `REGISTERED_BY`; or a registrant status (`CURRENT_REGISTRANT`, `NOT_IN_CURRENT_DECRS`, `UNRESOLVED`). Stored establishment identity properties (`fei`, `decrs_name`, `address`, `country`, `identity_basis`) and `Organization.source` are element properties, not registration information; their source is stated by the stored `identity_basis` or `source` value |
| Registration basis | `DECRS_2026_12_04` if and only if the response, as returned, contains registration information; otherwise `NOT_INCLUDED`. It is computed from the returned content, never from the templates requested, and a part that failed or was unavailable contributes nothing (V2-D§6) |
| Registrant status | `CURRENT_REGISTRANT`, `NOT_IN_CURRENT_DECRS` or `UNRESOLVED` (MC glossary). Never "none" |
| Evidence categories | Six top-level categories: (1) **Direct graph fact** (`DIRECT_FACT`, a stored node or relationship); (2) **Derived graph result** (`DERIVED_GRAPH_RESULT`, with subtype `PATH`, `AGGREGATE` or `COMPARISON`); (3) **External-source fact** (`EXTERNAL_SOURCE_FACT`, stored Shortage and Event records and their relationships); (4) **Interpretation**; (5) **Unknown**; (6) **Data limitation**. Mapping: V2-D§14 |
| Fixed statement | A centrally defined, exact, non-model-authored sentence from the catalogue in V2-D§13 |
| Frozen vocabulary | `research/stage6-revision-2-planning-closeout-2026-12-06/01-final-product-and-evidence-contract.md` §3 (workspace research archive) |
| Measured environment | Headless Chromium (Playwright 1.65.2), software rendering, in the WSL workspace (`research/fault-line-v2/06-graph-performance-benchmark.md` §1.4) |

## Requirements

### V2-R1 Programme scope and preservation (functional, non-functional)
1. Guided G1–G4 SHALL continue to produce identical results:
   - G1: 11 nodes, 13 edges, 4 evidence paths. Fenwal, Inc. is discoverable through its label-version and manufacturing-declaration relationships to North Cove.
   - G2: 92 product NDCs (35 NO_OTHER_DECLARED_SITE, 56 OTHER_DECLARED_SITE, 1 MIXED_ACROSS_VERSIONS); 57 with at least one other declared site; 95 product-version rows.
   - G4: 42 label sets compared; 5 do not declare North Cove in their current version.
   
   The existing Guided tests SHALL pass unchanged at every phase gate.
2. Existing HTTP routes, SSE events, Guided `data-testid` values, Guided wording and Guided figures SHALL remain stable. A vNext explorer route MAY be removed only in the task that replaces all of its consumers and updates its tests in the same change (Q-08).
3. AI mode SHALL remain unchanged. No V2 task or test SHALL:
   - make a live model call or spend on AI;
   - run `scripts/smoke-luna.mjs`;
   - read `.env` or request a key.
4. `data/faultline.rl` SHALL remain byte-identical (SHA-256 above) before and after every task. V2 SHALL NOT add a database and SHALL NOT write to any server-side file at runtime.
5. Embedded `@relate/relate` 1.5.0 SHALL remain the only graph engine. All traversal and aggregation SHALL run server-side in fixed Relate queries (D-01).
6. No new runtime or development dependency is approved for V2.
   - Any proposed dependency SHALL have a decision-log entry recording purpose, licence, maintenance status and measured need, and SHALL receive explicit owner approval before it is added to `package.json`.
   - `@dagrejs/dagre` is **not approved** (D-05). The existing deterministic layered layout is the V2 baseline.
   - `axe-core` is not approved (Q-09).
   - No paid or proprietary dependency.
7. V2 SHALL NOT ingest new data (D-14). Any future data refresh needs a new store, a new hash and a separate spec.
8. The Guided view SHALL adopt the V2 dark theme as a visual-only change (D-17). Archived screenshots in `docs/product-excellence/screenshots/` SHALL be updated only in explicit gate tasks.

### V2-R2 Evidence integrity (data and evidence; non-negotiable)
1. **Banned terms.** Product copy on V2 surfaces (Explorer, Concentration, Label versions, Workspace, Brief, CSV exports) SHALL NOT contain:
   - "independent supply", "independent supplier", "alternative supplier";
   - "redundant", "redundancy";
   - "risk score", "risk rating";
   - "capacity", "inventory";
   - "simulate", "stopped production", "moved production";
   - "owned by", "owner", "ownership", "subsidiary".
   
   **Matching rules:**
   - Matching is case-insensitive.
   - Single-word terms match whole words only.
   - Multi-word terms match as phrases.
   - Stored values rendered from the store (entity names, property values), marked `data-stored-value`, are excluded from the scan.
   - Analyst-written text is excluded and gets a warning only (IW-R10.2).
   
   **The only exception:** a visible text block (a DOM text node, a CSV header line, or a brief element's text) that is **exactly equal**, after whitespace normalisation, to one statement in the allowlist of V2-D§13. The allowlist contains only complete, centrally defined, fixed negative statements. Partial, substring, token-level or case-altered matches are not exceptions.
2. Wherever registration information (glossary) is shown, THE SYSTEM SHALL show FS-25 (`EXPLORE_NOTES.registrationBasis`) and one ownership caveat, chosen by the level at which the information is shown:
   - **Relationship level:** a `REGISTERED_BY` relationship, or a count, preview row, summary bucket, group or path step of `REGISTERED_BY` relationships → FS-05 (`RELATIONSHIP_MEANING.REGISTERED_BY`). FS-05 is the relationship-specific equivalent of FS-01.
   - **Status level:** a current registrant (`CURRENT_REGISTRANT`) shown without its relationship, for example a Concentration registrant cell or registrant class → FS-01 (`SEMANTICS_NOTES.registration`, "current registration, not ownership"). A `NOT_IN_CURRENT_DECRS` or `UNRESOLVED` status names no registrant, so it shows its own state statement, FS-23 or FS-24, instead of an ownership caveat.
   - A view that shows both SHALL attach FS-05 to the relationship and FS-01 to the status. Neither statement SHALL be paraphrased or replaced by the other's text.
   - FS-05 and FS-25 SHALL NOT be shown for content whose response has `registrationBasis = NOT_INCLUDED`, and FS-25 SHALL be shown whenever displayed content comes from a response with `registrationBasis = DECRS_2026_12_04`.
   - **Placement:** in a data table, FS-25 MAY appear once in the table caption to cover every row. Everywhere else (search previews, inspector rows, path steps, drawers), FS-25 SHALL appear beside each registration item, and FS-05 or FS-01 SHALL appear beside the item it qualifies.
3. A declaration SHALL be described as a declaration in a label version. No text SHALL say or imply that a declaration proves active production. Paths SHALL state their kind (NX-R5.5).
4. Another declared site SHALL NOT be described as independent supply, capacity, inventory, replacement lead time or clinical substitutability. The fixed statement `SEMANTICS_NOTES.alternativeSite` SHALL accompany any display of other declared sites.
5. Shortage records SHALL be shown as dated public signals, linked only to the packages or products the record names. They SHALL never be linked to an establishment or described as caused by one (`SHORTAGE_NOTE`).
6. THE SYSTEM SHALL NOT state or imply any commercial, corporate or ownership relationship between organizations. This includes Fenwal, Inc. and any Baxter entity.
7. THE SYSTEM SHALL NOT compute or display a risk score, composite index, percentile ranking, or colour scale presented as risk.
8. **Snapshot and scope rules** SHALL be unchanged and explicit:
   - `CURRENT` = `is_current` label versions;
   - `NORTH_COVE_ASOF_2024_09_25` = the highest version published on or before 2024-09-25, within the North Cove scan scope only;
   - generic Explorer discovery and traversal use `ALL_STORED_VERSIONS` unless an explicit filter says otherwise;
   - Whenever registration information is included, its basis is DECRS 2026-12-04 by DUNS, current-only. This basis is not historical, even when older label versions are shown. It SHALL NOT be presented as historical. A response without registration information has `registrationBasis = NOT_INCLUDED` (V2-D§6).
   
   No global as-of 2024-09-25 mode SHALL be offered.
9. Publication dates (DailyMed published) and effective dates (SPL `effectiveTime`, labeler-set) SHALL always appear as separately labelled values, never as one "date".
10. Each surface that communicates results SHALL label content by evidence category whenever more than one category is present. These surfaces are: inspector, path panel, aggregate views, temporal comparison, evidence tray and brief. Computed paths, aggregates and comparisons SHALL be labelled **Derived graph result** (with subtype). They SHALL never be labelled direct facts, even when every constituent element is a stored fact (V2-D§14).
11. Missing data SHALL be displayed as missing, never as evidence that a relationship does not exist. Examples: "not stored", "no stored path within mode and limit", "labeler not stored", "Registration unresolved in the packaged graph".
12. A partial graph or truncated list SHALL be labelled partial, with counts. It SHALL never be presented as complete.
13. Every relationship SHALL be drawn and described in its stored direction.
14. Every displayed stored element, aggregate, path and comparison SHALL be traceable to its query provenance (V2-R3.4).
15. Fixed semantic wording SHALL be defined once in code, in the catalogue of V2-D§13 (`shared/semantics.ts` and `shared/explore/*`), and referenced by name. Requirements, designs and UI copy SHALL NOT paraphrase a fixed statement. No fixed statement is model-authored.
16. Registrant status SHALL be derived from the stored `REGISTERED_BY` relationship and the stored `Establishment.identity_basis`, never from a null name alone. It SHALL be shown using the three states in the glossary. The word "none" SHALL NOT be used for a registrant state.

### V2-R3 Data contracts and API (functional, security)
1. Explorer, concentration and temporal endpoints SHALL be `GET` routes under `/api/explore/` with strict Zod query schemas. Unknown parameters, out-of-enum values, malformed keys and out-of-range integers SHALL return 400 `INVALID_REQUEST` with issues.
2. Each endpoint SHALL execute only fixed templates from `server/explore/templates.ts` (and the existing `server/tools/templates.ts`).
   - Values SHALL be bound as parameters.
   - Relationship types and labels SHALL appear only as fixed template text or as validated enum parameters.
   - No endpoint SHALL accept Cypher or any query fragment.
3. Every list SHALL be bounded by an explicit maximum, documented per route. Every paged list SHALL report a `total` computed by a count template, never derived from a capped page.
4. Every successful response SHALL include `provenance` using the shared `Provenance` DTO (V2-D§6), with these fields:
   - `route`;
   - `template` (one ID, or an array when several templates contribute);
   - validated `params`;
   - `requestedAt` (server time the query began);
   - `ms` (elapsed query time);
   - `storeSha256`;
   - `versionScope` (never null);
   - `versionPair` when the scope is `EXPLICIT_VERSION_PAIR`;
   - `registrationBasis`: `DECRS_2026_12_04` if and only if the response as returned contains registration information, otherwise `NOT_INCLUDED` (V2-D§6 rule; computed from returned content);
   - `grains` (an empty object when the response carries no counts).
5. Errors SHALL use `{ error: { code, message, issues? } }` with these codes:
   - `INVALID_REQUEST` (400);
   - `NOT_FOUND` (404);
   - `SAME_ENTITY` (400);
   - `QUERY_TIMEOUT` (503);
   - `QUERY_FAILED` (503);
   - `CANCELLED` (connection closed; logged only).
6. A client disconnect SHALL abort further work for that request. The server statement timeout SHALL remain 5 s.
7. Shared DTO types SHALL live in `shared/explore/*` and be used by both server and web.
8. Results MAY be cached for the process lifetime, because the store is immutable and hash-verified.
   - Server cache keys SHALL consist of `storeSha256`, the template ID or IDs, the canonical parameters, and the version scope.
   - Client cache keys SHALL include the store hash.
   - Identical templates and parameters under different store hashes SHALL NOT collide.

### V2-R4 Security (security)
1. The server SHALL keep binding to `127.0.0.1` by default. No V2 change SHALL widen it.
2. No secret SHALL appear in any response, log, export, brief or workspace file.
3. The browser SHALL never access the store directly. All access goes through V2-R3 routes.
4. Workspace content SHALL stay in the browser (`localStorage` and user-exported files). It SHALL NOT be sent to the server.
5. Generated HTML (the brief) SHALL escape all data and analyst text, contain no script and load no external resource.
6. At runtime the application SHALL NOT fetch any external URL. External source links, such as DailyMed history, SHALL be plain links that the user opens.
7. Any future dependency proposal SHALL pass a licence check: MIT, Apache-2.0, BSD or ISC. Copyleft and paid licences are refused; for example, `elkjs` (EPL/GPL) is rejected (D-06).

### V2-R5 Performance (performance; budgets from `research/fault-line-v2/06-graph-performance-benchmark.md`)
Budgets apply in the measured environment and are re-measured at each gate with the file-06 method. Target-hardware confirmation remains open (Q-04).
1. **Entity APIs** (search including previews, node, edge, neighbourhood, group page): server p95 ≤ 300 ms; loopback round trip p95 ≤ 500 ms. Measured medians: 1–36 ms. The batched search preview for 8 hub establishments took 13 ms.
2. **Path and aggregate APIs** (path, concentration, temporal): server p95 ≤ 1,000 ms. The slowest measured were shared sites at a 618 ms median and a manufacturing-mode no-path search at 325 ms.
3. **Interaction at 250 visual node elements, 1440×900:**
   - select-to-paint median ≤ 100 ms;
   - load-25 expansion to paint median ≤ 300 ms;
   - pan/zoom frame p95 ≤ 33 ms;
   - initial render ≤ 1,000 ms.
   
   The measured design candidate (`rfopt`) achieved 33 ms, 105 ms, 17 ms and 347 ms. These are isolated-harness results; the real V2 implementation is re-measured at the V2.1 gate (D-02).
4. **Visual budgets and accounting:**
   - **Initial open:** the focus node plus at most **24 first-ring visual node elements in total**. The 24 counts inline stored neighbour nodes **and** presentation group nodes together (not 24 inline nodes plus further groups). Summary buckets beyond the first 24 elements are listed off-canvas in a paged "More groups" list, with an explicit count and a load action.
   - **Global node budget:** at most **250 visual node elements** (stored nodes plus presentation groups), with a warning at 150.
   - **Global edge budget:** at most **500 visual edge elements** (stored relationships plus presentation connectors).
   - **Paging and limits:** group page 25 by default, 50 maximum. Search 8 hits per type plus 1 sentinel row. Neighbourhood summary ≤ 40 buckets. Paths ≤ 6 relationships and ≤ 3 paths per request.
   - **Reservation:** every load action SHALL reserve budget before changing the graph. A refused action leaves the graph and positions unchanged.
   - **Counts shown separately:** stored nodes, presentation groups, stored relationships and presentation connectors. A group or connector count SHALL never be presented as an evidence count.
5. **Layout:** each enabled layout ≤ 400 ms at 250 visual node elements. Measured: radial ≤ 13 ms, the existing layered layout ≤ 43 ms at 500 nodes, force 347 ms at 250. Force is disabled above 250 visual node elements.
6. **Search-to-graph:** from choosing a search hit to the first painted neighbourhood ≤ 1,000 ms at 1440×900.
7. **Memory:** JS heap growth ≤ 60 MB over a 30-action explorer session at the visual budget. Measured: 16–19 MB at 250 nodes.

### V2-R6 Accessibility (accessibility)
1. Every function SHALL be operable by keyboard alone, including graph selection, inspection, expansion and path finding. A shortcut list SHALL be available (`?`).
2. Focus SHALL always be visible, at ≥ 3:1 contrast. Text SHALL meet WCAG 2.1 AA contrast (DS-R1.4).
3. No meaning SHALL be conveyed by colour alone. Use entity icons and labels, edge dash patterns and textual badges.
4. The explorer SHALL offer a List view of the visible graph as an accessible alternative to the canvas (NX-R12.3). Outcomes SHALL be announced through aria-live.
5. `prefers-reduced-motion` SHALL disable all animation, including viewport animation.

### V2-R7 Usability and responsive layout (usability)
1. All views SHALL be usable without horizontal page scroll at 1280×720, 1440×900 and 1920×1080, with panel behaviour as in DS-R4.
2. Graph text SHALL never render below 9 px on screen (DS-R2.2). Readability SHALL come from grouping, LOD and focus, not from shrinking text.
3. A first-time analyst SHALL be able to complete the ten tasks in `docs/product-excellence/v2-acceptance-strategy.md` §5 without instruction. This is measured in the V2.6 internal walkthrough, and separately in practitioner sessions. Practitioner validation is not claimed until sessions are run (Q-01).
4. Every data region SHALL have explicit loading, empty, partial and error states (DS-R8).

### V2-R8 Navigation and application shell (functional)
1. The shell SHALL provide the views Guided, Explorer, Concentration, Label versions and, from V2.4, Workspace. Store status SHALL always be visible.
2. Any entity shown in any view SHALL be openable in the Explorer (NX-T9). Back SHALL return to the originating view state.
3. View switches SHALL preserve each view's state for the session.
4. Explorer state SHALL be deep-linkable through the URL hash (IW-R5).

### V2-R9 Testing and verification (non-functional)
1. Each task SHALL add or update tests at the layers named in its child spec:
   - unit (Vitest);
   - data and API tests on the **real packaged store** (Vitest);
   - UI and e2e tests (Playwright), against the real store via `tests/e2e/stack.ts`, or mocked for isolated UI states.
2. Synthetic fixtures SHALL be used only for isolated renderer, stress or pure-function tests. They SHALL be labelled synthetic and SHALL never appear in the product.
3. Every implementation task SHALL keep `npm run build`, `npm test`, `npm run test:e2e`, `npm run lint` and `npm run typecheck` green. Each phase gate SHALL also run `bash scripts/clean-clone-test.sh --worktree`.
4. The store SHA-256 SHALL be checked before and after every task and gate. This uses the existing D-02 test plus a gate record.
5. G1–G4 SHALL be re-run at every gate (V2-R1.1).
6. Each phase gate SHALL archive screenshots of its demo states at the three viewports, plus a performance table (V2-R5), under `docs/product-excellence/`.
7. Test-written screenshots SHALL go to `test-results/`, which is ignored. Archived screenshots SHALL change only in gate tasks. Until V2-T0.4 fixes baseline finding F-19, any run of `tests/e2e/explorer.spec.ts` SHALL follow the protection procedure in V2-D§15.
8. The wording test (V2-R2.1) SHALL include, for every allowlisted fixed statement, a passing exact case and failing affirmative and near-miss variants.

### V2-R10 Documentation and decisions (non-functional)
1. Each decision affecting architecture, dependencies, data semantics or scope SHALL be recorded in `docs/product-excellence/v2-decision-log.md`, with rationale, evidence and status (`Accepted`, `Conditional`, `Deferred/Open` or `Rejected`).
2. `docs/limitations.md` and `docs/architecture.md` SHALL be updated at V2.6 to describe the V2 explorer, budgets and limits. Documentation SHALL contain no absolute machine paths (existing DOC-02 test).
3. Gate records SHALL be kept in `docs/product-excellence/v2-gates.md`.
4. No commit, tag or push SHALL be made by an agent. Phase commits happen only after owner review and approval (Q-10).

### V2-R11 Explicitly deferred scope
Not in V2:
- **Data:** new data ingestion (DailyMed history, DECRS refresh, openFDA shortages, inspections); multi-version timelines; global as-of snapshots; shortage or event overlays beyond existing records.
- **Analysis:** geographic maps; risk scores or predictions; ingredient-based alternative discovery.
- **Collaboration and output:** server-side or shared persistence; multi-user features; built-in PDF generation.
- **Graph:** node dragging and pinning; WebGL rendering above 1,000 visible nodes.
- **Dependencies:** Dagre, Cytoscape, Sigma or axe-core as dependencies, unless separately approved.
- **Other:** a light theme; natural-language search changes to AI mode; deployment beyond loopback.
