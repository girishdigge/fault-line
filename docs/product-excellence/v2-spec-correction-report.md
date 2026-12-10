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
During the precision pass, a temporary validator outside the repository checked the 20 items in §8 of the brief, across the 18 spec files, the 5 product docs and this report. **Result: 20 / 20 PASS.** In the final integrity check (§11), that validator was preserved in the repository as `docs/product-excellence/validate-v2-specs.py` and extended to 22 checks. The final specification correction (§12) added check 23, for 23 checks in total. The table below is the precision-pass result. The current result is in §12.4.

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
- **Final integrity check:** the files changed in §11 are listed in §11.4.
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
6. **Final integrity check:** see §11.7 for the owner-verification items that remain after the search-preview correction.

## 10. Status
The precision pass concluded "specification ready". That conclusion is superseded by the final integrity check (§11) and the final specification correction (§12), whose status is:

**SPECIFICATION READY FOR V2.0 OWNER APPROVAL.**

This status means the specifications are ready for the owner's approval decision, followed by a separate V2.0 start decision. It does **not** authorise any implementation. No V2.0 task has been started.

## 11. Final integrity check: search-preview registration provenance (2026-12-10)
**Scope:** specification and documentation only. No application code, tests, packages, dependencies, store, research archive or S7 documentation were changed. Nothing was committed.

