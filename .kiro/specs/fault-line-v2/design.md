# Design Document — Fault Line V2 (parent programme design)

## V2-D§1 Overview
V2 keeps the existing architecture and extends the vNext explorer module rather than replacing it:
- web: React 19 + Vite;
- server: Hono;
- graph engine: embedded Relate 1.5.0, opened read-only, one connection, 5 s statement timeout.

Child designs:
- #[[file:../fault-line-v2-design-system/design.md]]
- #[[file:../fault-line-v2-network-explorer/design.md]]
- #[[file:../fault-line-v2-concentration/design.md]]
- #[[file:../fault-line-v2-temporal-evidence/design.md]]
- #[[file:../fault-line-v2-investigation-workspace/design.md]]

These links are relative between sibling folders in the repository-canonical `.kiro/specs/`.

## V2-D§2 Architecture
```text
Browser (loopback, same origin)
  AppShell (DS) ── views: Guided (existing) | Explorer (NX) | Concentration (MC) | Label versions (TE) | Workspace + Brief (IW)
    data/client.ts  per-channel AbortController + sequence guard; TanStack Query cache keyed by store hash
    state/*         pure graph model, history, budget; separate selection store
    workspace/*     localStorage + JSON export (never sent to the server)
        │ GET /api/explore/*  (Zod strict; no Cypher)
Server (Hono, 127.0.0.1)
  /api/health, /api/guided, /api/investigations/*  (existing, unchanged)
  /api/explore/* ── search · node · edge · neighbourhood · group · path · concentration/* · temporal/*
    provenance.ts   Provenance DTO for every response (V2-D§6)
    cache.ts        LRU per process, keys include store hash (V2-D§8)
    templates.ts    fixed Cypher, bound parameters
        │ runTemplate(id, params, signal)   (existing server/relate/store.ts)
Relate 1.5.0 embedded ── data/faultline.rl  (readOnly, SHA-256 verified at start-up)
```

## V2-D§3 Graph technology
- **Renderer:** React Flow 13 is retained provisionally (D-02). The V2.1 work first implements:
  - server-side presentation grouping;
  - stable node and edge objects, with selection isolated from graph data;
  - zoom-driven LOD.
  
  The renderer choice is reconsidered only if the real implementation fails the V2-R5 budgets at the V2.1 gate.
- **Fallback:** Cytoscape.js remains a documented fallback candidate only (D-03). Sigma.js is not selected (D-04).
- **Layered layouts:** these use the existing deterministic layered algorithm (`web/src/explore/layout.ts` `layered()`), measured at ≤ 43 ms for 500 nodes. `@dagrejs/dagre` is not a dependency (D-05). An optional, isolated, non-runtime visual comparison may be run under NX-T11.
- **Evidence:** `research/fault-line-v2/06-graph-performance-benchmark.md` §4 and `07-graph-architecture-decision.md`. The ADR's Dagre adoption is superseded by D-05.

## V2-D§4 Module boundaries and migration of vNext code
| vNext file | V2 destination | Note |
|---|---|---|
| `server/explore/templates.ts` | same file, extended | Existing `ex_*` templates are kept until their routes are retired (Q-08) |
| `server/explore/service.ts` | split into `search.ts`, `neighbourhood.ts`, `paths.ts`, `concentration.ts`, `temporal.ts` | Per-feature modules. Inline caveat strings move to the V2-D§13 catalogue |
| `server/explore/serialize.ts` | kept | Node and edge DTOs |
| `server/explore/routes.ts` | extended | Strict schemas per route |
| `shared/explore.ts` | `shared/explore/core.ts` (+ re-export) | Contract split per feature |
| `web/src/explore/graph-state.ts` | `web/src/explore/state/model.ts` | Pure actions |
| `web/src/explore/layout.ts` | `web/src/explore/layout/*.ts` | The existing radial, layered and force algorithms are kept |
| `web/src/explore/ExploreCanvas.tsx` | `web/src/explore/canvas/*` | Stable objects, LOD |
| `web/src/explore/Inspector.tsx` | `web/src/explore/inspector/*` | Node, edge and group inspectors |
| `web/src/explore/ConcentrationView.tsx` | `web/src/concentration/*` | Tabs |
| `web/src/explore/TemporalView.tsx` | `web/src/temporal/*` | Dual-lane timeline |
| `web/src/index.css` `.fl-*` | `web/src/design/*` in `@layer components` | Root cause of F-04 |

