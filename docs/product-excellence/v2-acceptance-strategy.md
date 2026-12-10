# Fault Line V2: acceptance strategy

How V2 is accepted: phase gates, test layers, demo states, the first-time-analyst script and the overall definition of done. Requirement IDs refer to `.kiro/specs/fault-line-v2*/requirements.md` at the workspace root.

## 1. Definition of done (programme)
| # | Condition | Verified by |
|---|---|---|
| 1 | Relate is central to behaviour | Every explorer, concentration and temporal result carries provenance from a Relate template (V2-R3.4); API tests on the real store |
| 2 | The Network Explorer uses real Relate queries | NX API tests (real store); e2e through `tests/e2e/stack.ts` (no mocks) |
| 3 | Search, expansion, filtering and path discovery work | NX-T2, T4, T8, T10 acceptance |
| 4 | Graph hubs stay understandable | North Cove and Hospira open with ≤ 25 readable elements (NX-T4 screenshots; title ≥ 9 px check) |
| 5 | Node and edge inspection is reliable | NX-T6, NX-T7 (mouse and keyboard) |
| 6 | Concentration answers real questions | MC-T8 checklist (§3.2) |
| 7 | Temporal comparisons are defensible | TE-T7 checklist (§3.3) |
| 8 | Every important result has provenance | V2-R2.14 tests; inspector, captions, CSV and brief appendix |
| 9 | Unknowns stay explicit | Wording test; the fixed Unknowns section; "not stored" rendering tests |
| 10 | The design is visually exceptional | §4 screenshot review at three viewports (internal); later mock-judging review (owner) |
| 11 | Graph readability is validated at the target viewports | NX-T4 and V2-T6.2 measurements (zoom, title px, overlap check) |
| 12 | Performance is measured | `v2-performance-report.md` against V2-R5 |
| 13 | Guided G1–G4 still work | Existing suites at every gate |
| 14 | Automated testing is comprehensive | Each child-spec testing section implemented; suite counts recorded per gate |
| 15 | Usable by someone unfamiliar with it | §5 walkthrough (internal), plus practitioner sessions when run |
| 16 | The store is byte-identical | D-02 test plus a hash recorded before and after each gate |

## 2. Test layers
- Unit and data/API tests run in Vitest; API tests use the **real packaged store**.
- UI states use Playwright with mocks (`tests/ui`).
- End-to-end tests use Playwright on the real store (`tests/e2e`).
- Wording is checked by a text scan.
- Performance uses the `_bench` method.
- Synthetic fixtures are allowed only for renderer stress tests and are labelled synthetic.

## 3. Phase checklists
### 3.1 V2.1 Network Explorer (NX-T15)
- [ ] The search hits in NX-T2 resolve (DUNS, FEI 7- and 10-digit, NDC, package NDC, set ID, label-version ID, event name), and the presets resolve to stored keys.
- [ ] North Cove opens grouped: 7 declaration groups by (operation, labeler), plus the registrant and the event. Titles are ≥ 9 px at 1280×720 and 1440×900.
- [ ] Loading group pages shows each member once, and existing nodes do not move.
- [ ] The budget refusal appears at 250 visible nodes, with options.
- [ ] Filtering then loading reproduces F-02 correctly: hidden AT, then the 2 remaining North Cove relationships load.
- [ ] Mouse and keyboard selection open the inspector. Node, edge and group inspectors show properties, direction, meaning, caveats and provenance.
- [ ] Path modes give the NX-D§12 results, titles state the kind, and the no-path text is shown.
- [ ] A layout switch keeps selection, focus, filters and path. Layout timings are within budget.
- [ ] Back and Forward work over 10 mixed actions, and the history panel restores a chosen step.
- [ ] The partial banner, `+N` badges and budget status are correct.
- [ ] The List view matches the canvas.
- [ ] V2-R5.1–5.7 are measured and recorded.
- [ ] G1–G4 are unchanged, and the store hash is unchanged.

