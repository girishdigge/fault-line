# Implementation Plan — Fault Line V2 (programme)

## Conventions
- **Source of truth.** This plan and the child plans:
  - #[[file:../fault-line-v2-design-system/tasks.md]]
  - #[[file:../fault-line-v2-network-explorer/tasks.md]]
  - #[[file:../fault-line-v2-concentration/tasks.md]]
  - #[[file:../fault-line-v2-temporal-evidence/tasks.md]]
  - #[[file:../fault-line-v2-investigation-workspace/tasks.md]]
  
  The canonical location is `.kiro/specs/` in the `fault-line` repository (D-19).
- **Authorisation.** No task starts until the owner makes a separate V2.0 start decision. Approval of these specifications does not authorise implementation.
- **Where code goes.** The repository root. `research/fault-line-v2/` is read-only evidence.
- **Executable task format.** Every executable task states:
  - Objective;
  - Depends on;
  - Scope / files;
  - Acceptance;
  - Tests (or the reason there are none);
  - Completion evidence;
  - `_Requirements_`;
  - `_Design_`.
- **Gate task format.** A gate task additionally states:
  - Prerequisites;
  - Checklist;
  - Commands;
  - Archive;
  - Store hash;
  - Gate record;
  - Blocks.
- **Definition of done** for every executable task:
  1. The task's tests pass.
  2. `npm run build`, `npm test`, `npm run test:e2e`, `npm run lint` and `npm run typecheck` are green. Before V2-T0.4 lands, run `npm run test:e2e` with the screenshot-protection procedure in V2-D§15 step 4.
  3. G1–G4 tests are unchanged and green.
  4. The store SHA-256 is `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` before and after.
  5. No live model call, AI spend, `.env` read or `scripts/smoke-luna.mjs` run.
  6. No commit, tag or push by an agent. The owner commits after review (Q-10).
  7. No dependency is added without explicit owner approval and a decision-log entry (V2-R1.6).
  8. The referenced acceptance criteria are met and the completion evidence is recorded.
- **Gate outcomes.** Gate tasks must PASS before the next phase starts. A FAIL creates fix tasks in the same phase.
- **Inventory lines.** The phase sections below list child task ranges as plain bullets. They are references, not additional tasks.

## Ordering rationale
1. **Foundation first** (contracts, provenance, fixed statements, design tokens), so that every feature builds on stable primitives.
2. **Network Explorer next**, because MC, TE and IW all hand off to it.
3. **MC and TE after V2.1.** They are independent of each other: both depend only on the V2.1 gate. The default order is MC (V2.2), then TE (V2.3). They may run in parallel (D-18).
4. **CSV export stays in V2.2.** MC-T7 depends on MC tasks only.
5. **Workspace (V2.4)** needs both the MC and TE gates. Evidence-tray capture of aggregates, paths and comparisons is IW-T2.
6. **Brief (V2.5)** needs the V2.4 gate and an owner "go" (V2-T5.0).
7. **Hardening (V2.6)** comes last.
8. **Graph-grammar tasks** DS-T5–DS-T9 run inside V2.1, because DS-T5 and DS-T7 depend on the NX state model (NX-T1).

## Dependency map
Edges point from prerequisite to dependant. Phases: V2.0 = V2-T0.*, DS-T1–T4. V2.1 = NX-*, DS-T5–T9. V2.2 = MC-*. V2.3 = TE-*. V2.4 = IW-T1–T6. V2.5 = V2-T5.0, IW-T7–T10. V2.6 = V2-T6.*.