## V2-D§5 Contract conventions
- **Keys:**
  - stored nodes `n<id>`;
  - stored relationships `r<id>`;
  - presentation groups `g:<nodeKey>:<signature>`;
  - presentation connectors `c:<nodeKey>:<signature>`.
  
  Store IDs are stable because the store is immutable.
- **Fields and dates:**
  - DTO fields are camelCase.
  - Dates are ISO `YYYY-MM-DD` strings, converted by `serialize.ts` from Relate date values.
  - Absent properties are omitted, so the UI shows "not stored".
  - Stored nulls are kept as `null`.
- **Closed enums:**
  - `EntityLabel` (10);
  - `RelationshipType` (12);
  - `Operation` (10);
  - `PathMode` (3);
  - `VersionScope` (5);
  - `RegistrationBasis` (2);
  - `RegistrantStatus` (3);
  - `EvidenceCategory` (6);
  - `DerivedSubtype` (3).

## V2-D§6 Provenance model (shared DTO, `shared/explore/provenance.ts`)
```ts
type VersionScope = "ALL_STORED_VERSIONS" | "CURRENT" | "NORTH_COVE_ASOF_2024_09_25" | "EXPLICIT_VERSION_PAIR" | "NOT_APPLICABLE";
type RegistrationBasis = "DECRS_2026_12_04" | "NOT_INCLUDED";
interface Provenance {
  route: string;                       // e.g. "/api/explore/neighbourhood"
  template: string | string[];         // every contributing template id
  params: Record<string, string | number | boolean | null | string[] | number[]>; // validated values only
  requestedAt: string;                 // ISO timestamp when the server began the query
  ms: number;                          // elapsed query time
  storeSha256: string;
  versionScope: VersionScope;          // never null
  versionPair?: { earlier: string; later: string }; // label-version keys, required iff EXPLICIT_VERSION_PAIR
  registrationBasis: RegistrationBasis;// DECRS_2026_12_04 iff the returned content contains registration information (rule below)
  grains: Record<string, string>;      // column -> fixed grain definition; {} when no counts
}
```
**Registration-basis rule.** `registrationBasis` describes what the response actually returns, not what was requested:
1. It is `DECRS_2026_12_04` if and only if the returned content contains **registration information** (parent glossary): a `REGISTERED_BY` relationship; a count, preview row, summary bucket, group or path step of `REGISTERED_BY` relationships; a registrant reached through `REGISTERED_BY`; or a registrant status. Otherwise it is `NOT_INCLUDED`.
2. A part of a response that failed or is unavailable (for example a search preview with `status: "unavailable"`) contributes nothing. It SHALL NOT make the basis `DECRS_2026_12_04`, and its UI SHALL NOT show FS-05 or FS-25.
3. Stored establishment identity properties (`fei`, `decrs_name`, `address`, `country`, `identity_basis`) and `Organization.source` are element properties. They do not set the basis; their source is shown by the stored `identity_basis` or `source` value.
4. The rule is implemented once, as the pure function `registrationBasisFor({ relationshipTypes, includesRegistrantStatus })` in `server/explore/provenance.ts`. Each route passes the relationship types and registrant fields it actually returns. The rule applies equally to the vNext routes while they exist (V2-T0.2).
5. Fixed statements follow V2-R2.2: FS-25 with any content from a `DECRS_2026_12_04` response; FS-05 beside relationship-level registration content; FS-01 beside status-level registrant content.

Scope and registration basis per route:

