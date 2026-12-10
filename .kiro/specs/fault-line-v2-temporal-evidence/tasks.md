# Implementation Plan — Fault Line V2: Temporal Evidence Intelligence (TE)

- **Programme phase:** **V2.3**.
- **Entry gate:** NX-T15 (V2.1 gate) passed.
- **Default order:** start after MC-T8 (V2.2 gate). V2.3 may run in parallel with V2.2 once V2.1 has passed (D-18).
- **Conventions:** see the parent `tasks.md` §Conventions.

- [ ] TE-T1 Temporal contracts, templates, diff function and scope
  - **Objective:** Implement the TE-D§2–§3 server side, plus `diffVersions()`.
  - **Depends on:** NX-T15.
  - **Scope / files:**
    - `shared/explore/temporal.ts`
    - `shared/explore/temporal-diff.ts`
    - `server/explore/temporal.ts`
    - `te_*` templates in `server/explore/templates.ts`
    - routes in `server/explore/routes.ts`
  - **Acceptance:**
    - (a) The TE-D§6 data assertions pass.
    - (b) The snapshot comparison equals G4: 42 rows, 5 not declaring.
    - (c) Each comparison's provenance has `versionScope = EXPLICIT_VERSION_PAIR` with both keys. A one-version document has `NOT_APPLICABLE`. The snapshot has `NORTH_COVE_ASOF_2024_09_25`. Every TE response has `registrationBasis = NOT_INCLUDED`, and establishment rows show the stored `identity_basis` verbatim rather than a registrant status.
    - (d) `diffVersions()` attaches FS-10 to every earlierOnly row.
    - (e) Each comparison carries `evidenceCategory = DERIVED_GRAPH_RESULT` with subtype `COMPARISON`.
  - **Tests:**
    - `tests/backend/temporal.test.ts` (real store)
    - `tests/explore/temporal-diff.test.ts`
  - **Completion evidence:** test output; measured latencies in the performance report.
  - _Requirements: TE-R1.1–1.3, TE-R5.1, TE-R5.3–5.4, TE-R6.1, TE-R7.1, V2-R2.8, V2-R3.4_
  - _Design: TE-D§2, TE-D§3_

- [ ] TE-T2 Document list with filters and Load more
  - **Objective:** Replace the vNext document list.
  - **Depends on:** TE-T1, DS-T2.
  - **Scope / files:**
    - `web/src/temporal/{TemporalView,DocumentList}.tsx`
    - remove `web/src/explore/TemporalView.tsx`
    - retire the vNext `/temporal*` routes and update their tests
  - **Acceptance:**
    - (a) All 200 documents are reachable through Load more.
    - (b) The change filter gives 37 changed and 163 unchanged.
    - (c) A one-version set ID opens with FS-20.
    - (d) No row overflows (`scrollHeight ≤ clientHeight`).
  - **Tests:** `tests/e2e/temporal-list.spec.ts`
  - **Completion evidence:** test output.
  - _Requirements: TE-R1.1–1.4, TE-R2.2, V2-R1.2_
  - _Design: TE-D§1, TE-D§5_

- [ ] TE-T3 Dual-lane timeline
  - **Objective:** Implement TE-D§4.
  - **Depends on:** TE-T1, DS-T1.
  - **Scope / files:** `web/src/temporal/Timeline.tsx`
  - **Acceptance:**
    - (a) Published and effective dates are on separate, labelled lanes.
    - (b) Every text bbox lies inside the viewBox at 1280, 1440 and 1920 widths (fixes F-05).
    - (c) No markers for versions that are not stored.
  - **Tests:** `tests/ui/temporal-timeline.spec.ts`
  - **Completion evidence:** test output; timeline screenshots in `test-results/` at three widths.
  - _Requirements: TE-R3.1–3.4, TE-R9.1_
  - _Design: TE-D§4_

