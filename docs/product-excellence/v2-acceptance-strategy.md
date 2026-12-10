# Fault Line V2: acceptance strategy

How V2 is accepted: the phase gates, test layers, demo states, the first-time-analyst script and the overall definition of done.

Requirement IDs refer to the repository-canonical specs at `.kiro/specs/fault-line-v2*/requirements.md`. Each phase checklist below mirrors the checklist in its gate task. **The gate task's checklist is authoritative.** Every gate follows the procedure in V2-D§15.

## 1. Definition of done (programme)
| # | Condition | Verified by |
|---|---|---|
| 1 | Relate is central to behaviour | Every explorer, concentration and temporal result carries the shared `Provenance` from Relate templates (V2-R3.4). API tests run on the real store |
| 2 | The Network Explorer uses real Relate queries | NX API tests on the real store; e2e through `tests/e2e/stack.ts`, with no mocks |
| 3 | Search, expansion, filtering and path discovery work | NX-T2, NX-T4, NX-T8 and NX-T10 acceptance |
| 4 | Graph hubs stay understandable | The first ring is at most 24 visual node elements, counting inline stored nodes and groups together. North Cove opens with 14 visual nodes (8 stored and 6 groups). Titles are ≥ 9 px |
| 5 | Node and edge inspection is reliable | NX-T6 and NX-T7, by mouse and by keyboard |
| 6 | Concentration answers real questions | MC-T8 checklist (§3.2) |
| 7 | Temporal comparisons are defensible | TE-T7 checklist (§3.3) |
| 8 | Every important result has provenance and an explicit version scope | V2-R2.14 and V2-R3.4 tests; inspector, captions, CSV and brief appendix |
| 9 | Unknowns and categories stay explicit | Wording test with the exact allowlist; FS-22; category mapping (V2-D§14), where paths and comparisons are never direct facts |
| 10 | The design is visually exceptional | §4 screenshot review at three viewports (internal); the later mock-judging review (owner) |
| 11 | Graph readability is validated at the target viewports | NX-T4 and V2-T6.2 measurements (zoom, title px, overlap check) |
| 12 | Performance is measured | `v2-performance-report.md` against V2-R5. The baseline is the measured WSL environment; target hardware is Q-04 (open) |
| 13 | Guided G1–G4 still work | Existing suites at every gate |
| 14 | Automated testing is comprehensive | Each child spec's testing section is implemented, and suite counts are recorded per gate |
| 15 | Someone unfamiliar with it can use it | §5 internal walkthrough. Practitioner sessions only when actually run (Q-01) |
| 16 | The store is byte-identical | D-02 test, plus the hash recorded before and after each gate |

## 2. Test layers
- **Unit:** Vitest.
- **Data and API:** Vitest on the **real packaged store**.
- **UI states:** Playwright with mocks (`tests/ui`).
- **End-to-end:** Playwright on the real store (`tests/e2e`).
- **Wording:** a text scan using the exact allowlist (V2-D§13).
- **Performance:** the `_bench` method (`tests/perf`, separate config).
- **Synthetic fixtures:** only for renderer stress tests and pure-function tests, always labelled synthetic.
- **Screenshot protection:** until V2-T0.4 fixes F-19, every `npm run test:e2e` run follows V2-D§15 step 4, so that archived screenshots are never left modified.

## 3. Phase checklists (mirrors of the gate tasks)
### 3.0 V2.0 Foundation (V2-T0.5)
- [ ] Every explore response carries full provenance: route, template(s), params, requestedAt, ms, storeSha256, versionScope, registrationBasis and grains. `registrationBasis` is computed from the returned content (V2-D§6 rule; V2-T0.2 g).
- [ ] The cache-key collision test passes. The store hash is part of every server cache key.
- [ ] The wording test passes, and the allowlist holds exactly 8 statements (FS-01, 02, 03, 05, 10, 11, 12, 22).
- [ ] An e2e run leaves the archived screenshots unchanged (F-19), and the explore components log no console errors (F-13).
- [ ] The site-detail total comes from a count query (F-03).
- [ ] Contrast passes, and there is no horizontal scroll at the three viewports.
- [ ] The Guided re-theme leaves every Guided test unchanged and passing.
- [ ] No dependency changes. The store hash is unchanged.