**Baseline for this check:**
- branch `main`;
- HEAD `8073d9caf6044df1b2ebbadaf56488d5141c6b7f` ("v2 planning revise"; it commits the precision pass);
- `git status --short` clean;
- store SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`.

### 11.1 The conflict, and related findings with the same cause
**The reported conflict.** The search preview template returns every relationship type, including `REGISTERED_BY`, and the NX-D§12 North Cove fixture expects `REGISTERED_BY → 1`. Yet both V2-D§6 and NX-D§3 declared search `registrationBasis = NOT_INCLUDED`.

**Same root cause.** Each route had a hand-set basis instead of a basis derived from what it returns. That also produced these:
1. The V2-D§6 node row said "`DECRS_2026_12_04` for establishment nodes with registration properties". This was ambiguous: it did not say whether stored identity properties or `REGISTERED_BY` were meant.
2. Concentration claimed `DECRS_2026_12_04` for every response, although site/evidence, matrix and multisite return no registrant data.
3. TE-R5.3 showed FS-23, a registrant status, while every Temporal response declared `NOT_INCLUDED`. The catalogue also did not list TE as a user of FS-23.
4. Registration path steps (NX-R5.5, NX-D§5, NX-T8) used FS-01, the status-level note, instead of the relationship meaning FS-05.
5. V2-T0.2 (b) gave the vNext `site` route `DECRS_2026_12_04`, but that route returns no registrant (verified on the real store).

### 11.2 Resolution: one contract
**Definition.** "Registration information" is now defined in the parent glossary as:
- `REGISTERED_BY` relationships;
- counts, preview rows, summary buckets, groups or path steps of them;
- registrants reached through them;
- registrant status.

Stored establishment identity properties (`fei`, `decrs_name`, `address`, `country`, `identity_basis`) and `Organization.source` are element properties. They are not registration information.

**Rule (V2-D§6).**
- `registrationBasis = DECRS_2026_12_04` if and only if the response **as returned** contains registration information. Otherwise it is `NOT_INCLUDED`.
- A failed or unavailable part contributes nothing.
- The basis is computed once, by `registrationBasisFor()` in `server/explore/provenance.ts`, from the returned relationship types and registrant fields. It applies to vNext routes too.
- The per-route table now states a conditional or a fixed basis for every route.

**Search** (NX-R1.3, NX-D§2–§4, V2-D§6 search row):
- The basis is `DECRS_2026_12_04` if and only if at least one returned preview with `status: "ok"` contains a `REGISTERED_BY` row.
- An unavailable preview is `{ status: "unavailable"; statementId: "FS-30" }`. It has no rows, no counts and no registration statements, and it contributes nothing to the basis. A failed preview template is not listed in `provenance.template`.
- `PreviewState.rows` now returns **every** bucket of a hit, so a `REGISTERED_BY` row cannot be cut by a top-N limit. The schema bound is 6 buckets per node (LabelVersion); the measured maximum is 5. The preview template is bounded with `LIMIT 48` (8 hits × 6).
- `includesRegistration` is recorded per hit, and `statementIds = ["FS-05", "FS-25"]` on each `REGISTERED_BY` row.

**Fixed-statement semantics (V2-R2.2, reconciled):**

| Statement | Role |
|---|---|
| FS-25 | Always accompanies registration information |
| FS-05 (`RELATIONSHIP_MEANING.REGISTERED_BY`) | Relationship level: `REGISTERED_BY` relationships, counts, preview rows, buckets, groups and path steps |
| FS-01 (`SEMANTICS_NOTES.registration`) | Status level: a `CURRENT_REGISTRANT` shown without its relationship |
| FS-23 / FS-24 | The `NOT_IN_CURRENT_DECRS` / `UNRESOLVED` states, which name no registrant |

Placement and pairing rules:
- In a data table, FS-25 may appear once in the caption. Everywhere else it appears beside each item.
- A view that shows both a relationship and a status attaches FS-05 to the relationship and FS-01 to the status.
- Neither statement is paraphrased.
- The catalogue's "Used by" column is updated for FS-01, FS-05, FS-23, FS-24 and FS-25.

**Alignment of the related findings** (each numbered item refers to §11.1):
1. Node row: `DECRS_2026_12_04` if and only if the returned summary contains `REGISTERED_BY`. The edge, group and path rows are made explicit in the same way.
2. Concentration is per route. Sites, site, shared and registrant-classes are `DECRS_2026_12_04`. Site/evidence, matrix and multisite are `NOT_INCLUDED` (MC-D§1, MC-D§7, MC-T1 c, MC-T8 item 10). Registrant classes add FS-01, with FS-23 and FS-24 on their own classes (MC-R7.2, MC-D§5, MC-T6 b).
3. TE-R5.3 now shows FEI or "not stored" plus the stored `identity_basis` verbatim (`DeclDiffRow.establishment.identityBasis`). It shows no registrant status, so every TE response is `NOT_INCLUDED` (TE-D§2, TE-D§6, TE-T1 c).
4. Registration path steps use FS-05 and FS-25 (NX-R5.5, NX-D§5, NX-T8 c). The establishment inspector shows FS-27, plus FS-05 and FS-25 beside the `REGISTERED_BY` count (NX-R6.2). The REGISTERED_BY edge inspector shows FS-05 and FS-25 (NX-R6.3, NX-D§10, NX-T6 e). The brief renders FS-01, FS-05 and FS-25 by level (IW-R7.3).
5. V2-T0.2 (b) now lists scopes only. The new (g) gives measured expectations for each vNext route.

**Real-store evidence** (read-only probes; hash unchanged):

| Case | Result |
|---|---|
| `059140764` | North Cove n898 preview has 3 buckets, including `REGISTERED_BY` out 1 |
| `0338-0049` | One product with 4 buckets and no `REGISTERED_BY` |
| `fenwal` | Organization n47 has `REGISTERED_BY` in 2; establishment n907 has `REGISTERED_BY` out 1 |
| Stored `REGISTERED_BY` relationships | All 408 run Establishment → Organization |

On the vNext service:
- search returns nodes without previews → `NOT_INCLUDED`;
- `expand n898 rels=AT limit=5` → `DECRS_2026_12_04`, because its returned `degree` contains `REGISTERED_BY`. The first draft expected `NOT_INCLUDED`; it was corrected after measurement;
- product `expand n7431` → `NOT_INCLUDED`;
- `path n871→n1159`, which has two `REGISTERED_BY` steps → `DECRS_2026_12_04`;
- `concentration`, whose rows carry the registrant → `DECRS_2026_12_04`;
- `site n898` → `NOT_INCLUDED`;
- `node n898` and `temporal` → `NOT_INCLUDED`.

### 11.3 Acceptance cases added
No requirement group or task ID was added. The inventory is still 67 groups and 63 tasks. Cases were added to existing criteria:

| Where | Cases |
|---|---|
| NX-T2 (i), with (c) and (e) extended | North Cove `q=059140764`: preview `REGISTERED_BY → 1` → `DECRS_2026_12_04`, FS-05 and FS-25 shown. `q=0338-0049`: no `REGISTERED_BY` → `NOT_INCLUDED`, neither statement rendered. North Cove with its preview failing → FS-30 only, `NOT_INCLUDED`, failed template not listed, no counts. `q=fenwal` with only the Establishment preview failing → `DECRS_2026_12_04` from the Organization hit. Consistency: FS-25 is rendered if and only if the basis is `DECRS_2026_12_04`, and FS-05 once per `REGISTERED_BY` row |
| V2-T0.2 (g) | `registrationBasisFor()` unit cases, plus measured real-store expectations for every vNext route |
| NX-D§12 | The API cases above, plus UI cases for statement rendering (North Cove, product, failed preview) |
| NX-T3 (g), NX-T6 (e), NX-T8 (c) | Basis and statements for neighbourhood (n898, n889 versus n33719, n7431), edges, and paths (n871→n1159 `DECRS_2026_12_04`, n898→n47 `NOT_INCLUDED`) |
| NX-T15 item 1, V2-T0.5 item 1 | Gate checks for the search registration basis and the vNext bases |
| MC-T1 (c), MC-T6 (b), MC-T8 item 10, TE-T1 (c) | Per-route basis, and statement roles |
| `v2-acceptance-strategy.md` §3.0–§3.3 | Mirrors of the gate items |

### 11.4 Files changed in this check
- Specs:
  - `.kiro/specs/fault-line-v2/{requirements,design,tasks}.md`
  - `.kiro/specs/fault-line-v2-network-explorer/{requirements,design,tasks}.md`
  - `.kiro/specs/fault-line-v2-concentration/{requirements,design,tasks}.md`
  - `.kiro/specs/fault-line-v2-temporal-evidence/{requirements,design,tasks}.md`
  - `.kiro/specs/fault-line-v2-investigation-workspace/requirements.md`
- Docs:
  - `docs/product-excellence/v2-acceptance-strategy.md`
  - this report
- New: `docs/product-excellence/validate-v2-specs.py`

### 11.5 Reusable validator and its results
`docs/product-excellence/validate-v2-specs.py`:
- **Implementation:** Python standard library only (3.8+; run here with 3.14.4). Every path is resolved relative to the script, and no absolute path appears in it. The absolute-path pattern is assembled from parts, and check 20 scans the script itself.
- **Output:** exit status 0 or 1, with a JSON summary on the last line.
- **Inputs:** the 18 spec files, the `docs/product-excellence/v2-*.md` documents and the script. It does not read the research archive.

| # | Check | Result |
|---|---|---|
| 1–20 | The 20 precision-pass checks (§7), ported | 20 PASS |
| 18 (extended) | Also: every backticked repository path exists or is a task output. Two non-repository references are declared: the ignored `.kiro/settings/mcp.json` and the workspace-level `fault-line-workbench`. Workspace symlinks are verified when present and skipped in a clean clone | PASS |
| 21 (new) | Search-preview registration-basis rule is consistent across the V2-D§6 rule and search row, the NX-D§3 row, the NX-D§2 DTO, NX-R1.3, NX-D§12, NX-T2 (i), V2-T0.2 (g) and NX-T15, and no unconditional `NOT_INCLUDED` search row remains (10 sub-checks) | PASS |
| 22 (new) | FS-01 (status), FS-05 (relationship) and FS-25 (basis) roles are consistent, and the basis rule is applied consistently: glossary definition; every route row states a basis; no FS-01 on `REGISTERED_BY` steps; no blanket Concentration basis; no TE registrant status; catalogue usage; old wording removed (8 sub-checks) | PASS |

**Runs:**

| Run | Command or method | Result |
|---|---|---|
| Live repository | `python3 docs/product-excellence/validate-v2-specs.py` | **22 / 22 PASS**, exit 0. 67 requirement groups, 271 criteria, 63 tasks, 8 gates, 142 dependency edges (acyclic), 62 design sections, 27 fixed statements, allowlist 8. Workspace links "present and verified" |
| Clean-clone simulation | Every tracked and untracked non-ignored file copied to a temporary scratch directory outside the repository, with no parent workspace, then the script run | **22 / 22 PASS**, exit 0. Workspace links "skipped" |
| Mutation tests | Each applied to a scratch copy (results below) | Each mutation was detected |

Mutation tests and the check that caught each one:

| Mutation | Detected by |
|---|---|
| Unconditional `NOT_INCLUDED` search row (the original conflict) restored | Check 21 |
| NX-T2 failed-preview case removed | Check 21 |
| NX-T2 no-registration case altered | Check 21 |
| FS-01 restored on registration path steps | Check 22 |
| `IW-T2` added to MC-T7's dependencies | Checks 5 and 8 |
| Path categorised `DIRECT_FACT` | Check 10 |
| Allowlist grown to 9 statements | Check 17 |
| Absolute path inserted in a document | Check 20 |
| Dangling dependency `NX-T99` | Check 5 |

The first run of the "failed-preview case removed" mutation passed undetected, because the sub-check matched loose keywords. The sub-check now matches the exact case sentences, and the mutation is detected.

**Limitation:** the checks are text-based consistency checks over the specification. They do not prove that an implementation conforms. Conformance is proved by the tests that the tasks specify.

### 11.6 Tests and store hash
| Item | Result |
|---|---|
| Command run | `npx vitest run tests/repo tests/data/store-hash.test.ts tests/data/store.test.ts` |
| Result | 4 files, **33 / 33** tests passed |
| Not run | The full `npm test`, `npm run test:e2e` (deliberately skipped because of F-19), build, lint and typecheck |
| Store SHA-256, before and after | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |

### 11.7 Remaining owner-verification items (not specification blockers)
1. Confirm that Kiro's spec UI discovers the six V2 specs through the workspace-level symlinks. Fallback: open `fault-line/` as the workspace root (§2.7).
2. Review and commit this check. No agent commit has been made (Q-10).
3. Review the "registration information" definition (§11.2). In particular, stored DECRS identity properties (`fei`, `decrs_name`, `address`) do not set `registrationBasis`; their source is the stored `identity_basis` value.
4. Q-04 (demo hardware), Q-07 (Brief go/no-go) and Q-01 (practitioner validation) remain open.
5. Research-archive passages superseded by the decision log remain (files 00, 07, 12 and 13).

**Specification blockers: none.** Status: see §10. The final specification correction is recorded in §12.

## 12. Final specification correction: legacy `expand` route and V2-R2.8 (2026-12-10)
**Scope:** documentation and validator only. No application code, tests, dependencies, lockfiles, data, `.gitignore` or other documents were changed. Nothing was committed.

**Preflight:** branch `main`, HEAD `8073d9caf6044df1b2ebbadaf56488d5141c6b7f`, with the §11 changes present and uncommitted, as expected. Store SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`.