| Route | Version scope | Registration basis (rule above) |
|---|---|---|
| search | `ALL_STORED_VERSIONS` | `DECRS_2026_12_04` if any returned preview with `status: "ok"` contains a `REGISTERED_BY` row; otherwise `NOT_INCLUDED`. An unavailable preview contributes nothing |
| node | `NOT_APPLICABLE`, except a LabelVersion node, which carries its own version and current flag | `DECRS_2026_12_04` if the returned relationship summary contains a `REGISTERED_BY` row; otherwise `NOT_INCLUDED` |
| edge | `NOT_APPLICABLE` | `DECRS_2026_12_04` if the edge type is `REGISTERED_BY`; otherwise `NOT_INCLUDED` |
| neighbourhood, group, path | `ALL_STORED_VERSIONS` | `DECRS_2026_12_04` if any returned bucket, member edge or path step is `REGISTERED_BY`; otherwise `NOT_INCLUDED` |
| concentration/sites, site, shared, registrant-classes | `CURRENT` | `DECRS_2026_12_04` (each returns registrant status) |
| concentration/site/evidence, matrix, multisite | `CURRENT` | `NOT_INCLUDED` (no registrant data returned) |
| temporal/documents | `ALL_STORED_VERSIONS` | `NOT_INCLUDED` |
| temporal/compare | `EXPLICIT_VERSION_PAIR` with both version keys (`NOT_APPLICABLE` for a one-version document) | `NOT_INCLUDED` (TE-R5.3 shows stored identity properties only) |
| temporal/snapshot | `NORTH_COVE_ASOF_2024_09_25` (compared with current) | `NOT_INCLUDED` |

On the client, each stored element keeps `firstSeen: Provenance`. Captured Workspace evidence stores the response `Provenance` verbatim, plus `capturedAt` (IW-D§2). The UI shows the scope in plain words: "All stored label versions", "Current label versions", "North Cove as-of 2024-09-25 vs current", "Versions v{a} and v{b}". The UI also shows "Registration basis: DECRS 2026-12-04, current only" when it applies.

## V2-D§7 Error model and cancellation
`ApiError` codes are as in V2-R3.5. Server-side mapping:
- a Zod failure → 400;
- an `ExploreError` → 400 or 404;
- a Relate timeout (detected from the `queryAsync` error) → 503 `QUERY_TIMEOUT` with `Retry-After: 1`;
- any other failure → 503 `QUERY_FAILED`;
- a client abort → no body.

On the client, the channel model (NX-D§7) applies. Errors are shown with the DS ErrorBanner, and existing graph and table state is kept.

## V2-D§8 Caching
- **Server:** an LRU of 256 entries. The key is `storeSha256 + "|" + sorted template IDs + "|" + canonical JSON of validated params + "|" + versionScope`.
- **Client:** TanStack Query with `staleTime: Infinity` and `gcTime` 30 min. The key is `[route, canonical params, storeSha256]`.
- **Why this is safe:** `openStore` refuses to start on any hash or fingerprint mismatch (`server/relate/store.ts`). Including the hash also prevents collisions if a different store is ever configured. A unit test asserts that two different hashes with identical template and params produce different keys (V2-T0.2).

## V2-D§9 Performance design
- Budgets in V2-R5 come from research file 06.
- Mechanisms:
  - grouping, so fewer elements are drawn;
  - LOD, so nodes are cheaper and readable;
  - stable objects plus CSS dimming, so selection costs O(k);
  - `onlyRenderVisibleElements` above 120 nodes;
  - incremental placement, with no relayout on expansion;
  - server caching;
  - per-channel cancellation.
- Each phase gate re-measures with the `_bench` method, adapted to drive the real explorer build, and records the result in `docs/product-excellence/v2-performance-report.md`.

## V2-D§10 Security design
- No new write path.
- GET-only explore routes with strict schemas, and fixed templates only.
- Loopback bind.
- No external fetches at runtime.
- The brief is escaped and contains no script.
- Workspace data stays local.
- A dependency licence gate applies to any future proposal (V2-R4.7).
- Existing protections are unchanged: key redaction and the body size limit on POST routes.

