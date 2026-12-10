# Implementation Plan — Fault Line V2: Investigation Workspace and Evidence Brief (IW)

This plan covers two programme phases:
- **V2.4**: Part A, IW-T1–IW-T6. Entry gate: MC-T8 and TE-T7 passed.
- **V2.5**: Part B, IW-T7–IW-T10. Entry gate: IW-T6 passed, and the owner records "go" at V2-T5.0 (Q-07). Part B is **not authorised** at specification time.

Conventions are in the parent `tasks.md` §Conventions.

## Part A — Workspace (V2.4)
- [ ] IW-T1 Workspace schema, category mapping, store and persistence
  - **Objective:** Implement IW-D§1–§2: the schema, the categories, the store, the byte budget, and export and import.
  - **Depends on:** MC-T8, TE-T7.
  - **Scope / files:**
    - `shared/workspace.ts`: Zod schema reusing `Provenance`, plus `categoryFor`.
    - `web/src/workspace/store.ts`.
    - `web/src/workspace/persistence.ts`: the `localStorage` adapter, with the byte budget.
    - `web/src/workspace/io.ts`: JSON export and import.
  - **Acceptance:**
    - (a) IW-R1.1–1.3 and IW-R4.1–4.3 are met.
    - (b) An import round trip is lossless.
    - (c) An invalid file is rejected and no partial state remains.
    - (d) The `categoryFor` table tests pass, including: path, evidenceRow and comparison never yield `DIRECT_FACT`.
    - (e) The schema accepts multi-template provenance.
    - (f) The schema rejects a missing `requestedAt`, `ms`, `versionScope`, `registrationBasis` or `capturedAt`, and an `EXPLICIT_VERSION_PAIR` without `versionPair`.
  - **Tests:** `tests/workspace/schema.test.ts`, `tests/workspace/category.test.ts`, `tests/workspace/store.test.ts`.
  - **Completion evidence:** test output.
  - _Requirements: IW-R1.1–1.3, IW-R2.2, IW-R4.1–4.3, IW-R6.2_
  - _Design: IW-D§1, IW-D§2_

- [ ] IW-T2 Evidence capture points and tray
  - **Objective:** Implement IW-R2.1–2.3 and IW-R6.
  - **Depends on:** IW-T1, NX-T6, NX-T8, MC-T2, MC-T3, MC-T6, TE-T4, TE-T5.
  - **Scope / files:**
    - `web/src/workspace/{Tray,CaptureButton,CategoryBadge}.tsx`.
    - Capture buttons in the explorer inspector, the path panel, the concentration tabs and drawer, and the temporal comparison and snapshot views.
  - **Acceptance:**
    - (a) Capture works from every IW-D§3 point, with the category and subtype in that table.
    - (b) Each captured item holds the response provenance unchanged, plus `capturedAt`.
    - (c) An item with incomplete provenance is refused, and the message names the missing field.
    - (d) Category badges show text, icon and subtype.
    - (e) The tray is a 200 px panel at 1920×1080 and a drawer at 1280×720.
    - (f) Groups and connectors cannot be captured as stored elements.
  - **Tests:** `tests/e2e/workspace-capture.spec.ts` (real store).
  - **Completion evidence:** test output, and tray screenshots in `test-results/`.
  - _Requirements: IW-R2.1–2.3, IW-R6.1–6.2, NX-R3.7, MC-R9.3_
  - _Design: IW-D§2, IW-D§3_

- [ ] IW-T3 Re-verify
  - **Objective:** Implement IW-R2.4.
  - **Depends on:** IW-T2.
  - **Scope / files:** `web/src/workspace/reverify.ts`; the tray action.
  - **Acceptance:**
    - (a) Every item kind re-verifies as "unchanged" on the packaged store.
    - (b) The timing fields are excluded from the comparison.
    - (c) A different-store investigation disables re-verify and shows why.
  - **Tests:** `tests/e2e/workspace-reverify.spec.ts`.
  - **Completion evidence:** test output.
  - _Requirements: IW-R2.4, IW-R1.2_
  - _Design: IW-D§3_