### 12.1 The omission
§11 made every V2-D§6 route row conditional, but it missed the legacy row `GET /api/explore/expand` (vNext) in the NX-D§3 route table, which still stated only `ALL_STORED_VERSIONS`. That contradicted the measured acceptance case in V2-T0.2 (g): `expand?id=n898&rels=AT&limit=5` → `DECRS_2026_12_04`, because the returned `degree` summary contains a `REGISTERED_BY` row. The V2-T0.5 checklist (item 1) refers to that case. Neither task was modified.

Check 22 did not catch the omission. Its "every route row states a basis" sub-check parsed only the V2-D§6 table, and the NX-D§3 table was covered only by keyword checks on other rows.

### 12.2 Specification changes
1. **NX-D§3, `GET /api/explore/expand` (vNext) row, scope / registration-basis cell.** Validation, template, bounds, the vNext removal note and the Q-08 reference are unchanged. The cell now reads:
   > `ALL_STORED_VERSIONS` / `DECRS_2026_12_04` iff the returned edges **or** returned degree-summary rows contain `REGISTERED_BY`; otherwise `NOT_INCLUDED` (computed by the shared `registrationBasisFor()` rule in V2-D§6). A relationship-filtered response can therefore carry the DECRS basis without any `REGISTERED_BY` edge: `expand?id=n898&rels=AT&limit=5` returns only `AT` edges, but its degree summary includes a `REGISTERED_BY` row (V2-T0.2 g).