## V2-D§11 Testing strategy
| Layer | Tool | Store | Examples |
|---|---|---|---|
| Unit | Vitest | none | identifier detection, signature grammar, first-ring allocation, path classification, category mapping, model actions, history, layout determinism, diff, CSV, escaper, schema, cache keys |
| Data/API | Vitest + Hono `app.request` | **real** | counts in research file 08; paths in NX-D§12; MC and TE totals; registrant states; validation |
| UI isolated | Playwright + `tests/ui/mock-api.ts` | mocked | component states, edge cases (nulls, timeouts, > 24 buckets) |
| E2E | Playwright + `tests/e2e/stack.ts` | **real** | search → graph → inspect → path → concentration → temporal → workspace |
| Regression | existing suites | real | G1–G4, security, clean clone |
| Performance | `_bench` method | real fixtures, plus labelled synthetic ones | V2-R5 tables |
| Wording | Vitest + Playwright text scan | real | V2-R2.1 with the exact allowlist (V2-D§13) |

## V2-D§12 Risks addressed by design
| Risk | Addressed by |
|---|---|
| Over-reading paths | path kinds; paths are derived results |
| Hub unreadability | grouping, LOD, the 24-element first ring |
| Filter and pagination drift | signature-keyed paging |
| Stale responses | sequence guard |
| Partial graph read as complete | banner, badges, separate counts |
| Colour-only meaning | icons, dashes, text badges |
| Ambiguous time basis | explicit version scope |
| Ambiguous registrant state | three-state status |
| Scope creep | gates and the deferred list |

## V2-D§13 Fixed-statement catalogue and exact wording allowlist
All fixed product wording is defined once and referenced by ID and constant name.
- **Existing constants** stay where they are: `shared/semantics.ts` and `shared/explore.ts`.
- **New constants** are added by V2-T0.3 to `shared/explore/statements.ts` as `EXPLORE_NOTES`.
- **Rendering:** each fixed statement is rendered through one component (`<FixedStatement id>`) or one helper, so that its text forms a complete, separate text block. Templates with `{placeholders}` contain no banned term and are therefore never allowlisted.