```mermaid
graph LR
  T01[V2-T0.1] --> T02[V2-T0.2] & T03[V2-T0.3] & T04[V2-T0.4] & DS1[DS-T1]
  DS1 --> DS2[DS-T2] --> DS3[DS-T3] --> DS4[DS-T4]
  T02 & T03 & T04 & DS4 --> G0{{V2-T0.5 gate}}
  G0 --> NX1[NX-T1] & NX2[NX-T2]
  NX2 --> NX3[NX-T3]
  DS1 & NX1 --> DS5[DS-T5] --> DS6[DS-T6]
  DS5 & NX1 --> DS7[DS-T7]
  DS2 --> DS8[DS-T8]
  DS3 --> DS9[DS-T9]
  NX1 & NX3 & DS5 & DS6 --> NX4[NX-T4]
  NX4 --> NX5[NX-T5] & NX6[NX-T6] & NX10[NX-T10] & NX11[NX-T11] & NX12[NX-T12]
  NX4 & DS7 & DS9 --> NX7[NX-T7]
  NX4 & NX6 --> NX8[NX-T8] --> NX9[NX-T9]
  NX6 --> NX13[NX-T13]
  NX4 & DS8 --> NX14[NX-T14]
  NX5 & NX7 & NX9 & NX10 & NX11 & NX12 & NX13 & NX14 & DS8 --> G1{{NX-T15 gate}}
  G1 --> MC1[MC-T1] --> MC2[MC-T2] --> MC3[MC-T3]
  NX9 --> MC3
  MC1 --> MC4[MC-T4] & MC5[MC-T5] & MC6[MC-T6]
  MC2 & MC4 & MC5 & MC6 --> MC7[MC-T7 CSV]
  MC3 & MC7 --> G2{{MC-T8 gate}}
  G1 --> TE1[TE-T1] --> TE2[TE-T2] & TE3[TE-T3] & TE5[TE-T5]
  TE3 --> TE4[TE-T4] --> TE6[TE-T6]
  TE2 & TE5 & TE6 --> G3{{TE-T7 gate}}
  G2 & G3 --> IW1[IW-T1] --> IW2[IW-T2 tray capture] --> IW3[IW-T3] & IW4[IW-T4]
  IW1 --> IW5[IW-T5]
  IW3 & IW4 & IW5 --> G4{{IW-T6 gate}}
  G4 --> D5{V2-T5.0 go/no-go}
  D5 -- go --> IW7[IW-T7] --> IW8[IW-T8] --> IW9[IW-T9] --> G5{{IW-T10 gate}}
  D5 --> H1[V2-T6.1]
  G5 -. if go .-> H1
  H1 --> H2[V2-T6.2] & H3[V2-T6.3] & H4[V2-T6.4]
  H2 --> H5[V2-T6.5] --> H6[V2-T6.6]
  H3 & H4 --> H7[V2-T6.7]
  H2 & H5 & H6 & H7 --> G6{{V2-T6.8 release gate}}
```
The full dependency lists are in each task's **Depends on** field. This map is a summary. The correction report records the acyclicity and phase-order validation.

## Phase V2.0 — Foundation and design system
- [x] V2-T0.1 Baseline re-verification
  - **Objective:** Re-record the baseline before any code change.
  - **Depends on:** none. Requires the owner's V2.0 start decision.
  - **Scope / files:** `docs/product-excellence/v2-gates.md` (new), section §V2.0-start. No source change.
  - **Acceptance:** recorded, with command output:
    - (a) branch, HEAD and `git status --short`;
    - (b) `sha256sum data/faultline.rl` = `cc2b8fb9…1d0c`;
    - (c) build, lint, typecheck, `npm test` and `npm run test:e2e` pass with counts (expected baseline: Vitest 387, Playwright 115, or the counts at the then-current HEAD, with any drift explained);
    - (d) `bash scripts/clean-clone-test.sh --worktree` passes;
    - (e) the screenshot-protection procedure (V2-D§15 step 4) was applied, and any restored files are listed.
  - **Tests:** none new. This is a verification task, and its tests are the existing suites.
  - **Completion evidence:** the §V2.0-start section of `v2-gates.md`.
  - _Requirements: V2-R1.1, V2-R1.4, V2-R9.3–9.5, V2-R9.7_
  - _Design: V2-D§15_