### 3.1 V2.1 Network Explorer (NX-T15)
- [ ] These all resolve: FEI (7- and 10-digit), DUNS, NDC, package NDC, set ID, label-version ID and event name. Presets resolve to stored keys.
- [ ] Registration basis in search (NX-T2 i): the North Cove preview (`REGISTERED_BY → 1`) gives `DECRS_2026_12_04` with FS-05 and FS-25 shown; a result set without a `REGISTERED_BY` preview row gives `NOT_INCLUDED` with neither shown; a failed preview shows FS-30 only and contributes no registration basis.
- [ ] Previews are batched, with at most 2 executor calls per type. "Preview unavailable" appears on failure. Truncation shows "More results available — refine your query". No numeric "N more" appears.
- [ ] North Cove (n898) opens with 14 visual node elements (8 stored including the focus, plus 6 groups) and 13 visual edge elements (7 stored and 6 connectors). The four counts are shown separately. Titles are ≥ 9 px at 1280×720 and 1440×900.
- [ ] Apotheca (n950) shows 24 first-ring elements and "More groups (18)". Adding a deferred group reserves 1 node and 1 connector.
- [ ] Group pages load each member once. Existing positions are unchanged.
- [ ] Budget refusal at 250 nodes or 500 edges (connectors count) leaves the graph unchanged.
- [ ] Filtering then loading works (NX-T10 b).
- [ ] Mouse and keyboard selection open the node, edge and group inspectors. Each shows its properties, direction, meaning, fixed statements, version scope, registration basis and provenance.
- [ ] The path results in NX-D§12 hold. Titles state the path kind. Every path is labelled "Derived graph result — path".
- [ ] A layout switch keeps selection, focus, filters and path. Layouts are deterministic. No layout dependency is added: the existing layered algorithm is used and Dagre is not required (D-05).
- [ ] Back and Forward work across 10 mixed actions, and the history panel restores a step.
- [ ] The partial banner, `+N` badges and the More groups count are correct. The List view matches the canvas.
- [ ] V2-R5 is measured and recorded.
- [ ] G1–G4 are unchanged, and the store hash is unchanged.

### 3.2 V2.2 Concentration (MC-T8)
- [ ] Ranking total 400. Filter counts: ≥ 2 labelers → 85; `REGISTRANT_NOT_DECLARING_LABELER` → 39; `REGISTRANT_IS_DECLARING_LABELER` → 41; `NOT_IN_CURRENT_DECRS` → 5; `UNRESOLVED` → 0. Across all 400: `CURRENT_REGISTRANT` 277, `NOT_IN_CURRENT_DECRS` 123.
- [ ] The top 5 sites by labelers match the independent formulation.
- [ ] Registrant states are named. "None" never appears. FS-01 and FS-25 accompany every current registrant, and FS-23 or FS-24 every other state.
- [ ] Drill-down rows show published and effective dates separately. "Open path in explorer" works.
- [ ] The matrix shows 25 sites with printed numbers, the empty-cell legend and keyboard navigation.
- [ ] Shared sites for Baxter Healthcare Corporation × Fenwal, Inc. returns North Cove (34 / 4). The empty state is FS-18.
- [ ] 253 multi-site products, shown with FS-03.
- [ ] **CSV export (V2.2):** the header carries full provenance, and the values equal the API response. No Workspace dependency.
- [ ] There is no composite score, and the wording test passes. Every response has `versionScope = CURRENT`. `registrationBasis` is `DECRS_2026_12_04` only for responses that return registrant status.
- [ ] G1–G4 are unchanged, and the store hash is unchanged.

### 3.3 V2.3 Temporal (TE-T7)
- [ ] All 200 multi-version documents are reachable. The change filter gives 37 / 163. A one-version document shows FS-20.
- [ ] Published and effective dates sit in separate lanes, with no clipped text at three widths.
- [ ] Property, declaration (manufacture and all operations) and product comparisons work. The "changed" badges are textual.
- [ ] FS-10 appears exactly on the earlier-only rows. Affirmative and near-miss variants fail the wording test.
- [ ] Comparisons are `EXPLICIT_VERSION_PAIR` with both keys and `registrationBasis = NOT_INCLUDED`. The snapshot is `NORTH_COVE_ASOF_2024_09_25`, with 42 rows and 5 not declaring, identical to G4.
- [ ] The explorer hand-off restores state on return.
- [ ] G1–G4 are unchanged, and the store hash is unchanged.