2. **V2-R2.8.** The old bullet "registration basis is always DECRS 2026-12-04 by DUNS, current-only, and SHALL NOT be presented as historical when older label versions are shown" now reads:
   > Whenever registration information is included, its basis is DECRS 2026-12-04 by DUNS, current-only. This basis is not historical, even when older label versions are shown. It SHALL NOT be presented as historical. A response without registration information has `registrationBasis = NOT_INCLUDED` (V2-D§6).

   The other scope rules, the prohibition on presenting the basis as historical, and the conditional `NOT_INCLUDED` rule in V2-D§6 are unchanged.

### 12.3 Validator: new check 23 (row-level route tables)
Check 23 parses each route table row by row. It splits cells on `|` outside backtick code spans, and treats an escaped `\|` as a literal pipe. Both the V2-D§6 table ("Registration basis" column) and the NX-D§3 table ("Scope / registration basis" column) are covered: 16 rows in total. The diagnostics name the table, the route and each missing item.

- **Every row:**
  - states a basis (`DECRS_2026_12_04` or `NOT_INCLUDED`);
  - in NX-D§3, states a version scope;
  - if conditional ("`DECRS_2026_12_04` iff …"), states a `NOT_INCLUDED` fallback.
- **The `GET /api/explore/expand` row** must appear exactly once, and must contain:
  - `ALL_STORED_VERSIONS`;
  - a `DECRS_2026_12_04` conditional;
  - `REGISTERED_BY` within the condition;
  - "returned edges" within the condition;
  - "returned degree-summary rows" within the condition;
  - an "otherwise `NOT_INCLUDED`" fallback;
  - a binding to `registrationBasisFor()` or V2-D§6.
