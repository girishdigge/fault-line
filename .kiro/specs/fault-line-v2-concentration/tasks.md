# Implementation Plan — Fault Line V2: Manufacturing Concentration Intelligence (MC)

- **Programme phase:** **V2.2**.
- **Entry gate:** NX-T15 (the V2.1 gate) has passed.
- **Conventions and Definition of Done:** the parent `tasks.md` §Conventions. Paths are relative to the repository root.
- **No task in this plan depends on a V2.4 task.** Evidence-tray capture of aggregates is IW-T2.

- [ ] MC-T1 Concentration contracts, registrant status, templates, routes and cache
  - **Objective:** Implement MC-D§2–§4 on the server.
  - **Depends on:** NX-T15.
  - **Scope / files:**
    - `shared/explore/concentration.ts`;
    - `server/explore/concentration.ts`;
    - the `mc_*` templates in `server/explore/templates.ts`;
    - the routes in `server/explore/routes.ts`;
    - start-up queries for the allowed `country` values and the `identity_basis` value check.
  - **Acceptance:**
    - (a) Every MC-D§7 data assertion passes against the real store.
    - (b) Registrant status is computed from the `REGISTERED_BY` relationship plus `identity_basis`, never from a null name.
    - (c) Every response carries the full `Provenance` with `versionScope = CURRENT`, `registrationBasis` per the V2-D§6 rule (`DECRS_2026_12_04` for sites, site, shared and registrant-classes; `NOT_INCLUDED` for site/evidence, matrix and multisite), grains, and `evidenceCategory = DERIVED_GRAPH_RESULT` (subtype `AGGREGATE`; `PATH` for evidence rows).
    - (d) Totals come from count templates.
    - (e) Server cache keys include the store hash (unit test with two hashes).
    - (f) A registrant filter value of `none` is rejected with 400.
  - **Tests:**
    - `tests/backend/concentration.test.ts` (real store);
    - `tests/backend/concentration-validation.test.ts`;
    - `tests/explore/registrant-status.test.ts`.
  - **Completion evidence:** test output, and the measured median latencies added to `docs/product-excellence/v2-performance-report.md`.
  - _Requirements: MC-R1.1–1.6, MC-R2.1–2.6, MC-R3.1, MC-R6.1, MC-R7.1, MC-R9.3, MC-R10.1, V2-R2.16, V2-R3.1–3.8_
  - _Design: MC-D§2, MC-D§3, MC-D§4_

- [ ] MC-T2 Ranking view with filters, paging, registrant states and caveats
  - **Objective:** Replace the vNext `ConcentrationView` table with the DS DataTable ranking, and retire the vNext `/concentration` and `/site` routes and their tests in the same task.
  - **Depends on:** MC-T1, DS-T2, DS-T8.
  - **Scope / files:**
    - `web/src/concentration/{ConcentrationView,RankingTab,RegistrantCell}.tsx`;
    - removal of `web/src/explore/ConcentrationView.tsx`;
    - removal of the vNext routes, with their tests in `tests/backend/explore.test.ts` and `tests/e2e/explorer.spec.ts` updated.
  - **Acceptance:**
    - (a) Sort and filters change the results.
    - (b) "Showing X of Y" uses the server total, and Load more appends rows.
    - (c) The caption shows the scope line, the grain footnotes and FS-11, FS-12, FS-01 and FS-25.
    - (d) The registrant cell shows the status text and its fixed statement, and never the word "none".
    - (e) No composite score appears, and the wording test passes.
  - **Tests:** `tests/e2e/concentration-ranking.spec.ts` (real store).
  - **Completion evidence:** test output, and ranking screenshots at the three viewports in `test-results/`.
  - _Requirements: MC-R1.1–1.6, MC-R2.1–2.5, V2-R1.2, V2-R2.16_
  - _Design: MC-D§1, MC-D§5_

- [ ] MC-T3 Detail drawer and evidence rows, with explorer hand-off
  - **Objective:** Implement drill-down from any count to the stored declarations behind it.
  - **Depends on:** MC-T2, NX-T9.
  - **Scope / files:** `web/src/concentration/{DetailDrawer,EvidenceTable}.tsx`, using `openInExplorer()`.
  - **Acceptance:**
    - (a) The labeler total comes from the count template.
    - (b) Evidence rows are paged 25 per page, with separate published and effective columns.
    - (c) Labeler-not-stored rows show FS-28.
    - (d) "Open path in explorer" focuses the explorer on the stored path, with history origin "from Concentration".
    - (e) Back restores sort, filters, page and selection.
  - **Tests:** `tests/e2e/concentration-drilldown.spec.ts`.
  - **Completion evidence:** test output.
  - _Requirements: MC-R3.1–3.3, MC-R8.1–8.2, MC-R2.5_
  - _Design: MC-D§5_

- [ ] MC-T4 Labeler × establishment matrix
  - **Objective:** Implement MC-R4.
  - **Depends on:** MC-T1, DS-T2.
  - **Scope / files:** `web/src/concentration/MatrixTab.tsx`.
  - **Acceptance:**
    - (a) 25 sites are shown by default, each cell prints its number, and the empty-cell legend text is present.
    - (b) Arrow-key navigation works, and Enter opens the cell's evidence.
    - (c) The truncation state is stated.
    - (d) The matrix cell count equals the API's `cells.length`.
  - **Tests:** `tests/e2e/concentration-matrix.spec.ts`; `tests/ui/matrix-keyboard.spec.ts`.
  - **Completion evidence:** test output, and a matrix screenshot in `test-results/`.
  - _Requirements: MC-R4.1–4.5, V2-R6.1_
  - _Design: MC-D§5_