### 3.2 V2.2 Concentration (MC-T8)
- [ ] Ranking total 400; ≥ 2 labelers → 85; registrant-not-labeler → 39; no registrant → 5 (file 08 §4).
- [ ] The top 5 by labelers match the independent formulation.
- [ ] Drill-down rows show published and effective dates separately, and "Open path in explorer" works.
- [ ] Matrix: 25 sites, numbers printed, empty-cell legend, keyboard navigation.
- [ ] Shared sites for Baxter Healthcare Corporation × Fenwal, Inc. → North Cove (34 / 4 rows). The empty-state wording is exact.
- [ ] 253 multi-site products, shown with the fixed note.
- [ ] The CSV header carries template, parameters, snapshot, grain and store hash.
- [ ] No composite score and no banned words.

### 3.3 V2.3 Temporal (TE-T7)
- [ ] All 200 multi-version documents are reachable. The change filter gives 37 / 163.
- [ ] A one-version document shows the coverage statement.
- [ ] Separate published and effective lanes, with no clipped text at three widths.
- [ ] Property, declaration (manufacture and all operations) and product comparisons. The "changed" badges are textual.
- [ ] North Cove snapshot mode: 42 rows, 5 not declaring, identical to G4.
- [ ] The explorer hand-off restores state on return. No banned change words.

### 3.4 V2.4 Workspace (IW-T6) and 3.5 V2.5 Brief (IW-T10)
- [ ] Capture works from every point. Categories are assigned automatically, and incomplete provenance is refused.
- [ ] Re-verify reports "unchanged".
- [ ] A finding without evidence cannot be saved.
- [ ] Export, clear and import round trip. A different-store warning appears when expected.
- [ ] Workspace content never appears in a network request (Playwright request log).
- [ ] Brief (when enabled): section order, fixed Unknowns and Limitations, every reference resolves, no script, analyst text shown verbatim with warnings.

## 4. Demo states (screenshots at 1280×720, 1440×900 and 1920×1080, real data)
1. Empty explorer with search and presets.
2. A search result list for an identifier (FEI `1025114`).
3. North Cove opened, grouped.
4. A group page loaded, with partial-graph indicators.
5. Selected relationship with stored direction and provenance.
6. Manufacturing-declaration path North Cove → Fenwal, Inc., plus a registration path example.
7. Concentration ranking, with drill-down to evidence rows.
8. Labeler × site matrix.
9. Temporal comparison with dual-lane timeline.
10. North Cove snapshot comparison.
11. Evidence tray (V2.4) and brief preview (V2.5, if enabled).

Each screenshot is checked for: readable titles (≥ 9 px); no overlapping labels; visible selection; correct legend; no clipped text; no horizontal scroll; and caveats visible.

## 5. First-time-analyst script (internal walkthrough; practitioner sessions later)
| # | Task | Success criterion |
|---|---|---|
| 1 | Find the establishment with FEI 1025114 | Opens North Cove within 1 minute |
| 2 | Which labelers declare it for manufacture? | Names Baxter Healthcare Corporation and Fenwal, Inc. from the grouped view |
| 3 | Open Fenwal's declarations at this site | Loads that group and identifies at least one product |
| 4 | Explain the direction of one relationship | States start → end correctly from the inspector |
| 5 | Show the evidence connecting Fenwal, Inc. to North Cove | Finds a manufacturing-declaration path and names its kind |
| 6 | Hide declaration nodes, then restore them | Uses the filter, then Unhide or Back |
| 7 | Which sites are declared by the most labelers? | Uses the ranking and states the grain |
| 8 | Do Baxter Healthcare Corporation and Fenwal, Inc. share a declared site? | Uses shared sites and avoids "independent" or "redundant" |
| 9 | Compare two versions of a label and state what changed | Names the changed declarations and states both dates correctly |
| 10 | Trace one count back to its source declaration | Reaches a set ID, version and declaration ID |

Record for each task: completion, time, help requests, wrong statements (production, capacity, independence, ownership) and where the participant got lost. The internal walkthrough is **not** practitioner validation.

## 6. What acceptance does not claim
Practitioner validation, real-hardware performance (until Q-04 is measured), mock-judging scores, and coverage beyond the Stage 5B scan scope.