- [ ] TE-T4 Property, declaration and product comparison, with fixed caveats
  - **Objective:** Implement TE-R4–TE-R6.
  - **Depends on:** TE-T1, TE-T3.
  - **Scope / files:** `web/src/temporal/{PropertyDiff,DeclarationDiff,ProductDiff}.tsx`
  - **Acceptance:**
    - (a) "Changed" badges are textual.
    - (b) The manufacture/all toggle works.
    - (c) Every earlier-only row renders FS-10 through `FixedStatement`, as one exact text block.
    - (d) FS-19 and the DailyMed link are present.
    - (e) The scope line names both versions.
    - (f) The TE-R9.2 wording cases in TE-D§6 behave as specified.
  - **Tests:**
    - `tests/e2e/temporal-compare.spec.ts`
    - `tests/grounding/wording-v2.test.ts` (TE-R9.2 cases)
  - **Completion evidence:** test output; comparison screenshot in `test-results/`.
  - _Requirements: TE-R2.1, TE-R2.3, TE-R4.1–4.2, TE-R5.1–5.5, TE-R6.1, TE-R9.2_
  - _Design: TE-D§5, TE-D§6_

- [ ] TE-T5 North Cove snapshot mode
  - **Objective:** Implement TE-R7.
  - **Depends on:** TE-T1.
  - **Scope / files:** `web/src/temporal/SnapshotMode.tsx`
  - **Acceptance:**
    - (a) 42 rows, 5 flagged.
    - (b) FS-21 is shown.
    - (c) Each row opens its comparison, or FS-20 for a one-version document.
    - (d) Provenance scope is `NORTH_COVE_ASOF_2024_09_25`.
    - (e) Guided G4 output is unchanged.
  - **Tests:**
    - `tests/e2e/temporal-snapshot.spec.ts`
    - existing G4 tests
  - **Completion evidence:** test output.
  - _Requirements: TE-R7.1–7.3, V2-R1.1_
  - _Design: TE-D§5_

- [ ] TE-T6 Explorer hand-off and state restore
  - **Objective:** Open any temporal element in the explorer, and return to the same document and mode.
  - **Depends on:** TE-T4, NX-T9.
  - **Scope / files:** `web/src/temporal/*`, which calls `openInExplorer()`; temporal view state preserved in the shell.
  - **Acceptance:**
    - (a) A declaration, establishment, labeler, product or version opens the explorer focused on the stored path.
    - (b) History origin is "from Label versions".
    - (c) Back restores the selected document, the operation filter and the mode.
  - **Tests:** `tests/e2e/temporal-handoff.spec.ts`
  - **Completion evidence:** test output.
  - _Requirements: TE-R8.1–8.2, V2-R8.2_
  - _Design: TE-D§1, NX-D§1_

- [ ] TE-T7 V2.3 acceptance gate
  - **Objective:** Decide whether V2.3 passes, using the parent gate procedure.
  - **Depends on:** TE-T1–TE-T6.
  - **Prerequisites:** TE-T1–TE-T6 complete, with evidence; NX-T15 PASS.
  - **Scope / files:**
    - `docs/product-excellence/v2-gates.md` §V2.3
    - `docs/product-excellence/screenshots/v2/V2.3/`
    - `docs/product-excellence/v2-performance-report.md` §V2.3
  - **Checklist:**
    1. All 200 multi-version documents are reachable; the change filter gives 37 / 163.
    2. A one-version document shows FS-20.
    3. Separate published and effective lanes, with no clipped text at three widths.
    4. Property, declaration (manufacture and all operations) and product comparisons work, with textual "changed" badges.
    5. FS-10 appears exactly on earlier-only rows; the TE-R9.2 wording cases pass and fail as specified.
    6. Comparison provenance is `EXPLICIT_VERSION_PAIR` with both keys; the snapshot is `NORTH_COVE_ASOF_2024_09_25`.
    7. North Cove snapshot mode shows 42 rows, 5 not declaring, identical to G4.
    8. Explorer hand-off restores state on return.
    9. V2-R5.2 is measured for the TE routes.
    10. G1–G4 are unchanged.
    11. The store hash is unchanged.
  - **Commands:** as in V2-D§15 (build, lint, typecheck, `npm test`, `npm run test:e2e`, clean-clone).
  - **Archive:** demo states 9 and 10 at three viewports; the TE latency table.
  - **Store hash:** `cc2b8fb9…1d0c` before and after.
  - **Gate record:** `docs/product-excellence/v2-gates.md` §V2.3 (PASS/FAIL).
  - **Blocks:** a FAIL blocks IW-T1 and every later V2.4 task.
  - **Acceptance:** PASS only if every checklist item and every command passes, and the hash is unchanged.
  - **Tests:** full suites, through the commands above.
  - **Completion evidence:** gate record, screenshots, latency table.
  - _Requirements: TE-R1–TE-R9, V2-R9.3–9.6_
  - _Design: V2-D§15, TE-D§6_