- [x] V2-T0.2 Shared provenance DTO, version scope, error model and hash-scoped cache
  - **Objective:** Create the shared contracts, and add full provenance to the vNext responses without breaking their tests.
  - **Depends on:** V2-T0.1.
  - **Scope / files:**
    - `shared/explore/{core,provenance}.ts`, with `shared/explore.ts` re-exporting for compatibility;
    - `server/explore/provenance.ts` (new);
    - `server/explore/cache.ts` (new);
    - `server/explore/routes.ts` (error mapping, strict schemas);
    - `server/explore/service.ts` (attach provenance).
  - **Acceptance:**
    - (a) Every `/api/explore/*` response carries `Provenance` with route, template(s), params, requestedAt, ms, storeSha256, versionScope, registrationBasis and grains.
    - (b) Scopes on the existing vNext routes, per V2-D§6:
      - `search`, `expand` and `path`: `ALL_STORED_VERSIONS`;
      - `concentration` and `site`: `CURRENT`;
      - `temporal/documents`: `ALL_STORED_VERSIONS`;
      - `temporal`: `EXPLICIT_VERSION_PAIR`, with both keys;
      - `node`: `NOT_APPLICABLE`.
    - (c) A timeout injected through the executor maps to 503 `QUERY_TIMEOUT`.
    - (d) Cache keys include storeSha256. The same template and params under two hashes give two keys, with no collision.
    - (e) Strict schemas reject unknown parameters on every explore route.
    - (f) Existing vNext tests pass.
    - (g) `registrationBasis` is computed by `registrationBasisFor()` from the returned content (V2-D§6 rule), never set per route by hand:
      - unit: relationship types without `REGISTERED_BY` and no registrant status → `NOT_INCLUDED`; any `REGISTERED_BY` type → `DECRS_2026_12_04`; registrant status present → `DECRS_2026_12_04`; empty or failed input → `NOT_INCLUDED`;
      - real store, vNext routes: `search?q=059140764` → `NOT_INCLUDED` (vNext search returns nodes without relationship previews); `expand?id=n898&rels=REGISTERED_BY&dir=out` → `DECRS_2026_12_04`; `expand?id=n898&rels=AT&limit=5` → `DECRS_2026_12_04`, because its returned `degree` summary contains a `REGISTERED_BY` row even though no `REGISTERED_BY` edge is returned; `expand?id=n7431` (a product: edges and degree contain no `REGISTERED_BY`) → `NOT_INCLUDED`; `path?from=n871&to=n1159` (two `REGISTERED_BY` steps) → `DECRS_2026_12_04`; `concentration` (rows carry the current registrant) → `DECRS_2026_12_04`; `site?id=n898` (no registrant returned) → `NOT_INCLUDED`; `temporal/documents`, `temporal` and `node/n898` → `NOT_INCLUDED`.
  - **Tests:** `tests/backend/provenance.test.ts` (including the `registrationBasisFor` unit cases), `tests/backend/explore-errors.test.ts`, `tests/backend/cache.test.ts`; existing `tests/backend/explore.test.ts`.
  - **Completion evidence:** test output, and a sample response JSON per route in `test-results/`.
  - _Requirements: V2-R2.2, V2-R2.8, V2-R2.14, V2-R3.1–3.8_
  - _Design: V2-D§5, V2-D§6, V2-D§7, V2-D§8_

- [x] V2-T0.3 Fixed-statement catalogue and exact-allowlist wording test
  - **Objective:** Define the V2-D§13 catalogue in code, replace paraphrased vNext caveats with catalogue constants, and add the wording test.
  - **Depends on:** V2-T0.1.
  - **Scope / files:**
    - `shared/explore/statements.ts` (new: `EXPLORE_NOTES` FS-10…FS-30);
    - inline caveat strings in `server/explore/service.ts` and `web/src/explore/*.tsx`, replaced by constants;
    - `tests/grounding/wording-v2.test.ts` (new);
    - `tests/e2e/wording-v2.spec.ts` (new; a rendered-text scan of the V2 surfaces on the real store).
    - `shared/semantics.ts` existing constants are **unchanged**.
  - **Acceptance:**
    - (a) The catalogue values equal the V2-D§13 table byte for byte.
    - (b) The allowlist is exactly the values of FS-01, 02, 03, 05, 10, 11, 12 and 22, and the test asserts that it has 8 entries.
    - (c) For each allowlisted statement, the V2-D§13 cases 1–5 behave as specified: the exact statement passes; appended, altered, case-changed and affirmative variants fail.
    - (d) The TE-R9.2 word list is applied to the Temporal surface.
    - (e) The rendered V2 surfaces pass.
    - (f) Guided is out of scope, and its tests are unchanged.
  - **Tests:** the two new test files.
  - **Completion evidence:** test output, and the list of replaced vNext strings.
  - _Requirements: V2-R2.1, V2-R2.15, V2-R9.8, TE-R9.2_
  - _Design: V2-D§13_