- **Unchanged:** checks 1–22 are intact. The total is now **23 top-level checks**.

### 12.4 Results (observed)
| Run | Result |
|---|---|
| Live repository: `python3 docs/product-excellence/validate-v2-specs.py`, also with `-W error` | **23 / 23 PASS**, exit 0, no warnings. 67 requirement groups, 271 criteria, 63 tasks, 8 gates, 142 edges (acyclic), 62 design sections, 27 fixed statements, allowlist 8. Workspace links "present and verified" |
| Clean-clone simulation: tracked and untracked non-ignored files copied to a temporary scratch directory outside the repository, with no parent workspace | **23 / 23 PASS**, exit 0. Workspace links "skipped" |
| Control: unmodified scratch copy | PASS, exit 0 |

Each mutation below was applied to a scratch copy. The working-tree file was byte-identical afterwards (`cmp`).

| Mutation | Exit | Failed check and diagnostic |
|---|---|---|
| **M1.** `expand` row reverted to `ALL_STORED_VERSIONS` only | 1 | **23**. Row `GET /api/explore/expand` (vNext) is missing the registration basis. The `expand` row is also missing the conditional basis, `REGISTERED_BY` in the condition, the returned-edges condition, the returned degree-summary condition, the `NOT_INCLUDED` fallback and the shared-rule binding |
| **M2.** Returned-edges condition kept, degree-summary condition removed | 1 | **23**. Row `GET /api/explore/expand` is missing the "returned degree-summary condition ('returned degree-summary rows')" |
| **M3.** `NOT_INCLUDED` fallback removed | 1 | **23**. Row `GET /api/explore/expand` (vNext) is missing the "NOT_INCLUDED fallback for the conditional basis". The `expand` row is also missing the "NOT_INCLUDED fallback ('otherwise `NOT_INCLUDED`')" |
| M4 (extra). Shared-rule binding removed | 1 | **23**. Row `GET /api/explore/expand` is missing the "binding to the shared rule (registrationBasisFor() or V2-D§6)" |
| M5 (extra). Fallback removed from the `edge/:key` row, `expand` row intact | 1 | **23**. Row `GET /api/explore/edge/:key` is missing the "NOT_INCLUDED fallback for the conditional basis". This shows that terms in one row cannot satisfy another |

**Focused tests:** `npx vitest run tests/repo tests/data/store-hash.test.ts tests/data/store.test.ts` → 4 files, **33 / 33 passed** (observed). The E2E suite was **not** run, because F-19 (the test that writes screenshots) is still unresolved. The full `npm test`, build, lint and typecheck were not run.

**Limitation (unchanged):** the validator checks the specification for textual consistency. It does not show that an implementation conforms. Conformance is shown by the tests specified in V2-T0.2 (g) and NX-T2 (i).

### 12.5 Files changed in this correction, and final checks
- `.kiro/specs/fault-line-v2-network-explorer/design.md`: the NX-D§3 `expand` row cell.
- `.kiro/specs/fault-line-v2/requirements.md`: the V2-R2.8 basis bullet.
- `docs/product-excellence/validate-v2-specs.py`: check 23.
- `docs/product-excellence/v2-spec-correction-report.md`: §7 pointer, §10 status wording, §11.7 pointer, and this section.

Final observed checks:
- Store SHA-256: `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, unchanged.
- `git diff --check`: clean.
- No commit was made. HEAD remains `8073d9c`.

**Specification blockers: none.** Owner-verification items are unchanged from §11.7. **Status: specification ready for V2.0 owner approval** (§10). This does not authorise implementation.