- [ ] IW-T4 Notes and findings
  - **Objective:** Implement IW-R3.
  - **Depends on:** IW-T2.
  - **Scope / files:** `web/src/workspace/{Notes,Findings}.tsx`.
  - **Acceptance:**
    - (a) A finding cannot be saved without linked evidence.
    - (b) The default category is Interpretation; Unknown and Data limitation can be selected.
    - (c) The length limits are enforced.
    - (d) No text is generated automatically anywhere in the feature.
  - **Tests:** `tests/e2e/workspace-findings.spec.ts`.
  - **Completion evidence:** test output.
  - _Requirements: IW-R3.1–3.4_
  - _Design: IW-D§2_

- [ ] IW-T5 URL state and resumable history
  - **Objective:** Implement IW-R5 and fix F-20.
  - **Depends on:** NX-T1, NX-T10, IW-T1.
  - **Scope / files:** `web/src/app/route.ts`; the explorer state sync; the history list stored in the investigation.
  - **Acceptance:**
    - (a) A deep link restores focus, layout, selection, filters and path by re-running queries.
    - (b) Invalid params are ignored and a notice is shown.
    - (c) The URL contains no graph data.
    - (d) A resumed investigation replays its history from the stored actions and keys.
  - **Tests:** `tests/explore/route.test.ts`, `tests/e2e/deeplink.spec.ts`.
  - **Completion evidence:** test output.
  - _Requirements: IW-R5.1–5.2_
  - _Design: IW-D§4_

- [ ] IW-T6 V2.4 acceptance gate
  - **Objective:** Decide whether V2.4 passes, following the parent gate procedure.
  - **Depends on:** IW-T1–IW-T5.
  - **Prerequisites:** IW-T1–IW-T5 are complete with evidence; MC-T8 and TE-T7 are PASS.
  - **Scope / files:** `docs/product-excellence/v2-gates.md` §V2.4; `docs/product-excellence/screenshots/v2/V2.4/`.
  - **Checklist:**
    1. Capture works from every point, with the category and subtype per V2-D§14. No path, evidence row or comparison is `DIRECT_FACT`.
    2. Captured provenance is identical to the response provenance, and `capturedAt` is separate.
    3. Incomplete provenance is refused.
    4. Re-verify reports "unchanged" for every kind.
    5. A finding without evidence cannot be saved, and no text is generated automatically.
    6. Export → clear → import round trip works, and the different-store warning appears.
    7. The Playwright request log shows no workspace content in any network request.
    8. A deep link restores state.
    9. G1–G4 are unchanged.
    10. The store hash is unchanged.
  - **Commands:** as in V2-D§15: build, lint, typecheck, `npm test`, `npm run test:e2e`, clean clone.
  - **Archive:** demo state 11 (evidence tray) at three viewports.
  - **Store hash:** `cc2b8fb9…1d0c` before and after.
  - **Gate record:** `docs/product-excellence/v2-gates.md` §V2.4, recorded as PASS or FAIL.
  - **Blocks:** a FAIL blocks V2-T5.0, every Part B task and V2-T6.1.
  - **Acceptance:** PASS only if every checklist item and every command passes and the hash is unchanged.
  - **Tests:** the full suites run by the commands, plus the request-log check.
  - **Completion evidence:** the gate record, the screenshots and the request log.
  - _Requirements: IW-R1–IW-R6, V2-R4.4, V2-R9.3–9.6_
  - _Design: V2-D§15, IW-D§6_