- [x] V2-T0.4 vNext hygiene fixes (F-03, F-13, F-19)
  - **Objective:** Fix three baseline defects that do not depend on V2 design.
  - **Depends on:** V2-T0.1.
  - **Scope / files:**
    - `web/src/explore/ExploreCanvas.tsx` (F-13: border shorthand conflict);
    - `tests/e2e/explorer.spec.ts` (F-19: write screenshots to `test-results/explorer/`, not `docs/`);
    - `server/explore/service.ts` and `server/explore/templates.ts` (F-03: site-detail labeler total from a count template).
  - **Acceptance:**
    - (a) The e2e log has no `console.error` lines from explore components.
    - (b) After `npm run test:e2e`, `git status --short docs/product-excellence/screenshots/` is empty.
    - (c) `GET /api/explore/site?id=n898&limit=1` returns `totalLabelers = 2` and `truncated = true`.
  - **Tests:** an added assertion in `tests/backend/explore.test.ts`; the e2e run with a `git status` check.
  - **Completion evidence:** test output, and the `git status` output after e2e.
  - _Requirements: V2-R3.3, V2-R9.7_
  - _Design: V2-D§4, V2-D§15_

- Child inventory, V2.0: DS-T1–DS-T4 (design-system plan).

- [ ] V2-T0.5 V2.0 acceptance gate
  - **Objective:** Decide whether V2.0 passes.
  - **Depends on:** V2-T0.1–V2-T0.4, DS-T1–DS-T4.
  - **Prerequisites:** every dependency is complete, with its evidence recorded.
  - **Scope / files:** `docs/product-excellence/v2-gates.md` §V2.0; `docs/product-excellence/screenshots/v2/V2.0/`.
  - **Checklist:**
    1. Every explore response carries full provenance, with the scopes of V2-T0.2 (b) and the registration bases of V2-T0.2 (g).
    2. The cache-key collision test passes.
    3. The wording test passes, with an allowlist of exactly 8 entries.
    4. The e2e run leaves the archived screenshots unchanged (F-19 fixed).
    5. No console errors from explore components (F-13).
    6. The site-detail total comes from the count (F-03).
    7. The contrast test passes, and there is no horizontal scroll at the three viewports.
    8. The Guided re-theme leaves every Guided test unchanged and passing. G1 has 11/13/4; G2 and G4 figures are unchanged.
    9. No dependency changes (`package.json` files unchanged).
    10. The store hash is unchanged.
  - **Commands:** as in V2-D§15 (build, lint, typecheck, `npm test`, `npm run test:e2e`, clean-clone).
  - **Archive:** Guided G1–G4 and the shell at 1280×720, 1440×900 and 1920×1080, to `docs/product-excellence/screenshots/v2/V2.0/`. This is the explicit gate update of archived screenshots (V2-R1.8).
  - **Store hash:** `cc2b8fb9…1d0c` before and after.
  - **Gate record:** `docs/product-excellence/v2-gates.md` §V2.0 (PASS or FAIL).
  - **Blocks:** a FAIL blocks NX-T1, NX-T2 and every V2.1 task.
  - **Acceptance:** PASS only if every checklist item and every command passes and the hash is unchanged.
  - **Tests:** the full suites, run by the commands above.
  - **Completion evidence:** the gate record and archived screenshots.
  - _Requirements: V2-R1.1–1.8, DS-R1–DS-R4, V2-R9.3–9.6_
  - _Design: V2-D§15_

## Phase V2.1 — Graph engine and Network Explorer
- Child inventory, V2.1: DS-T5–DS-T9 (design-system plan); NX-T1–NX-T14 (network-explorer plan); gate NX-T15.

## Phase V2.2 — Manufacturing Concentration Intelligence (includes CSV export)
- Child inventory, V2.2: MC-T1–MC-T7 (concentration plan); gate MC-T8.

## Phase V2.3 — Temporal Evidence Intelligence
- Child inventory, V2.3: TE-T1–TE-T6 (temporal plan); gate TE-T7.

## Phase V2.4 — Investigation Workspace (includes evidence-tray capture)
- Child inventory, V2.4: IW-T1–IW-T5 (workspace plan, Part A); gate IW-T6.

## Phase V2.5 — Evidence Brief Builder (gated, not authorised)
- [ ] V2-T5.0 Brief go/no-go decision
  - **Objective:** Record the owner's explicit decision on building the Evidence Brief (Q-07).
  - **Depends on:** IW-T6.
  - **Prerequisites:** IW-T6 is PASS.
  - **Scope / files:** `docs/product-excellence/v2-decision-log.md` (Q-07 entry); `docs/product-excellence/v2-gates.md` §V2.5-decision.
  - **Checklist:**
    1. The V2.4 gate record has been reviewed by the owner.
    2. The decision is recorded as "go" or "no-go/defer", with date and reason.
    3. If no-go: IW-T7–IW-T10 are marked deferred.
  - **Commands:** none. This is a decision task.
  - **Archive:** none.
  - **Store hash:** not applicable, because no code changes.
  - **Gate record:** `v2-gates.md` §V2.5-decision.
  - **Blocks:** IW-T7–IW-T10 cannot start without "go". V2-T6.1 may start after either outcome.
  - **Acceptance:** an explicit owner decision is recorded. An agent may not record "go" on the owner's behalf.
  - **Tests:** none. This is a manual decision, so it has no automated test.
  - **Completion evidence:** the decision-log entry.
  - _Requirements: IW-R12.1_
  - _Design: IW-D§5, V2-D§15_