- [ ] MC-T5 Shared sites between two labelers
  - **Objective:** Implement MC-R5.
  - **Depends on:** MC-T1, NX-T2 (search restricted to a type).
  - **Scope / files:** `web/src/concentration/SharedTab.tsx`.
  - **Acceptance:**
    - (a) Baxter Healthcare Corporation × Fenwal, Inc. returns North Cove (059140764), with rows 34 / 4.
    - (b) The empty state shows FS-18 exactly.
    - (c) "Open both paths in explorer" works.
    - (d) The wording test passes.
  - **Tests:** `tests/e2e/concentration-shared.spec.ts`; `tests/grounding/wording-v2.test.ts` (shared-sites copy).
  - **Completion evidence:** test output.
  - _Requirements: MC-R5.1–5.4, V2-R2.1_
  - _Design: MC-D§3, MC-D§5_

- [ ] MC-T6 Multi-site products and registrant classes
  - **Objective:** Implement MC-R6 and MC-R7.
  - **Depends on:** MC-T1.
  - **Scope / files:** `web/src/concentration/{MultiSiteTab,RegistrantClasses}.tsx`.
  - **Acceptance:**
    - (a) The total is 253 at a minimum of 2 sites, and FS-03 is shown.
    - (b) The registrant-class summary shows 41 / 39 / 5 / 0 with the fixed state names, FS-01, FS-02 and FS-25, and FS-23 / FS-24 on the `NOT_IN_CURRENT_DECRS` / `UNRESOLVED` classes.
    - (c) Each class links to the ranking filtered to that class, and the filtered totals match the summary.
  - **Tests:** `tests/e2e/concentration-multisite.spec.ts`.
  - **Completion evidence:** test output.
  - _Requirements: MC-R6.1–6.2, MC-R7.1–7.2_
  - _Design: MC-D§3, MC-D§5_

- [ ] MC-T7 CSV export (V2.2 only; no Workspace dependency)
  - **Objective:** Download the visible aggregate as CSV, with a provenance header.
  - **Depends on:** MC-T2, MC-T4, MC-T5, MC-T6.
  - **Scope / files:** `web/src/concentration/csv.ts` and the export buttons on the four tabs.
  - **Acceptance:**
    - (a) The header lines contain route, template IDs, parameters, version scope (`CURRENT`), registration basis, grains, store hash, `requestedAt`, `ms` and export time.
    - (b) Every data cell equals the corresponding API value. The comparison is byte-for-byte on the canonical serialisation, with no recomputation.
    - (c) The download works for all four tabs.
    - (d) No Workspace or evidence-tray code is involved.
  - **Tests:** `tests/explore/csv.test.ts`; `tests/e2e/concentration-export.spec.ts` (captures the download and compares it with the API response).
  - **Completion evidence:** test output, and one sample CSV per tab in `test-results/`.
  - _Requirements: MC-R9.1–9.3_
  - _Design: MC-D§5_

- [ ] MC-T8 V2.2 acceptance gate
  - **Objective:** Decide whether V2.2 passes, using the parent gate procedure.
  - **Depends on:** MC-T1–MC-T7.
  - **Prerequisites:** MC-T1–MC-T7 are complete, with their evidence recorded. NX-T15 is PASS.
  - **Scope / files:** `docs/product-excellence/v2-gates.md` §V2.2; `docs/product-excellence/v2-performance-report.md` §V2.2; `docs/product-excellence/screenshots/v2/V2.2/`.
  - **Checklist:**
    1. The ranking total is 400. The filters give ≥ 2 labelers → 85; `REGISTRANT_NOT_DECLARING_LABELER` → 39; `REGISTRANT_IS_DECLARING_LABELER` → 41; `NOT_IN_CURRENT_DECRS` → 5; `UNRESOLVED` → 0.
    2. The top 5 sites by labelers match the independent formulation.
    3. Registrant states are shown by name. The word "none" never appears. FS-01 and FS-25 accompany every current registrant.
    4. Drill-down rows show published and effective dates separately, and "Open path in explorer" works.
    5. The matrix shows 25 sites, prints its numbers, has the empty-cell legend and supports keyboard navigation.
    6. Shared sites for Baxter Healthcare Corporation × Fenwal, Inc. → North Cove (34 / 4), and the empty state is FS-18.
    7. 253 multi-site products, shown with FS-03.
    8. The CSV header has full provenance, and the values equal the API.
    9. No composite score appears, and the wording test passes.
    10. Every response has `versionScope = CURRENT`, and `registrationBasis` follows the V2-D§6 rule per route.
    11. V2-R5.2 is measured for every MC route.
    12. G1–G4 are unchanged.
    13. The store hash is unchanged.
  - **Commands:** as in V2-D§15: build, lint, typecheck, `npm test`, `npm run test:e2e` and `bash scripts/clean-clone-test.sh --worktree`.
  - **Archive:** demo states 7 and 8 at the three viewports, and the MC latency table.
  - **Store hash:** must be `cc2b8fb9…1d0c` before and after.
  - **Gate record:** `docs/product-excellence/v2-gates.md` §V2.2, with the decision PASS or FAIL.
  - **Blocks:** a FAIL blocks IW-T1 and every later V2.4 task. It does not block V2.3, which may run in parallel after V2.1.
  - **Acceptance:** PASS only if every checklist item and every command passes and the hash is unchanged.
  - **Tests:** the full suites, run by the commands above.
  - **Completion evidence:** the gate record, archived screenshots and the latency table.
  - _Requirements: MC-R1–MC-R10, V2-R9.3–9.6_
  - _Design: V2-D§15, MC-D§7_