### 3.4 V2.4 Workspace (IW-T6)
- [ ] **Evidence-tray capture (V2.4)** works from every point, with categories per V2-D§14. Paths and evidence rows are Derived graph result — path. Aggregates are Derived graph result — aggregate. Comparisons are Derived graph result — comparison. None of them is a Direct graph fact.
- [ ] Captured provenance equals the response provenance (multiple templates, requestedAt, ms, version scope, registration basis), with `capturedAt` separate. Incomplete provenance is refused.
- [ ] Re-verify reports "unchanged". A finding without evidence cannot be saved. No text is auto-generated.
- [ ] Export → clear → import round trip works. The different-store warning appears.
- [ ] The request log shows no workspace content. A deep link restores state.
- [ ] G1–G4 are unchanged, and the store hash is unchanged.

### 3.5 V2.5 Brief (IW-T10; only after the owner's "go" at V2-T5.0)
- [ ] Sections appear in order, with separate sections for direct facts, derived paths, derived aggregates, derived comparisons and external-source facts.
- [ ] FS-22 and the limitation statements are rendered by constant.
- [ ] Every reference resolves, and the appendix shows full provenance.
- [ ] The brief contains no script and loads no external resources. Analyst text appears verbatim, with warnings.
- [ ] The wording test passes. G1–G4 are unchanged, and the store hash is unchanged.

## 4. Demo states (screenshots at 1280×720, 1440×900 and 1920×1080, real data; archived only by gate tasks)
1. Empty explorer, with search and stored-key presets.
2. A search result list for an identifier (FEI `1025114`), showing previews.
3. North Cove opened and grouped, with the four counts in the status line.
4. A group page loaded, with partial-graph indicators. Apotheca with "More groups (18)".
5. A selected relationship, showing stored direction, provenance and version scope.
6. Manufacturing-declaration path North Cove → Fenwal, Inc., plus a registration path example.
7. Concentration ranking with registrant states, and drill-down to evidence rows.
8. Labeler × site matrix.
9. Temporal comparison with the dual-lane timeline and FS-10.
10. North Cove snapshot comparison.
11. Evidence tray (V2.4) and brief preview (V2.5, if enabled).

Each screenshot is checked for:
- readable card text (≥ 9 px);
- no overlapping labels;
- visible selection;
- a correct legend (connectors listed separately);
- no clipped text;
- no horizontal scroll;
- visible fixed statements.

## 5. First-time-analyst script (internal walkthrough; practitioner sessions only when run)
| # | Task | Success criterion |
|---|---|---|
| 1 | Find the establishment with FEI 1025114 | Opens North Cove within 1 minute |
| 2 | Which labelers declare it for manufacture? | Names Baxter Healthcare Corporation (from its group) and Fenwal, Inc. (its 5 inline declarations) |
| 3 | Open Fenwal's declarations at this site | Identifies at least one product from a Fenwal declaration |
| 4 | Explain the direction of one relationship | States start → end correctly from the inspector |
| 5 | Show the evidence connecting Fenwal, Inc. to North Cove | Finds a manufacturing-declaration path, names its kind, and states that it is a derived result |
| 6 | Hide declaration nodes, then restore them | Uses the filter, then Unhide or Back |
| 7 | Which sites are declared by the most labelers? | Uses the ranking and states the grain and the current scope |
| 8 | Do Baxter Healthcare Corporation and Fenwal, Inc. share a declared site? | Uses shared sites and avoids "independent" and "redundant" |
| 9 | Compare two versions of a label and state what changed | Names the changed declarations, states both dates correctly, and does not claim production stopped |
| 10 | Trace one count back to its source declaration | Reaches a set ID, version and declaration ID |

For each task, record:
- whether it was completed, and how long it took;
- requests for help;
- wrong statements (production, capacity, independence, ownership);
- where the participant got lost.

The internal walkthrough is **not** practitioner validation.

## 6. What acceptance does not claim
- Practitioner validation.
- Real-hardware performance, until Q-04 is measured.
- Mock-judging scores.
- Coverage beyond the Stage 5B scan scope.
- Any Dagre benefit, unless the optional comparison is run and the owner approves.