- Child inventory, V2.5: IW-T7–IW-T9 (workspace plan, Part B); gate IW-T10.

## Phase V2.6 — Product validation and hardening
- [ ] V2-T6.1 Full regression and clean clone
  - **Objective:** Prove that the whole product is green and the store unchanged.
  - **Depends on:** IW-T6, V2-T5.0; also IW-T10 when V2-T5.0 recorded "go".
  - **Scope / files:** `docs/product-excellence/v2-gates.md` §V2.6-regression. No source change.
  - **Acceptance:**
    - (a) All five commands and `bash scripts/clean-clone-test.sh --worktree` pass, with test counts recorded and not lower than the previous gate.
    - (b) G1–G4 figures are unchanged.
    - (c) The store hash is unchanged.
    - (d) The archived screenshot folder is unchanged by the test run.
  - **Tests:** the full existing suites. This task runs them; it adds none.
  - **Completion evidence:** the regression section, with command output.
  - _Requirements: V2-R1.1, V2-R9.3–9.5, V2-R9.7_
  - _Design: V2-D§15_

- [ ] V2-T6.2 Visual acceptance review
  - **Objective:** Check the demo states at the three viewports against the visual checklist.
  - **Depends on:** V2-T6.1.
  - **Scope / files:**
    - `tests/e2e/visual-acceptance.spec.ts` (new; writes to `test-results/visual/`);
    - `docs/product-excellence/v2-visual-review.md` (new).
  - **Acceptance:** for each demo state in the acceptance strategy §4, at each viewport:
    - (a) card text ≥ 9 px on screen (computed font size × zoom);
    - (b) no overlapping node-label bounding boxes;
    - (c) the selection is visible;
    - (d) the legend matches the visible types;
    - (e) no text is clipped;
    - (f) no horizontal scroll;
    - (g) the required fixed statements are visible.
    
    Defects are fixed or recorded as open findings.
  - **Tests:** `tests/e2e/visual-acceptance.spec.ts`.
  - **Completion evidence:** the review document and the screenshots in `test-results/visual/`. They are archived only by V2-T6.8.
  - _Requirements: V2-R7.1–7.2, V2-R9.6, DS-R2.3_
  - _Design: DS-D§10, V2-D§15_

- [ ] V2-T6.3 Performance report
  - **Objective:** Measure every V2-R5 budget against the real build.
  - **Depends on:** V2-T6.1.
  - **Scope / files:**
    - `tests/perf/*.perf.ts` (new);
    - `playwright.perf.config.ts` (new; uses the existing Playwright, so no new dependency);
    - `docs/product-excellence/v2-performance-report.md`.
  - **Acceptance:**
    - (a) Each V2-R5.1–5.7 item is measured and recorded as pass or fail, with the median and p95.
    - (b) The measurement environment is recorded (hardware, GPU or software rendering).
    - (c) Q-04 stays open unless measurements were made on the selected demo machine.
  - **Tests:** the perf specs. They report rather than assert in CI, and are not part of `npm run test:e2e`.
  - **Completion evidence:** the performance report.
  - _Requirements: V2-R5.1–5.7_
  - _Design: V2-D§9_

- [ ] V2-T6.4 Accessibility audit
  - **Objective:** Run a keyboard and accessibility audit without new dependencies (Q-09).
  - **Depends on:** V2-T6.1.
  - **Scope / files:** `tests/e2e/a11y-v2.spec.ts` (new); `docs/product-excellence/v2-accessibility-audit.md` (new).
  - **Acceptance:**
    - (a) The ten walkthrough tasks in acceptance strategy §5 are completed by keyboard only, scripted where possible.
    - (b) Every interactive control is in tab order.
    - (c) Focus rings have ≥ 3:1 contrast.
    - (d) Under reduced motion, all durations are 0.
    - (e) aria-live announcements are present.
    - (f) The List view matches the canvas.
    - (g) No axe-core or other dependency is added.
  - **Tests:** `tests/e2e/a11y-v2.spec.ts`.
  - **Completion evidence:** the audit document.
  - _Requirements: V2-R6.1–6.5_
  - _Design: DS-D§9, NX-D§11_