| ID | Constant | Exact text | Status | Used by | Allowlisted |
|---|---|---|---|---|---|
| FS-01 | `SEMANTICS_NOTES.registration` | current registration, not ownership | existing | V2-R2.2 (status level), MC-R1.5, MC-R2.3, MC-R7.2, IW-R7.3 | **yes** |
| FS-02 | `SEMANTICS_NOTES.differentRegistrant` | a different current registrant is not proof of independent ownership or supply | existing | MC-R7.2 | **yes** |
| FS-03 | `SEMANTICS_NOTES.alternativeSite` | an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability | existing | V2-R2.4, MC-R6.2 | **yes** |
| FS-04 | `SHORTAGE_NOTE` | A shortage record is a dated public signal (posted date). It does not state a cause, and it does not link to a site. | existing | V2-R2.5, NX-R6.3 | no (no banned term) |
| FS-05 | `RELATIONSHIP_MEANING.REGISTERED_BY` | The establishment's current registration names this organization. This is current registration, not ownership. | existing | V2-R2.2 (relationship level), NX-R1.3, NX-R5.5, NX-R6.2, NX-R6.3, IW-R7.3 | **yes** |
| FS-06 | `RELATIONSHIP_MEANING.AT` | A manufacturing-or-other declaration names this establishment as the location. A declaration is not proof of active production. | existing | NX-R6.3 | no |
| FS-10 | `EXPLORE_NOTES.temporalDeclarationAbsence` | A declaration absent from the later stored version is not declared in that version. The data does not say why, and this absence does not show that production stopped or moved. | new (V2-T0.3) | TE-R5.4, TE-R9.2 | **yes** |
| FS-11 | `EXPLORE_NOTES.concentrationCounts` | Counts describe declarations in current label versions, not production, capacity or inventory. | new | MC-R2.3 | **yes** |
| FS-12 | `EXPLORE_NOTES.concentrationNotScore` | Declared-site concentration is not a risk score and does not show dependency or independence of supply. | new | MC-R2.3 | **yes** |
| FS-13 | `EXPLORE_NOTES.datedEventRecord` | This is a dated event record. It does not state a cause. | new | NX-R5.5, NX-R6.3 | no |
| FS-14 | `EXPLORE_NOTES.noStoredPath` | Absence of a stored path is not evidence of absence. | new | NX-R5.6, DS-R8.3 | no |
| FS-15 | `EXPLORE_NOTES.otherOperation` | Declared operation: {operation}. This is not a manufacture declaration. | new (template) | NX-R5.5 | no |
| FS-16 | `EXPLORE_NOTES.groupNotStored` | This group summarises stored relationships. It is not a stored entity. | new | NX-R3.5 | no |
| FS-17 | `EXPLORE_NOTES.partialGraph` | Partial graph: {nodes} nodes have {relationships} relationships not loaded. Not a complete network. | new (template) | DS-R8.2, NX-R11.1 | no |
| FS-18 | `EXPLORE_NOTES.noSharedSite` | No shared declared manufacturing establishment found in the packaged store. | new | MC-R5.2 | no |
| FS-19 | `EXPLORE_NOTES.temporalCoverage` | The packaged store holds {n} stored version(s) of this document. DailyMed may hold more; intermediate versions are not compared. | new (template) | TE-R2.1 | no |
| FS-20 | `EXPLORE_NOTES.temporalSingleVersion` | Only one version is stored, so no comparison is possible. | new | TE-R2.2 | no |
| FS-21 | `EXPLORE_NOTES.asofRule` | As-of rule: the highest version published on or before 2024-09-25, within the North Cove scan scope only. | new | TE-R7.2 | no |
| FS-22 | `EXPLORE_NOTES.briefUnknowns` | This data does not establish production, capacity, inventory, ownership, independent supply or clinical substitutability. | new | IW-R7.2 | **yes** |
| FS-23 | `EXPLORE_NOTES.registrantNotInDecrs` | Not in current DECRS (2026-12-04): no current registration record is stored for this establishment. | new | V2-R2.2 (status level), MC-R1.5, MC-R7.1 | no |
| FS-24 | `EXPLORE_NOTES.registrantUnresolved` | Registration unresolved in the packaged graph. | new | V2-R2.2 (status level), MC-R1.5 | no |
| FS-25 | `EXPLORE_NOTES.registrationBasis` | Registration basis: DECRS 2026-12-04, current only. | new | V2-R2.2, V2-R2.8, NX-R1.3, NX-R2.1, NX-R5.5, NX-R6.2, NX-R6.3, MC-R1.5, MC-R7.2, IW-R7.3 | no |
| FS-26 | `EXPLORE_NOTES.pathExcludedTypes` | Paths never traverse CONTAINS, HAS_PACKAGE or FOR_PACKAGE relationships. | new | NX-R5.2 | no |
| FS-27 | `EXPLORE_NOTES.declarationNotProduction` | A declaration is not proof of active production. | new | NX-R6.2 | no |
| FS-28 | `EXPLORE_NOTES.labelerNotStored` | Labeler not stored for this label version. | new | MC-R2.5, NX-R3.3 | no |
| FS-29 | `EXPLORE_NOTES.searchMoreResults` | More results available — refine your query. | new | NX-R1.3 | no |
| FS-30 | `EXPLORE_NOTES.previewUnavailable` | Preview unavailable. | new | NX-R1.3 | no |

**Allowlist (exact, complete):** FS-01, FS-02, FS-03, FS-05, FS-10, FS-11, FS-12 and FS-22. Nothing else. The allowlist is the set of the constants' values, compared to a visible text block by exact equality after collapsing whitespace. It does not use substrings, tokens, case folding or prefixes. Any edit to an allowlisted constant changes the allowlist automatically. The wording test also asserts that the allowlist size is 8, so an addition is a reviewed change.