## Part B — Evidence Brief (V2.5, gated)
- [ ] IW-T7 Escaper and brief renderer
  - **Objective:** Implement IW-R7, IW-R8.1 and IW-R11.
  - **Depends on:** V2-T5.0, which must record "go".
  - **Scope / files:** `web/src/brief/{escape,render}.ts`; `web/src/brief/brief.css`.
  - **Acceptance:**
    - (a) The section order follows IW-R7.1, with separate sections for direct facts, the three derived subtypes, and external-source facts.
    - (b) FS-22 appears, with the limitation statements rendered by constant.
    - (c) The output contains no `<script>`.
    - (d) The injection tests pass.
    - (e) Captions follow IW-R11.2.
  - **Tests:** `tests/brief/render.test.ts`, `tests/brief/escape.test.ts`.
  - **Completion evidence:** test output, and a sample brief in `test-results/`.
  - _Requirements: IW-R7.1–7.3, IW-R8.1, IW-R11.1–11.2_
  - _Design: IW-D§5_

- [ ] IW-T8 Provenance appendix and reference checks
  - **Objective:** Implement IW-R9.
  - **Depends on:** IW-T7.
  - **Scope / files:** `web/src/brief/appendix.ts`.
  - **Acceptance:**
    - (a) Every `[E#]` resolves.
    - (b) Each appendix entry lists all IW-R9.1 fields, including every template of a multi-template provenance, `requestedAt`, `ms` and `capturedAt`.
    - (c) An unresolvable finding blocks generation and is listed.
  - **Tests:** `tests/brief/references.test.ts`.
  - **Completion evidence:** test output.
  - _Requirements: IW-R9.1–9.2_
  - _Design: IW-D§5_

- [ ] IW-T9 Download, print and wording check
  - **Objective:** Implement IW-R8 and IW-R10.
  - **Depends on:** IW-T8.
  - **Scope / files:** `web/src/brief/{BriefPreview,download}.tsx`.
  - **Acceptance:**
    - (a) The download is self-contained. The only external URLs are DailyMed citation links, shown as text and links.
    - (b) Print preview breaks between sections, with A4 and Letter styles.
    - (c) Analyst text is shown verbatim and marked; a banned term in it triggers a warning but does not block.
    - (d) The system text passes the V2-R2.1 wording test.
  - **Tests:** `tests/e2e/brief.spec.ts`; `tests/grounding/wording-v2.test.ts` (brief cases).
  - **Completion evidence:** test output, and the downloaded sample.
  - _Requirements: IW-R8.1–8.2, IW-R10.1–10.2_
  - _Design: IW-D§5_

- [ ] IW-T10 V2.5 acceptance gate
  - **Objective:** Decide whether V2.5 passes.
  - **Depends on:** IW-T7–IW-T9.
  - **Prerequisites:** IW-T7–IW-T9 are complete; V2-T5.0 recorded "go".
  - **Scope / files:** `docs/product-excellence/v2-gates.md` §V2.5; `docs/product-excellence/screenshots/v2/V2.5/`.
  - **Checklist:**
    1. Section order and the category sections follow IW-R7.1.
    2. FS-22 and the limitation statements are rendered by constant.
    3. Every reference resolves, and the appendix lists the full provenance.
    4. The brief contains no script and no external resources apart from citation links.
    5. Analyst text is verbatim, with warnings.
    6. The wording test passes.
    7. G1–G4 are unchanged.
    8. The store hash is unchanged.
  - **Commands:** as in V2-D§15.
  - **Archive:** a brief preview screenshot at three viewports and one downloaded sample brief.
  - **Store hash:** `cc2b8fb9…1d0c` before and after.
  - **Gate record:** `docs/product-excellence/v2-gates.md` §V2.5, recorded as PASS or FAIL.
  - **Blocks:** a FAIL keeps Part B disabled. V2-T6.1 may proceed with Part B recorded as deferred.
  - **Acceptance:** PASS only if every checklist item and every command passes and the hash is unchanged.
  - **Tests:** the full suites run by the commands.
  - **Completion evidence:** the gate record and the archived sample.
  - _Requirements: IW-R7–IW-R12, V2-R9.3–9.6_
  - _Design: V2-D§15, IW-D§6_