- [ ] V2-T6.5 Internal first-time-user walkthrough
  - **Objective:** Run the ten-task script (acceptance strategy §5) with a person unfamiliar with the implementation, or record that none was available.
  - **Depends on:** V2-T6.2.
  - **Scope / files:** `docs/product-excellence/v2-walkthrough.md` (new).
  - **Acceptance:**
    - (a) For each task, record completion, time, help requests, wrong statements and where the person got lost.
    - (b) The document states that this is **not** practitioner validation.
  - **Tests:** none. Human observation cannot be automated.
  - **Completion evidence:** the walkthrough record.
  - _Requirements: V2-R7.3_
  - _Design: V2-D§11_

- [ ] V2-T6.6 Practitioner validation protocol (preparation only)
  - **Objective:** Prepare the session materials. Running sessions is outside this plan (Q-01).
  - **Depends on:** V2-T6.5.
  - **Scope / files:** `docs/product-excellence/v2-practitioner-protocol.md` (new), reusing `docs/submission/stage7-reviewer-validation-protocol.md`.
  - **Acceptance:** the document contains the session guide, consent text, task script, data-capture sheet and the explicit statement "No practitioner sessions have been run".
  - **Tests:** none. This is a documentation task.
  - **Completion evidence:** the protocol document.
  - _Requirements: V2-R7.3_
  - _Design: V2-D§11_

- [ ] V2-T6.7 Documentation update
  - **Objective:** Bring the repository documentation in line with V2.
  - **Depends on:** V2-T6.3, V2-T6.4.
  - **Scope / files:**
    - `docs/architecture.md`, `docs/limitations.md`, `docs/evidence-model.md`;
    - `docs/product-excellence/v2-implementation-report.md` (new);
    - `docs/product-excellence/v2-decision-log.md`.
  - **Acceptance:**
    - (a) The documents describe the V2 explorer, budgets, version scopes, registrant states, the six categories and the limits.
    - (b) `tests/repo/docs.test.ts` passes: no absolute paths, MCP command present.
    - (c) Every implemented decision is `Accepted`. Open items remain `Deferred/Open`.
  - **Tests:** `tests/repo/docs.test.ts`.
  - **Completion evidence:** test output and the updated documents.
  - _Requirements: V2-R10.1–10.3_
  - _Design: V2-D§1_

- [ ] V2-T6.8 V2.6 release gate
  - **Objective:** Make the final readiness decision for owner review.
  - **Depends on:** V2-T6.2, V2-T6.5, V2-T6.6, V2-T6.7.
  - **Prerequisites:** all earlier gates are PASS (V2.5 PASS or recorded as deferred), and V2-T6.1–V2-T6.7 are complete.
  - **Scope / files:** `docs/product-excellence/v2-gates.md` §V2.6; `docs/product-excellence/screenshots/v2/V2.6/`.
  - **Checklist:**
    1. Every item of the definition of done (acceptance strategy §1) is met, with its evidence.
    2. All gates are PASS, or V2.5 is deferred.
    3. The visual review has no open blocking defect.
    4. The performance report records every budget.
    5. The accessibility audit has no open blocking finding.
    6. The walkthrough is recorded and not described as validation.
    7. The decision log is consistent.
    8. G1–G4 are unchanged.
    9. The store hash is unchanged.
  - **Commands:** as in V2-D§15.
  - **Archive:** the V2-T6.2 screenshots are copied to `docs/product-excellence/screenshots/v2/V2.6/`.
  - **Store hash:** `cc2b8fb9…1d0c` before and after.
  - **Gate record:** `docs/product-excellence/v2-gates.md` §V2.6 (PASS or FAIL), with a list of open findings.
  - **Blocks:** release and submission decisions, which are owner-only.
  - **Acceptance:** PASS only if every checklist item and every command passes and the hash is unchanged.
  - **Tests:** the full suites, run by the commands above.
  - **Completion evidence:** the gate record.
  - _Requirements: V2-R1–V2-R11_
  - _Design: V2-D§15_

## Outside this plan
These run only on the owner's instruction, after V2.6:
- live AI validation;
- practitioner sessions;
- the internal mock-judging review (94–96+ target);
- the Dagre runtime adoption (D-05);
- target-hardware measurement (Q-04);
- any commit.
