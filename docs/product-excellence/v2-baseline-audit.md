# V2 baseline audit

Date: 2026-12-10 (planning pass, HEAD `b46b158`). This is a historical baseline record. It was reviewed in the precision correction pass at HEAD `bbd7c81` (`v2-spec-correction-report.md`), which reconciled the finding register, specification paths and wording. Scope: the live repository and running application. The earlier ZIP and transcripts were not used as evidence. Raw evidence lives in the workspace research directory `research/fault-line-v2/` (outside this repository):
- `_baseline/` holds the command logs;
- `_audit/app-audit.json` and `_audit/shots/` hold the live-app checks;
- `_audit/probe-*.log` holds the read-only store queries.

## 1. Baseline state
| Item | Value |
|---|---|
| Branch | `main` (tracking `origin/main`) |
| HEAD | `b46b158f0dde5652502d12283b8cf4611b4a1e66` ("plan v2"); previous `66927b1` "baseline audit" |
| Working tree | Clean at the start. The baseline e2e run rewrote 5 archived screenshots under `docs/product-excellence/screenshots/` (F-19); they were restored with `git restore`, and the tree is clean again |
| `.gitignore` | Committed. It includes the `.kiro/settings/mcp.json` and `STAGE7_EXECUTION_BACKLOG.md` entries |
| Specs | At the time of the audit: `.kiro/specs/fault-line-workbench/` at the workspace root (outside the git repository), and the repository's own `.kiro/` held only `settings/mcp.json.example`. Since the correction pass, the six V2 specs are canonical in this repository under `.kiro/specs/fault-line-v2*/`. Workspace-level symlinks point to them (D-19) |
| Store | `data/faultline.rl`, SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, 2,969,600 bytes, 47,283 nodes, 83,085 relationships, Relate 1.5.0. Unchanged after every check in this audit |
| `npm run build` | pass |
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` | 23 files, **387 / 387** pass |
| `npm run test:e2e` | **115 / 115** pass (includes the clean-clone spec C-01…C-12, Guided G1–G4, relate-clarity, security and explorer specs) |
| `scripts/clean-clone-test.sh --worktree` | Not run separately: the e2e suite's clean-clone spec passed. Run it at the V2.0 gate (V2-T0.5) |

## 2. What already works (verified)
- **Guided G1–G4.** Unchanged and green: G1 11 nodes / 13 edges / 4 paths; G2 92 / 35 / 56 / 1 / 57 / 95; G4 42 / 5. These are asserted by the existing suites.
- **Explorer API** (`server/explore/`, `shared/explore.ts`):
  - GET-only routes with Zod strict schemas and fixed templates;
  - bound parameters only, no Cypher from the browser;
  - hard caps (search 8 per type, expansion 50 per page, path 6 hops);
  - typed errors and a read-only store.
  Measured round trips are 2–32 ms (research file 06 §5).
- **Search** by DUNS, exact FEI (10-digit form), names, address, product NDC or prefix, set ID and label-version ID. It returns real records.
- **Expansion.** Paged one-hop expansion with stored direction, `totalMatching` from a count query, and `truncated` flags. The partial-graph banner reads "Not a complete network" and nodes carry `+N` badges.
- **Concentration ranking.** The counts are correct: the top 5 sites match an independent query formulation (file 08 §4). The total (400) comes from a separate count query, and each grain is defined.
- **Temporal comparison.** Two stored versions with separate published and effective dates, plus the fixed caveats.
- **Inspector.** Separates "not stored" from null, shows stored direction and meaning for edges, and states the registration caveat.
- **Layouts and viewport.** Four layouts (radial, left-to-right, top-to-bottom, deterministic force), Back/Reset, type and relationship filters, a legend built from visible types, find-in-graph, focus mode, minimap and reduced motion.

## 3. Prior observations checked
| # | Observation | Verdict | Evidence |
|---|---|---|---|
| 1 | High-degree establishments expand into dense radial arrangements | **Valid** (F-09) | North Cove has degree 878. After two expansions: 76 nodes in rings of identical "manufacture declaration · Baxter Healthcare Corporation" cards (`_audit/shots/F09-northcove-75-1440x900.png`) |
| 2 | Graph labels hard to read at smaller viewports | **Valid** (F-06) | Opening North Cove fits 26 nodes at zoom 0.437 (titles 5.2 px) at 1440×900, 0.359 (4.3 px) at 1280×720 and 0.671 (8.1 px) at 1920×1080 (`app-audit.json`) |
| 3 | Temporal document buttons overlap text | **Valid** (F-04) | 50 / 50 rows overflow (`scrollHeight > clientHeight`, height 28 px) at all three viewports. Root cause: the unlayered `.fl-btn { height: 1.75rem }` overrides Tailwind's layered `h-auto` (`web/src/index.css`; `TemporalView.tsx` line 48) |
| 4 | Publication and effective labels clipped | **Valid** (F-05) | 4 timeline texts lie outside the SVG viewBox ("published 2022-12-12", "effective 2020-10-29", "published 2026-06-29", "effective 2025-10-31"). The first and last markers sit 40 px from the edge with `text-anchor: middle` (`TemporalView.tsx` lines 10–20) |
| 5 | Pagination offsets reused after relationship filters change | **Valid** (F-02) | `ExplorerView.tsx` lines 74–78 reuse `g.loaded[key].loaded` as the offset under a new filter. Reproduction: hide AT at North Cove, then load next. The filtered set has 2 relationships (REGISTERED_BY, AFFECTED), and the reused offset 25 returns 0, so the registrant can never be loaded |
| 6 | Concentration totals derived from a capped response | **Not valid for the ranking; valid as a latent defect in site detail** (F-03) | The ranking total uses `ex_conc_total`. Site detail sets `totalLabelers = labelers.length` from the capped list (`service.ts` line 102). The data maximum is 10 labelers per site, so no wrong number is shown today |
| 7 | Path queries include general relationships that are not manufacturing evidence | **Valid** (F-07) | `ex_path` traverses 9 relationship types undirected, and the panel is titled "Evidence path" (`Inspector.tsx` line 48). Real examples: two Hospira sites connected only by REGISTERED_BY ← → REGISTERED_BY; a product connected to a site through a **label**-operation declaration (file 08 §8) |
| 8 | Temporal document pagination has no load-more | **Valid** (F-08) | The UI loads `temporalDocuments(0, 50)` only and has no Load more control, so only 50 of 200 documents are reachable. The API serves offset 150 correctly |
| 9 | No sophisticated hub/cluster presentation | **Valid** (F-09, F-10) | Expansion order is by `type(r)`, so REGISTERED_BY comes last. North Cove's first page holds AFFECTED plus 49 AT edges, and the registrant appears only after 35 pages |

## 4. Finding register (F-01…F-22)
Each finding has exactly one ID. Observations 1–9 in §3 refer to these IDs. This table is the authoritative register. The fixing task is the V2 task that resolves the finding (`.kiro/specs/fault-line-v2*/tasks.md`). No finding was fixed during the planning or correction passes.

| ID | Finding | Type | Evidence | Fixing task |
|---|---|---|---|---|
| F-01 | Preset "North Cove establishment" searches `north cove`. No stored name or address contains that text, so the search returns "No entity matches". The site is stored as Baxter Healthcare Corporation, 65 Pitts Station Rd, Marion. "North Cove" occurs only in the Helene event name | Defect | `ExplorerView.tsx` line 15; `app-audit.json` `presetUiText`; `_audit/shots/F01-…png` | NX-T2 |
| F-02 | Pagination offset reused after a relationship filter change, so the registrant cannot be loaded (observation 5) | Defect | `ExplorerView.tsx` lines 74–78; audit reproduction | NX-T1, NX-T10 |
| F-03 | Site-detail `totalLabelers` is derived from the capped list. The ranking total is correct: it uses a separate count. Today no wrong number is shown, because the data maximum is 10 labelers | Latent defect (site detail only) | `service.ts` line 102 | V2-T0.4, MC-T1 |
| F-04 | Temporal document rows overflow (observation 3) | Defect (layout) | 50 / 50 rows overflow; `.fl-btn` unlayered | DS-T1, TE-T2 |
| F-05 | Timeline date labels clipped (observation 4) | Defect (layout) | 4 texts outside the viewBox | TE-T3 |
| F-06 | Node titles unreadable at the initial fit (observation 2) | Defect (readability) | 5.2 px at 1440×900, 4.3 px at 1280×720 | DS-T5, NX-T4 |
| F-07 | Paths over general relationships carry a generic "Evidence path" title (observation 7) | Defect (evidence semantics) | `ex_path`; `Inspector.tsx` line 48 | NX-T8 |
| F-08 | Temporal list has no Load more, so only 50 of 200 documents are reachable (observation 8) | Defect (missing control) | `TemporalView.tsx` line 33 | TE-T2 |
| F-09 | Hub neighbourhoods explode into rings of identical cards (observation 1) | Gap (hub presentation) | `_audit/shots/F09-…png` | NX-T3, NX-T4 |
| F-10 | Hub context (registrant, event) sits behind pagination order (observation 9) | Defect (ordering hides context) | First North Cove page: AFFECTED + 49 AT | NX-T3, NX-T4 |
| F-11 | No client-side visible-graph budget: repeated expansion accumulates without limit | Gap | `graph-state.ts` `mergeExpansion` has no cap | NX-T1, NX-T5 |
| F-12 | Keyboard: graph nodes are focusable, but Enter does not open the inspector | Defect (accessibility) | `app-audit.json`: `keyboardNodeFocusable: true`, `keyboardEnterOpensInspector: false` | NX-T7 |
| F-13 | React logs style-conflict errors (`border` vs `borderLeft` on node cards) during e2e runs | Defect (minor) | 4 `console.error` lines in `_baseline/e2e.log` | V2-T0.4 |
| F-14 | Each node selection makes the inspector call `expand(limit=1)`, which runs 3 queries, just to get degree counts | Inefficiency | `Inspector.tsx` line 83 | NX-T6 |
| F-15 | One AbortController is shared by all explorer actions: an expansion cancels an in-flight path search, and vice versa | Design gap | `ExplorerView.tsx` line 38 | NX-T1 |
| F-16 | The server cannot interrupt a running Relate query. Cancellation is checked before and after the query, and the 5 s statement timeout bounds it | Limitation (documented) | `server/relate/store.ts` `runTemplate` | Documented in NX-D§7; timeout UX in NX-T14 |
| F-17 | Hidden nodes cannot be listed or unhidden, except through Back | Gap | `graph-state.ts` `hide` | NX-T10 |
| F-18 | Temporal comparison covers manufacture declarations only, first version versus last; there are no property or product diffs | Gap | `service.ts` `temporal` | TE-T4 |
| F-19 | `tests/e2e/explorer.spec.ts` writes screenshots into the tracked `docs/product-excellence/screenshots/`, so every e2e run dirties the working tree | Defect (test hygiene). A later code task fixes it. The test was not changed in the planning or correction passes | Observed in this audit: 5 files rewritten, then restored | V2-T0.4 (until then: V2-D§15 step 4) |
| F-20 | No URL state: reloading the page loses the graph | Gap | No hash routing in `App.tsx` | IW-T5 |
| F-21 | FEI search matches only the exact 10-digit stored form, so the commonly printed `1025114` does not find `0001025114` | Defect | `ex_search_establishment` uses `n.fei=$q` | NX-T2 |
| F-22 | Events are not searchable, although event names carry site names (for example "Baxter North Cove") | Gap | No `ex_search_event` template | NX-T2 |

## 5. What is incomplete relative to the V2 brief (not defects)
Grouped hub neighbourhoods; path kinds and modes; visible budgets; inspector provenance (which query brought an element in); labeler × site matrix; shared sites between two labelers; multi-site product list; temporal search, property diff and all-operations diff; snapshot mode inside the temporal view; workspace, evidence tray and brief; an accessible List view; a design-token system covering Guided.

## 6. Conclusion
The vNext code is a sound base. It has bounded, typed, read-only queries that return real data and correct counts. V2 should **extend and refactor** it (V2-D§4), not replace it.

| Type | Findings |
|---|---|
| Defects | F-01, F-02, F-04, F-05, F-06, F-07, F-08, F-10, F-12, F-13, F-19, F-21 |
| Latent defect | F-03 |
| Gaps | F-09, F-11, F-15, F-17, F-18, F-20, F-22 |
| Inefficiency | F-14 |
| Limitation (documented) | F-16 |

Each finding has a fixing task in the register above.
