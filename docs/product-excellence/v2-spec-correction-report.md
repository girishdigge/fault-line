# Fault Line V2: specification precision correction report

- **Date:** 2026-12-10.
- **Scope:** specification and product-documentation correction only.
- **Not changed:** application code, tests, packages, dependencies, the packaged store and the research archive.
- **Not done:** no full application test suite was run, no e2e run (see §7), and nothing was committed.

## 1. Baseline (re-checked before editing)
| Item | Before | After |
|---|---|---|
| Branch | `main` | `main` |
| HEAD | `bbd7c81e17a78c3aaf9a654e238352ca9baca4bd` ("v2 research"; adds the five v2 product docs on top of `b46b158`) | unchanged (no commit) |
| `git status --short` | clean | `M` on the five `docs/product-excellence/v2-*.md` files; `??` `.kiro/specs/` (the six moved spec folders) and this report |
| `data/faultline.rl` SHA-256 | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` (2,969,600 bytes) | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |

**Historical baseline.** HEAD `b46b158`: Vitest 387 and Playwright 115 tests passed, and build, lint and typecheck passed. These suites were not re-run in this pass. The only tests run were the repository and store-hash Vitest files: `tests/repo/*` and `tests/data/store-hash.test.ts`, 3 files and 22 tests, all passed.

**Read-only data probes** (used for P0-04 and P1-02) opened the store with `{ readOnly: true }`. The hash was unchanged afterwards.

## 2. Specification location (Q-02, D-19)
1. **Before the move:** SHA-256 recorded for the 18 spec files in the six workspace-level folders.
2. **Move:** the six folders were moved (not copied) to the repository's `.kiro/specs/`:
   - `fault-line-v2`
   - `-design-system`
   - `-network-explorer`
   - `-concentration`
   - `-temporal-evidence`
   - `-investigation-workspace`
3. **Links:** relative symlinks were created at the workspace level, `../.kiro/specs/<folder>` → `../../fault-line/.kiro/specs/<folder>`. Each target was computed with `os.path.relpath`.
4. **Verification:**
   - `readlink -f` of all six workspace paths resolves to the repository folders.
   - All 18 checksums were identical after the move and before any edit (`diff` of the two checksum lists: identical).
   - The files were then edited in place at the canonical location.
5. **Untouched:** `fault-line-workbench` (workspace level), `.kiro/settings` and the MCP configuration.
6. **One editable copy:** the validator found no V2 spec file outside the repository's `.kiro/specs/` other than the six symlinked paths.
7. **Kiro UI discovery: not verified.** This session cannot open the Kiro spec UI.
   - **Owner check:** with the parent directory open, confirm that the six V2 specs appear and open.
   - **If they do not:** open `fault-line/` as the Kiro workspace root for V2 work. Do **not** create a second copy.
   - The repository copy stays canonical in either case. This is recorded as a verification item, not a specification blocker.
8. **References updated:** all V2 spec and product-doc references now point to the repository-canonical `.kiro/specs/`, with repository-relative paths. The research archive still says "workspace root" in files 00, 12 and 13. That archive is read-only, and this report and the decision log supersede it.

## 3. P0 corrections
| ID | Resolution | Files and IDs changed |
|---|---|---|
| **P0-01** Temporal wording conflict | One fixed caveat, **FS-10** `EXPLORE_NOTES.temporalDeclarationAbsence`: "A declaration absent from the later stored version is not declared in that version. The data does not say why, and this absence does not show that production stopped or moved." It is defined once in the V2-D§13 catalogue, and TE-R5.4 references it. TE-R9.2 now bans **affirmative** use of stopped/discontinued/moved/transferred/replaced. The only exception is the exact, complete FS-10 text block, which is on the exact-string allowlist. Tests are specified: the exact statement passes; appended, altered, case-changed and affirmative variants fail | TE-R5.4, TE-R9.2, TE-D§2, TE-D§3, TE-D§5, TE-D§6; V2-R2.1, V2-R9.8, V2-D§13; TE-T1, TE-T4, TE-T7, V2-T0.3 |
| **P0-02** V2.2 → V2.4 dependency | MC-T7 is now CSV export only. It depends on MC-T2, MC-T4, MC-T5 and MC-T6, with no IW dependency. The tray obligation was removed from MC-R9.3, which now requires complete provenance plus the `DERIVED_GRAPH_RESULT`/`AGGREGATE` category on every concentration response, so that V2.4 can capture later. Tray capture is IW-T2 (V2.4). The dependency map and acceptance checklist are updated (CSV in §3.2; tray in §3.4) | MC-R9.1–9.3, MC-D§5, MC-T7; parent dependency map and ordering rationale; acceptance §3.2/§3.4 |
| **P0-03** Evidence categories | There are still six top-level categories. Category 2 is now **Derived graph result** (`DERIVED_GRAPH_RESULT`), with subtypes `PATH`, `AGGREGATE` and `COMPARISON`. The mapping table (V2-D§14) covers node, edge, path, evidence row, aggregate, comparison, finding and fixed system statement. Stored Shortage/Event nodes and the FOR_PACKAGE/AFFECTED relationships are `EXTERNAL_SOURCE_FACT`. Paths, evidence rows and comparisons are never `DIRECT_FACT`. The brief has separate sections for direct facts, the three derived subtypes and external-source facts. A table-driven test covers every kind × detail row | Parent glossary; V2-R2.10; V2-D§14; IW glossary, IW-R2.2, IW-R6.1, IW-R7.1, IW-R11.2, IW-D§2, IW-D§3, IW-D§5, IW-D§6, IW-T1, IW-T2, IW-T6, IW-T7; NX-R5.9, NX-D§2, NX-D§5; MC-D§2; TE-D§2; acceptance strategy §1/§3.4/§3.5/§5; design principle 2; D-21 |
| **P0-04** Budget accounting | Initial open = focus + **at most 24 first-ring visual node elements in total**, counting inline stored neighbours **and** groups together. Remaining summary buckets are deferred to an off-canvas "More groups (n)" list. The node budget is 250 (stored nodes + groups). The edge budget is 500 (stored relationships + presentation connectors). Budget is reserved before mutation. A refusal returns the reference-equal model. Four counts are shown separately, and group/connector counts are never evidence counts. Deterministic allocation (NX-D§6.3) was computed on the real store: see the expectations table below | V2-R5.4, parent glossary; NX glossary, NX-R3.2–3.5, NX-R3.7, NX-R4.2–4.3, NX-R11.1–11.2, NX-R12.3; NX-D§2, §3, §6.2, §6.3, §11, §12; NX-T1, NX-T3, NX-T4, NX-T5, NX-T13, NX-T15; DS-R7.4–7.5; acceptance §1/§3.1/§4; D-09 |
| **P0-05** Dagre conditional | Removed from the approved dependencies (V2-R1.6: no dependency approved). The existing deterministic layered layout is the baseline: measured at 11 ms for 250 nodes and 43 ms for 500. NX-T11 no longer adds Dagre. It asserts through `tests/repo/dependencies.test.ts` that no Dagre, Cytoscape, Sigma or axe-core dependency exists. It offers an **optional, non-blocking**, isolated visual comparison, run outside the repository, covering crossings, directional readability, hierarchy, stability and time. Promotion requires a material visual benefit **and** explicit owner approval. D-05 and Q-06 are both Conditional and not approved. Nothing was installed | V2-R1.6, V2-R11, V2-D§3, V2-D§4; NX-R9.6, NX deferred list, NX-D§1, NX-D§8, NX-T11; acceptance §3.1/§6; D-05, Q-06 |

**P0-04 real-store first-ring expectations** (read-only correction-pass probe; now asserted in NX-T3):

| Node | Buckets | Inline stored (buckets) | Groups | First ring | Deferred buckets (relationships) |
|---|---|---|---|---|---|
| n898 North Cove | 9 | 7 (3) | 6 | 13 | 0 |
| n889 Hospira | 10 | 2 (2) | 8 | 10 | 0 |
| n950 Apotheca | 33 | 15 (6) | 9 | 24 | 18 (121) |
| n888 GLAND PHARMA | 27 | 23 (8) | 1 | 24 | 18 (91) |
| n1146 Pharma Nobis | 25 | 24 (24) | 0 | 24 | 1 (1) |

- **North Cove** opens with 14 visual nodes (8 stored, 6 groups) and 13 visual edges (7 stored, 6 connectors). Its facet counts sum to its 876 AT relationships.
- **Synthetic unit case:** 30 buckets of 100 relationships each give 24 groups and 6 deferred buckets.
- **Example corrected:** the earlier NX-R3.3 example showed Fenwal, Inc.'s 5 declarations as a group. Under the ≤ 8 inline rule they are drawn inline, and the example now says so.

## 4. P1 corrections
| ID | Resolution | Files and IDs changed |
|---|---|---|
| **P1-01** Central fixed statements and exact allowlist | V2-D§13 catalogue of 27 statements:<br>• 6 existing constants (FS-01–FS-06), each verified **byte-for-byte** against `shared/semantics.ts` and `shared/explore.ts` by the validator;<br>• 21 new constants (FS-10–FS-30), to be added by V2-T0.3. `shared/semantics.ts` was **not** edited.<br>Allowlist: exactly **8** complete negative statements (FS-01, 02, 03, 05, 10, 11, 12, 22). Matching is exact equality per visible text block, with no substring, token, case or prefix matching. The test asserts the size is 8, and cases 1–5 apply to each statement. Requirements and designs now reference statements by FS ID or constant, not by paraphrase. Paraphrased vNext caveats (for example "not production, capacity or inventory"; "does not show that production stopped") are replaced by constants in V2-T0.3. "ownership" was added to the banned list; the allowlist covers the fixed registration notes | V2-R2.1, V2-R2.2, V2-R2.4, V2-R2.5, V2-R2.15, V2-R9.8, V2-D§13; MC-R2.3, MC-R5.2, MC-R6.2, MC-R7.2; TE-R2.1–2.2, TE-R5.4, TE-R7.2, TE-R9.2; IW-R7.2–7.3; NX-R1.3, NX-R3.3, NX-R3.5, NX-R5.2, NX-R5.5–5.6, NX-R6.2–6.3, NX-R11.1; DS-R3.1, DS-R8.2–8.3, DS-D§8; V2-T0.3 |
| **P1-02** Registrant states | Three states:<br>• `CURRENT_REGISTRANT`: a `REGISTERED_BY` relationship plus `identity_basis = "DECRS 2026-12-04 by DUNS"`;<br>• `NOT_IN_CURRENT_DECRS`: no relationship plus `identity_basis = "not in current DECRS"`;<br>• `UNRESOLVED`: any other combination.<br>A null name is never used to decide the state, and "none" is never used. The state is computed in Cypher from stored evidence, with a start-up check that `identity_basis` has only the two known values. **Re-queried counts:**<br>• all 554 establishments: 408 / 146 / 0;<br>• 400 current-manufacture establishments: 277 / 123 / 0;<br>• 85 shared establishments: 41 registrant-is-labeler, 39 registrant-not-labeler, 5 `NOT_IN_CURRENT_DECRS`, 0 `UNRESOLVED`.<br>The old "no current registrant (5)" covers the same 5 sites (DUNS 011036910, 078598396, 117696832, 421148992, 942344649). Their precise state is "not in current DECRS 2026-12-04", and the count of 5 is kept with the corrected label. Grain: distinct establishments with ≥ 2 distinct current labelers declaring manufacture. The `none` filter value is rejected (400). Statements FS-23, FS-24 and FS-25 were added | Parent glossary, V2-R2.16; MC glossary, MC-R1.2, MC-R1.5–1.6, MC-R7.1–7.2; MC-D§2, MC-D§3, MC-D§5, MC-D§7; MC-T1, MC-T2, MC-T6, MC-T8; acceptance §3.2; D-23 |
| **P1-03** Version scope | `versionScope` (never null): `ALL_STORED_VERSIONS`, `CURRENT`, `NORTH_COVE_ASOF_2024_09_25`, `EXPLICIT_VERSION_PAIR` (with `versionPair` keys) or `NOT_APPLICABLE`. Separate `registrationBasis`: `DECRS_2026_12_04` or `NOT_INCLUDED`. There is a per-route scope table, and the UI wording is defined. No global as-of mode. Label-version nodes show current or earlier | Parent glossary, V2-R2.8, V2-R3.4, V2-D§5, V2-D§6; NX glossary, NX-R2.1, NX-R2.4, NX-R5.4, NX-R6.2, NX-R14.1, NX-D§2, NX-D§3; MC-D§1/§2; TE intro, glossary, TE-R7.1, TE-D§2, TE-D§6; IW glossary, IW-R2.1, IW-R6.2; V2-T0.2, TE-T1; D-22 |
| **P1-04** Search previews and truncation | One batched preview template per result type over ≤ 8 hit keys, so at most 2 executor calls per type and no N+1 queries. The preview shows relationship type, direction, neighbour, meaning and scope. On failure it shows FS-30 "Preview unavailable." The search keeps 8 hits plus a sentinel, and truncation shows FS-29 "More results available — refine your query." A numeric "N more" count SHALL NOT appear anywhere. `template` is an array covering the search and preview templates. Measured: 13 ms for 8 hub establishments | NX-R1.3, NX-D§2, NX-D§3, NX-D§4, NX-D§12; NX-T2; V2-R5.1; acceptance §3.1; D-15 |
| **P1-05** Workspace provenance | `EvidenceItem.provenance` is now the shared `Provenance` DTO, unchanged: route, `template: string | string[]`, params, `requestedAt`, `ms`, `storeSha256`, `versionScope`, `versionPair`, `registrationBasis`, grains. `capturedAt` is separate. Keys cover nodes, edges, groups and the version pair. The schema rejects missing fields. The brief appendix lists every field | IW glossary, IW-R2.1, IW-R6.2, IW-R9.1, IW-D§2, IW-D§3, IW-D§5, IW-D§6; IW-T1, IW-T2, IW-T8 |
| **P1-06** Cache keys | Server key: `storeSha256 | template IDs | canonical params | versionScope`. The client key includes the store hash. A test proves that two hashes with identical template and params cannot collide | V2-R3.8, V2-D§8, MC-D§4, NX-D§7; V2-T0.2, MC-T1 |

## 5. Task normalisation (§6 of the brief)
- **All 63 tasks were rewritten** (14 parent, 49 child) in the full format: Objective, Depends on, Scope / files, Acceptance (observable, lettered), Tests, Completion evidence, `_Requirements_` and `_Design_`.
- **Gate tasks:** the 8 gate tasks add Prerequisites, an inline Checklist, Commands, Archive, Store hash, Gate record and Blocks. The 8 gates are V2-T0.5, NX-T15, MC-T8, TE-T7, IW-T6, IW-T10, V2-T5.0 (decision gate) and V2-T6.8. Gate tasks no longer say "see checklist". The checklists are inline and mirrored in acceptance §3.
- **Gate procedure:** a common procedure is defined in V2-D§15 and referenced by every gate. It includes screenshot protection until F-19 is fixed, and archived screenshots change only in gate tasks.
- **Inventory lines:** the parent inventory lines are now plain bullets, so they are no longer duplicate checkboxes.
- **Task IDs:** unchanged, and the inventory stays at 63.
- **Tasks with no automated tests:**
  - V2-T0.1: verification; it runs the existing suites.
  - V2-T5.0: owner decision.
  - V2-T6.5: human walkthrough.
  - V2-T6.6: documentation.
- **Structural dependency changes:**
  - MC-T7 no longer depends on IW-T2.
  - MC-T1 and TE-T1 depend formally on NX-T15.
  - IW-T1 depends on MC-T8 and TE-T7.
  - V2-T5.0 depends on IW-T6.
  - V2-T6.1 depends on IW-T6 and V2-T5.0, and also on IW-T10 when V2-T5.0 is "go".
  - NX-T4 removes the vNext `/expand` route, its consumer and its tests in the same task. MC-T2 and TE-T2 do the same for their vNext routes (Q-08).

## 6. Owner decisions (recorded in `v2-decision-log.md`)
- **Accepted:**
  - D-01, D-07, D-08, D-09 (with the corrected accounting), D-10 to D-18, D-19 and D-20;
  - D-21 to D-24, which are new correction-pass records for categories, scope, registrant states and statements;
  - Q-02, Q-03, Q-08, Q-10.
- **Conditional:**
  - D-02: React Flow is retained, subject to the V2.1 gate.
  - D-05 and Q-06: Dagre is not approved.
- **Deferred/Open:** D-03 (Cytoscape, fallback only), Q-01 (practitioner validation), Q-04 (demo hardware) and Q-07 (Brief go/no-go).
- **Rejected:** D-04 (Sigma), D-06 (elkjs), Q-05 (data refresh, rejected for V2) and Q-09 (axe-core, not now).
- **Still open:** Q-04 and the V2.5 Brief go/no-go.

The research archive (files 00, 07, 12 and 13) still contains the superseded Dagre adoption and the superseded workspace-root spec location. The archive is read-only and was not edited. The decision log states that it supersedes those passages.

## 7. Validation
A temporary static validator in `/tmp`, outside the repository and not tracked, checked the 20 items in §8 of the brief across the 18 spec files, the 5 product docs and this report. **Result: 20 / 20 PASS.**

| # | Check | Result |
|---|---|---|
| 1 | 6 folders, 18 files at the canonical path | PASS |
| 2 | Unique IDs. Requirement groups 67 (271 criteria); tasks 63 | PASS |
| 3 | Every requirement reference and range resolves, across specs and docs | PASS, 0 issues |
| 4 | Every design reference resolves (62 sections) | PASS |
| 5 | Every dependency exists; 142 edges; acyclic | PASS |
| 6 | Complete task format (63 tasks); gate fields on 8 gates; 4 tasks with no automated tests, as listed in §5 | PASS |
| 7 | The parent inventory (49 child tasks) equals the child task IDs, with no duplicates | PASS |
| 8 | No V2.2 → V2.4 dependency, and no dependency on a later phase | PASS |
| 9 | No Dagre approval or mandate (D-05): all 20 Dagre mentions across specs, docs and this report are qualified (reviewed manually) | PASS |
| 10 | No path, evidence row or comparison is categorised `DIRECT_FACT`, and the tests require this | PASS |
| 11 | The 24 initial elements include inline nodes and groups; the budgets count groups and connectors; reservation before mutation | PASS |
| 12 | No ambiguous "none" registrant state | PASS |
| 13 | Explicit version scope and a separate registration basis; no legacy `snapshot \| null` | PASS |
| 14 | Workspace provenance: shared DTO, multiple templates, requestedAt, ms, capturedAt | PASS |
| 15 | Server cache keys include the store hash | PASS |
| 16 | An exact "N more" based only on a sentinel is never shown | PASS |
| 17 | Allowlist = 8 exact, central statements; existing constants equal the code | PASS |
| 18 | Links resolve; paths are canonical; the symlinks resolve; no duplicate editable copies | PASS |
| 19 | Audit register F-01…F-22: unique and contiguous, with correct range references | PASS |
| 20 | No absolute machine paths (DOC-02 regex) | PASS |

**Inventory before and after:**
- **Requirement groups:** 67 before (planning-pass validator) and 67 after. The per-group criterion count before the correction was not recorded; there are 271 criteria after.
- **Tasks:** 63 before and 63 after.
- **Design sections:** 62 after, including the new V2-D§13–§15 and NX-D§6.1–6.3.

**Tests run in this pass:** `npx vitest run tests/repo tests/data/store-hash.test.ts` → 3 files, 22 tests, PASS. The full `npm test` and `npm run test:e2e` suites were **not** run, as this is a documentation pass. The e2e suite was deliberately skipped because of F-19.

**Baseline audit:** the finding register is consolidated into one authoritative table of F-01…F-22. Each finding has a type and a fixing task. F-03 is typed as a latent site-detail defect, and the ranking total is correct. F-19 is a test side effect, fixed later by V2-T0.4; the test was not changed here. The stale register range in the NX spec header (it ended at F-20) is corrected to end at F-22.

## 8. Changed files
- **Specs (canonical):** the 18 spec files under `.kiro/specs/fault-line-v2*/`, which were moved, then corrected.
- **Product docs:** `docs/product-excellence/v2-acceptance-strategy.md`, `v2-baseline-audit.md`, `v2-decision-log.md`, `v2-design-principles.md` and `v2-product-vision.md`.
- **New:** `docs/product-excellence/v2-spec-correction-report.md` (this file).
- **Workspace-level, outside the repository:** six symlinks in `../.kiro/specs/`.
- **Not touched:**
  - `server/`, `web/`, `shared/` and `scripts/`;
  - `tests/`;
  - the `package*.json` files;
  - `data/faultline.rl`;
  - `research/fault-line-v2/`;
  - `.gitignore`;
  - `docs/product-excellence/implementation-report.md`, kept as the historical vNext report;
  - `fault-line-workbench`.

## 9. Unresolved items
**Specification blockers: none.**

Open items that do not block specification readiness:
1. **Kiro UI discovery through the workspace symlinks** is not verified by the agent (§2.7). The owner should check it; the fallback is to open `fault-line/` as the Kiro workspace root.
2. **Q-04** (demo hardware) is open. Performance budgets are baselines from the WSL software-rendered environment.
3. **Q-07** (Brief go/no-go) is open by design, at V2-T5.0.
4. **Q-01** (practitioner validation) is open. There are no validation claims.
5. **Research archive:** passages superseded by the decision log remain in files 00, 07, 12 and 13. The archive is read-only.

## 10. Status
**SPECIFICATION READY FOR V2.0 IMPLEMENTATION.**

This status means the specifications are ready for owner review, followed by a separate V2.0 start decision. It does **not** authorise any implementation. No V2.0 task was started in this run.