**Required test cases (V2-T0.3)** for every allowlisted statement S:
1. S alone → pass.
2. S with an appended affirmative clause in the same text block (for example S + " Production stopped at this site.") → fail.
3. S with one word altered or a negation removed (for example "…this absence shows that production stopped or moved.") → fail.
4. S in different letter case → fail.
5. Affirmative stand-alone variants → fail. Examples: "Production stopped.", "The site moved production.", "Baxter's ownership of the site", "redundant supply", "risk score 7".

## V2-D§14 Evidence-category mapping
Six top-level categories (V2 glossary). Category 2 has three subtypes.

| Item kind | Source / condition | Category | Subtype |
|---|---|---|---|
| node | label ∈ {Shortage, Event} | `EXTERNAL_SOURCE_FACT` | — |
| node | any other label | `DIRECT_FACT` | — |
| edge | type ∈ {FOR_PACKAGE, AFFECTED} (relationships of Shortage and Event records) | `EXTERNAL_SOURCE_FACT` | — |
| edge | any other type | `DIRECT_FACT` | — |
| path | any traversal result, whatever its elements | `DERIVED_GRAPH_RESULT` | `PATH` |
| evidence row (MC-R3.2 pattern match) | a matched label → version → declaration → site (→ product) chain | `DERIVED_GRAPH_RESULT` | `PATH` |
| aggregate | count, ranking row, matrix cell, shared-site row, multi-site row | `DERIVED_GRAPH_RESULT` | `AGGREGATE` |
| comparison | version comparison, snapshot comparison row | `DERIVED_GRAPH_RESULT` | `COMPARISON` |
| finding | analyst-written | `INTERPRETATION` (default), `UNKNOWN` or `DATA_LIMITATION` | — |
| fixed system statement | FS-22 and the limitation statements in the brief | `UNKNOWN` (FS-22) or `DATA_LIMITATION` | — |

**Rules:**
- A path, evidence row or comparison is never `DIRECT_FACT`, even if every constituent element is stored.
- A derived result that includes external-source elements is flagged `includesExternalSource: true`.
- The analyst cannot change an assigned category to `DIRECT_FACT` or `DERIVED_GRAPH_RESULT`.
- The mapping is one pure function, `categoryFor(kind, detail)` in `shared/workspace.ts`. Its table-driven test covers every row above, and asserts that `path`, `evidence row` and `comparison` never yield `DIRECT_FACT`.

## V2-D§15 Gate procedure
Every phase gate task follows this procedure and writes a section in `docs/product-excellence/v2-gates.md`.
1. **Prerequisites:** all tasks of the phase are checked complete, with their completion evidence recorded.
2. **Pre-checks:** record the branch, HEAD, `git status --short`, and `sha256sum data/faultline.rl`, which must equal `cc2b8fb9…1d0c`.
3. **Commands:**
   - `npm run build`
   - `npm run lint`
   - `npm run typecheck`
   - `npm test`
   - `npm run test:e2e`
   - `bash scripts/clean-clone-test.sh --worktree`
   
   Record pass/fail and test counts for each.
4. **Screenshot protection:** until V2-T0.4 fixes F-19, run `git status --short docs/product-excellence/screenshots/` before and after `npm run test:e2e`. Restore **only** files the test run changed, using `git restore -- <file>`, and record which files they were. After V2-T0.4, any change to that folder during a test run fails the gate.
5. **Phase checklist:** run the phase checklist in `docs/product-excellence/v2-acceptance-strategy.md` §3 and record each item as pass, fail or not applicable, with evidence.
6. **Archive:** demo-state screenshots for the phase at 1280×720, 1440×900 and 1920×1080 go to `docs/product-excellence/screenshots/v2/<phase>/`. This is the only time archived screenshots change. Measurements for the phase's V2-R5 items go to `docs/product-excellence/v2-performance-report.md`.
7. **Post-checks:** record the store hash again (it must be unchanged), plus G1–G4 results and `git status --short`.
8. **Decision:** PASS only if every checklist item passes, every command passes and the hash is unchanged. Otherwise FAIL: list the blocking findings and create fix tasks in the same phase. A FAIL blocks every task of the next phase.
9. No commit is made by the agent. The owner reviews the gate record and decides on any commit (Q-10).
