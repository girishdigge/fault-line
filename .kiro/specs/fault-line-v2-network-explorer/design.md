# Design Document — Fault Line V2: Network Explorer (NX)

**Decision context:**
- Renderer: React Flow 13 is retained provisionally (D-02), with selection isolation, LOD and server-side grouping. The renderer is reconsidered only if the real implementation fails V2-R5 at the V2.1 gate.
- Layered layouts: the existing deterministic layered algorithm. Dagre is not approved (D-05).
- Budgets and accounting: parent V2-R5.4.

## NX-D§1 Module layout
```
server/explore/
  templates.ts        all fixed Cypher (existing file, extended)
  serialize.ts        store value → DTO (existing)
  provenance.ts       Provenance builder (parent V2-D§6)
  search.ts           NX-R1 identifier detection, search, batched previews
  neighbourhood.ts    NX-R3 summary, facets, group pages
  paths.ts            NX-R5 modes, allShortestPaths, classification
  cache.ts            LRU (shared with MC/TE; key includes store hash, V2-D§8)
  routes.ts           Zod-validated GET routes (existing, extended)
shared/explore/
  core.ts             ExploreNode, ExploreEdge, RelationshipType, RELATIONSHIP_MEANING (moved from shared/explore.ts; re-exported)
  provenance.ts       Provenance, VersionScope, RegistrationBasis, ApiError
  statements.ts       EXPLORE_NOTES (FS-10…FS-30; V2-D§13)
  neighbourhood.ts    GroupSignature, SummaryBucket, NeighbourhoodSummary, GroupPage, allocateFirstRing()
  paths.ts            PathMode, PathKind, PathResult
web/src/explore/
  state/model.ts      GraphModel and pure actions (open, addSummary, addDeferredGroup, addGroupPage, collapse, hide, unhide, setPath, setFilters, relayout)
  state/history.ts    undo/redo stack (≥ 50 snapshots, structural sharing)
  state/budget.ts     visual budget accounting, reservation, refusal reasons
  state/selection.ts  separate selection/hover store (useSyncExternalStore)
  data/client.ts      typed fetchers; per-channel AbortController plus sequence guard
  data/queries.ts     TanStack Query wrappers (staleTime Infinity; key includes store hash)
  layout/radial.ts, layout/layered.ts (existing algorithm), layout/force.ts, layout/place.ts (incremental placement)
  canvas/Canvas.tsx, canvas/nodes/*.tsx (per type plus GroupNode), canvas/edges/*.tsx (incl. ConnectorEdge), canvas/lod.ts
  panels/SearchBox.tsx, Filters.tsx, Legend.tsx, HiddenList.tsx, MoreGroups.tsx, HistoryPanel.tsx, StatusBar.tsx, PathPanel.tsx, BudgetNotice.tsx
  inspector/NodeInspector.tsx, EdgeInspector.tsx, GroupInspector.tsx, PropertyTable.tsx, ProvenanceBlock.tsx
  a11y/ListView.tsx, a11y/announce.ts
  handoff.ts          openInExplorer({ focus, path?, origin })
  ExplorerView.tsx    composition only
```
The vNext files are refactored into this layout, not duplicated: `ExplorerView.tsx`, `ExploreCanvas.tsx`, `Inspector.tsx`, `graph-state.ts`, `layout.ts`, `visual.ts` and `api.ts`. The vNext tests (`tests/backend/explore.test.ts`, `tests/e2e/explorer.spec.ts`) are kept and updated.

## NX-D§2 Contracts
```ts
// Provenance, VersionScope, RegistrationBasis, ApiError: parent V2-D§6 (shared/explore/provenance.ts).

// search
interface RelationshipPreview { type: RelationshipType; direction: "in" | "out"; neighbour: EntityLabel; count: number; meaning: string /* RELATIONSHIP_MEANING[type]; for REGISTERED_BY this is FS-05 */; statementIds: string[] /* ["FS-05", "FS-25"] when type = REGISTERED_BY, otherwise [] */ }
type PreviewState =
  | { status: "ok"; scope: "ALL_STORED_VERSIONS"; total: number; rows: RelationshipPreview[] /* every (type, direction, neighbour) bucket of the hit: at most 6 under the stored schema, measured maximum 5; no top-N cut */; includesRegistration: boolean /* rows.some(r => r.type === "REGISTERED_BY") */ }
  | { status: "unavailable"; statementId: "FS-30" } /* no rows, no counts, no registration statements; never implies registration data was retrieved */;
interface SearchHit { node: ExploreNode; matchedOn: "DUNS" | "FEI" | "NDC" | "NDC prefix" | "package NDC" | "set ID" | "label-version ID" | "event ID" | "name" | "address"; preview: PreviewState }
interface SearchResponse { query: string; detected: "DUNS" | "FEI" | "NDC" | "PACKAGE_NDC" | "SET_ID" | "LVID" | "TEXT"; groups: { label: EntityLabel; hits: SearchHit[] /* ≤ 8 */; moreAvailable: boolean /* sentinel row present; never a number */ }[]; provenance: Provenance /* template: the search templates and the preview templates whose results are included (a failed preview template is not listed); registrationBasis: DECRS_2026_12_04 iff some hit has preview.status = "ok" && preview.includesRegistration, else NOT_INCLUDED (V2-D§6 rule) */ }

// neighbourhood
type Facet = { kind: "operation"; value: Operation } | { kind: "operation+labeler"; operation: Operation; labeler: string | null /* nKey, or null = labeler not stored */ } | { kind: "current"; value: boolean };
interface GroupSignature { type: RelationshipType; direction: "in" | "out"; neighbour: EntityLabel; facet: Facet | null }
interface SummaryBucket { signature: GroupSignature; sigKey: string; title: string; count: number }
interface FirstRing { inline: { bucket: string; nodes: ExploreNode[]; edges: ExploreEdge[] }[]; groups: SummaryBucket[]; deferred: SummaryBucket[]; slotsUsed: number /* ≤ 24 */ }
interface NeighbourhoodSummary { center: ExploreNode; totalRelationships: number; buckets: SummaryBucket[] /* ≤ 40 */; bucketsTruncated: boolean; firstRing: FirstRing; provenance: Provenance }
interface GroupPage { group: string; nodes: ExploreNode[]; edges: ExploreEdge[]; total: number; offset: number; returned: number; truncated: boolean; provenance: Provenance }

// paths
type PathMode = "manufacturing" | "declaration" | "evidence";
type PathKind = "MANUFACTURING_DECLARATION" | "DECLARATION" | "LABELING" | "REGISTRATION" | "REGULATORY_EVENT" | "GENERAL_CONNECTIVITY";
interface PathStep { edge: ExploreEdge; from: string; to: string; traversed: "forward" | "backward"; category: EdgeCategory; statementIds: string[] /* FS ids shown with this step */ }
interface PathResult { kind: PathKind; operations: Operation[]; nodes: ExploreNode[]; steps: PathStep[]; length: number; includesExternalSource: boolean }
interface PathResponse { from: ExploreNode; to: ExploreNode; mode: PathMode; allowedTypes: RelationshipType[]; maxHops: 6; paths: PathResult[]; morePossible: boolean; evidenceCategory: "DERIVED_GRAPH_RESULT"; derivedSubtype: "PATH"; provenance: Provenance }
```
`Operation` is the closed enum of the 10 operations in the store (research file 08 §3). `bucketsTruncated` is true when the summary returned 40 buckets plus a sentinel row.

## NX-D§3 Routes
| Route | Validation | Templates | Bounds | Scope / registration basis |
|---|---|---|---|---|
| `GET /api/explore/search?q&types` | `q`: 2–80 printable characters; `types` ⊂ searchable labels | `nx_search_<label>` (one per label, plus an identifier fast path) and `nx_preview_<label>` (one batched preview per label with hits) | 8 hits per type + 1 sentinel; preview `$ids` ≤ 8 per query; ≤ 48 preview rows per query | `ALL_STORED_VERSIONS` / `DECRS_2026_12_04` iff a returned `ok` preview contains a `REGISTERED_BY` row, else `NOT_INCLUDED`; unavailable previews contribute nothing |
| `GET /api/explore/node/:key` | `^n\d{1,9}$` | `ex_node` (existing) + `nx_summary_generic` | 1 | `NOT_APPLICABLE` / `DECRS_2026_12_04` iff the returned summary contains a `REGISTERED_BY` row, else `NOT_INCLUDED` |
| `GET /api/explore/edge/:key` | `^r\d{1,9}$` | `nx_edge` | 1 | `NOT_APPLICABLE` / `DECRS_2026_12_04` iff the edge is `REGISTERED_BY`, else `NOT_INCLUDED` |
| `GET /api/explore/neighbourhood?id&rels` | key; `rels` ⊂ RelationshipType | `nx_summary_generic` + the facet template for the node label + `nx_group_*` pages for inline buckets | ≤ 40 buckets (+1 sentinel); first ring ≤ 24 visual node elements | `ALL_STORED_VERSIONS` / `DECRS_2026_12_04` iff a returned bucket or inline edge is `REGISTERED_BY`, else `NOT_INCLUDED` |
| `GET /api/explore/group?id&sig&offset&limit` | key; `sig` parsed by a strict grammar into GroupSignature (enums only); limit 1–50 | `nx_group_generic` or `nx_group_<facet>` + a count template | ≤ 50 per page | `ALL_STORED_VERSIONS` / `DECRS_2026_12_04` iff the group's relationship type is `REGISTERED_BY`, else `NOT_INCLUDED` |
| `GET /api/explore/path?from&to&mode` | keys differ; mode enum | `nx_path_manufacturing`, `nx_path_declaration`, `nx_path_evidence` | ≤ 3 paths (+1 sentinel); ≤ 6 hops | `ALL_STORED_VERSIONS` / `DECRS_2026_12_04` iff a returned path step is `REGISTERED_BY`, else `NOT_INCLUDED` |
| `GET /api/explore/expand` (vNext) | kept until NX-T4 replaces its consumers, then removed with its tests updated in the same task (Q-08) | `ex_expand` | 50 | `ALL_STORED_VERSIONS` / `DECRS_2026_12_04` iff the returned edges **or** returned degree-summary rows contain `REGISTERED_BY`; otherwise `NOT_INCLUDED` (computed by the shared `registrationBasisFor()` rule in V2-D§6). A relationship-filtered response can therefore carry the DECRS basis without any `REGISTERED_BY` edge: `expand?id=n898&rels=AT&limit=5` returns only `AT` edges, but its degree summary includes a `REGISTERED_BY` row (V2-T0.2 g) |

**Signature grammar:** `t=<TYPE>;d=<in|out>;l=<Label>[;op=<operation-slug>][;lab=<nKey|none>][;cur=<0|1>]`. An unknown token or any value outside its enum gives 400.

**Preview performance:** a batched preview over 8 hub establishments (including Hospira, 960 relationships, and North Cove, 878) took a 13 ms median. Eight products took 1 ms. An ingredient plus two label-version hubs took 6 ms. Source: correction-pass probe, recorded in the correction report. A search response therefore makes at most 2 queries per returned entity type (search + preview), and at most 14 in total.

## NX-D§4 Templates (validated read-only on the packaged store; `research/fault-line-v2/_audit/probe-templates.log` and the correction report)
- **`nx_preview_<label>`:** `MATCH (n:<Label>) WHERE id(n) IN $ids MATCH (n)-[r]-(m) RETURN id(n) AS id, type(r) AS t, id(startNode(r))=id(n) AS out, labels(m)[0] AS l, count(*) AS c ORDER BY id, c DESC LIMIT 48`. `$ids` holds the hit keys returned by the same request (≤ 8). Under the stored schema a node has at most 6 buckets (LabelVersion; measured maximum 5), so 48 rows cover every bucket of 8 hits. On executor failure, every hit of that type gets `preview: { status: "unavailable", statementId: "FS-30" }`, and that type contributes nothing to `registrationBasis`. `REGISTERED_BY` rows occur only on Establishment (out) and Organization (in) hits, because the 408 stored `REGISTERED_BY` relationships all run Establishment → Organization.
- **`nx_summary_generic`:** `MATCH (n) WHERE id(n)=$id MATCH (n)-[r]-(m) WHERE size($rels)=0 OR type(r) IN $rels RETURN type(r) AS t, id(startNode(r))=id(n) AS out, labels(m)[0] AS l, count(*) AS c ORDER BY c DESC LIMIT 41`.
- **`nx_summary_est_at`** (Establishment ← AT, facet operation+labeler): `MATCH (e) WHERE id(e)=$id MATCH (e)<-[:AT]-(d:Declaration)<-[:DECLARES]-(lv:LabelVersion) OPTIONAL MATCH (lv)-[:LABELED_BY]->(o:Organization) RETURN d.operation AS op, id(o) AS oid, o.name AS labeler, count(DISTINCT d) AS c ORDER BY c DESC LIMIT 41`.
  - North Cove: 7 buckets whose counts sum to its 876 AT relationships.
  - Largest bucket counts per establishment: Apotheca (n950) 32, GLAND PHARMA (n888) 26, Pharma Nobis (n1146) 24.
- **`nx_summary_lv_declares`** (operation), **`nx_summary_org_labeled`** (`lv.is_current`) and **`nx_summary_product_for`** (operation) follow the same pattern.
- **`nx_group_est_at`:** `… WHERE d.operation=$op WITH r, d, o WHERE ($lab IS NULL AND o IS NULL) OR id(o)=$lab RETURN r, d ORDER BY id(d), id(r) SKIP $skip LIMIT $lim` (14 ms).
- **`nx_group_generic`:** `MATCH (n) WHERE id(n)=$id MATCH (n)-[r]-(m) WHERE type(r)=$t AND ((id(startNode(r))=id(n)) = $out) AND $l IN labels(m) RETURN r, m ORDER BY id(m), id(r) SKIP $skip LIMIT $lim`.
- **`nx_path_manufacturing`:** `MATCH (a) WHERE id(a)=$from MATCH (b) WHERE id(b)=$to MATCH p=allShortestPaths((a)-[:AT|DECLARES|FOR|LABELED_BY*..6]-(b)) WHERE all(x IN nodes(p) WHERE NOT x:Declaration OR x.operation='manufacture') RETURN nodes(p) AS ns, relationships(p) AS rs ORDER BY [x IN nodes(p) | id(x)] LIMIT 4` (9 ms).
- **`nx_path_declaration`** is the same without the predicate. **`nx_path_evidence`** uses the type set AT|DECLARES|FOR|LABELED_BY|LISTS|HAS_VERSION|NEXT_VERSION|REGISTERED_BY|AFFECTED.

Relationship types are fixed in template text, never parameters. All values are bound parameters.

## NX-D§5 Path classification (server, `paths.ts`, pure)
For each path, compute each step's category (declaration / label / registration / version / event / other) and collect the operations of Declaration nodes. Then classify:
1. `MANUFACTURING_DECLARATION`: every edge ∈ {AT, DECLARES, FOR, LABELED_BY} and every operation is manufacture.
2. `DECLARATION`: every edge ∈ that set, and at least one operation is not manufacture.
3. `REGISTRATION`: every edge is REGISTERED_BY.
4. `REGULATORY_EVENT`: every edge is AFFECTED, or AFFECTED plus declaration-chain edges only (the title states both).
5. `LABELING`: every edge ∈ {LABELED_BY, LISTS, HAS_VERSION, NEXT_VERSION}.
6. Otherwise `GENERAL_CONNECTIVITY`.

**Statements per step:**
- REGISTERED_BY: FS-05 and FS-25 (relationship level, V2-R2.2).
- AFFECTED: FS-13.
- A declaration whose operation is not manufacture: FS-15, with the operation filled in.

`traversed` records whether the path walks the edge with or against its stored direction. The UI always draws the stored direction. Every path result is `DERIVED_GRAPH_RESULT` / `PATH` (V2-D§14).

Unit tests are table-driven over the real examples in research file 08 §8 and NX-D§12.

## NX-D§6 Client state and budget accounting
### NX-D§6.1 Model
```ts
interface GraphModel {
  nodes: ReadonlyMap<string, { node: ExploreNode; firstSeen: Provenance }>;
  edges: ReadonlyMap<string, { edge: ExploreEdge; firstSeen: Provenance }>;
  groups: ReadonlyMap<string, { parent: string; bucket: SummaryBucket; loaded: number; members: ReadonlySet<string> }>;
  deferred: ReadonlyMap<string /* parent key */, SummaryBucket[]>;  // listed off-canvas, not drawn
  positions: ReadonlyMap<string, { x: number; y: number }>;
  hidden: ReadonlySet<string>; focus: string | null; layout: "radial" | "lr" | "tb" | "force";
  filters: { types: ReadonlySet<EntityLabel>; rels: ReadonlySet<RelationshipType> };
  path: PathResponse | null; origin: "search" | "preset" | "deeplink" | "concentration" | "temporal" | "guided" | null;
}
```
- **Actions** are pure functions `(model, payload) → model | Refusal`.
- **Reconciliation** is by key. A node or edge returned twice merges into one record. A group's `members` records keys already visible, and `loaded` counts unique members only.
- **Paging** is keyed by group key. The signature already contains the relationship filter, so an offset can never be reused across filters (NX-R4.5).
- **History** is a stack of `{ label, model }`, capped at 50 back and 50 forward. Maps are copy-on-write, so unchanged records are shared between snapshots.
- **Selection and hover** live in `state/selection.ts`, outside `GraphModel`. A selection change never creates a new model, never runs layout and never re-renders unchanged nodes (DS-D§7).

### NX-D§6.2 Budget accounting (`state/budget.ts`)
- Counted only for elements that are drawn: not hidden, and not deferred.
  - `visualNodes = storedNodes + groups`, limit 250, warning at 150.
  - `visualEdges = storedRelationships + connectors`, limit 500.
  - A connector exists for each drawn group.
- Before any action: `projected = elementsTheActionWouldAdd()`. The action is allowed only if `visualNodes + projected.nodes ≤ 250 && visualEdges + projected.edges ≤ 500`.
- Otherwise the action returns `Refusal { budget: "nodes" | "edges", current, projected, limit, options }`. The model **object is returned unchanged** (reference-equal), so graph, positions and history are untouched.
- The status line and List view show the four counts separately (NX-R11.2). Evidence counts (for example a group's "165 declarations") are stored-relationship counts. Groups and connectors are never added to them.

### NX-D§6.3 First-ring allocation (`allocateFirstRing(buckets, slots = 24)`, pure, in `shared/explore/neighbourhood.ts`)
1. **Sort** buckets by `(typePriority, operationPriority, −count, sigKey)`:
   - `typePriority`: REGISTERED_BY 0, AFFECTED 1, LABELED_BY 2, HAS_VERSION 3, NEXT_VERSION 4, DECLARES 5, AT 6, FOR 7, LISTS 8, CONTAINS 9, HAS_PACKAGE 10, FOR_PACKAGE 11;
   - `operationPriority`: manufacture 0, api manufacture 1, any other operation or no facet 2;
   - `sigKey`: the canonical signature string, compared lexicographically.
2. **Walk** the sorted list with `remaining = slots`:
   - if `count ≤ 8 && count ≤ remaining`, draw the bucket inline (`remaining −= count`);
   - else if `remaining ≥ 1`, draw it as a group (`remaining −= 1`);
   - otherwise defer it.
3. **Real-store expectations** (computed with this algorithm during the correction pass; asserted in NX-T3):

| Node | Buckets | Inline stored nodes (buckets) | Groups | First ring | Deferred buckets (relationships) |
|---|---|---|---|---|---|
| North Cove n898 | 9 (7 facet + REGISTERED_BY + AFFECTED) | 7 (3): registrant, Helene event, 5 Fenwal manufacture declarations | 6 | 13 | 0 |
| Hospira n889 | 10 | 2 (2) | 8 | 10 | 0 |
| Apotheca n950 | 33 | 15 (6) | 9 | 24 | 18 (121) |
| GLAND PHARMA n888 | 27 | 23 (8) | 1 | 24 | 18 (91) |
| Pharma Nobis n1146 | 25 | 24 (24) | 0 | 24 | 1 (1) |

   North Cove opens with 14 visual node elements (8 stored including the focus, plus 6 groups) and 13 visual edge elements (7 stored relationships plus 6 connectors).
4. **Synthetic case:** a unit-test fixture with 30 buckets of 100 relationships each must give 24 groups and 6 deferred buckets.
5. **Deferred buckets** appear in `MoreGroups` (off-canvas) with count, title and "Add to graph". Adding one is a budgeted action: 1 node and 1 connector.

## NX-D§7 Requests, cancellation and caching
- **Channels:** `search`, `graph` (neighbourhood, group, open), `path`, `inspector`, `aggregates`. Each channel keeps one AbortController and a sequence number. A new request on a channel aborts the previous one. Responses with a stale sequence number are dropped.
- **Client cache:** TanStack Query caches GET responses keyed by `[route, canonical params, storeSha256]`, with `staleTime: Infinity`. Back and Forward reuse cached responses.
- **Server cache:** keys as in V2-D§8 (store hash + templates + canonical params + scope).
- **Server cancellation:** `runTemplate` checks the signal before and after the query. A query already running inside Relate cannot be interrupted (F-16); the 5 s statement timeout bounds it. A timeout maps to `QUERY_TIMEOUT` (503) with `Retry-After: 1`.

## NX-D§8 Layout
- **When layout runs:** on open, re-layout or layout change. Positions are computed for all drawn elements with the chosen layout, with the focus at the origin.
- **Radial:** the existing ring algorithm, with groups as single nodes.
- **Layered (LR/TB):** the existing deterministic algorithm in `web/src/explore/layout.ts` (`layered()`). Ranks follow stored direction. Measured at 11 ms for 250 nodes and 43 ms for 500 (research file 06 §3). No layout library is added. An optional isolated comparison with Dagre is described in NX-T11 and is non-blocking.
- **Force:** the existing deterministic Fruchterman–Reingold layout, seeded from radial. Refused above 250 visual node elements.
- **Expansion:** `place.ts` places new members on an arc on the outward side of their group node, using the existing concentric-arc algorithm (`placeNewAround`). The group node is removed once it is fully loaded. Existing positions never change.
- **Determinism:** inputs are sorted by key before each layout, and a unit test checks that identical inputs give identical positions.

## NX-D§9 Canvas
- **React Flow props:** `nodesDraggable=false`, `nodesFocusable`, `edgesFocusable`, `onlyRenderVisibleElements` above 120 nodes, and memoised `nodeTypes` and `edgeTypes`.
- **Selection:** `onNodeClick` and `onEdgeClick`, plus a key handler so that Enter or Space on the focused element calls the same select action (fixes F-12).
- **Labels:** edge labels follow DS-R7.3. Connectors use `ConnectorEdge`, which has the presentation pattern and an accessible name containing "presentation connector".
- **Minimap:** colours nodes by type and draws groups dashed.

## NX-D§10 Inspector
- **PropertyTable** keeps the existing behaviour ("not stored" versus null) and adds date-meaning labels and the evidence-category label.
- **ProvenanceBlock** shows `firstSeen`: route, templates, parameters, requestedAt, ms, version scope, registration basis and store-hash prefix. Registration statements follow V2-R2.2: the degree row for `REGISTERED_BY` and the REGISTERED_BY edge inspector show FS-05 and FS-25. FS-01 is reserved for status-level registrant content, which the Explorer does not show. It also lists "Also reached via" (groups, paths).
- **Edge inspector** resolves endpoint evidence fields from the loaded endpoint nodes (`Declaration.location`, `decl_s`).
- **Degree table** comes from one cached `node/:key` call. This replaces the vNext three-query `expand(limit=1)` call (F-14).

## NX-D§11 List view
- Four tables, sortable with `aria-sort`, sharing the selection store:
  - stored nodes;
  - presentation groups (labelled "Presentation group (not a stored entity)");
  - stored relationships;
  - presentation connectors (labelled "Presentation connector (not a stored relationship)").
- Selecting a row selects the element on the canvas and in the inspector.

## NX-D§12 Testing
- **Unit:**
  - identifier detection, including FEI zero-padding (`1025114` → `0001025114`);
  - signature grammar, valid and invalid;
  - `allocateFirstRing`: the NX-D§6.3 table cases on recorded summaries, plus the 30-bucket synthetic case;
  - budget accounting and reservation: refusal returns a reference-equal model, and the edge budget counts connectors;
  - path classification table;
  - model actions: merge, reconcile, collapse, hide, paging per group;
  - history: 50 steps, structural sharing;
  - layout determinism;
  - `lodOf`.
- **API (real store):**
  - Search:
    - `q=1025114` finds North Cove by FEI;
    - `q=north cove` finds event E-HELENE-2024;
    - each returned entity type causes at most 2 executor calls (a counting wrapper around the executor);
    - previews of the 8 hub establishments match the batched counts (North Cove AT ← 876, REGISTERED_BY → 1, AFFECTED ← 1);
    - an executor failure in the preview template gives `status: "unavailable"` for that type;
    - registration basis: `q=059140764` returns North Cove (n898) with an `ok` preview containing `REGISTERED_BY → 1`, so `registrationBasis = DECRS_2026_12_04`, `includesRegistration = true`, and that row carries `statementIds = ["FS-05", "FS-25"]`;
    - `q=0338-0049` returns one product whose preview has 4 rows and no `REGISTERED_BY` row, so `registrationBasis = NOT_INCLUDED` and no row carries FS-05 or FS-25;
    - `q=059140764` with the Establishment preview template failing (injected) returns `status: "unavailable"`, `registrationBasis = NOT_INCLUDED`, and the failed preview template is not listed in `provenance.template`;
    - `q=fenwal` with the Establishment preview failing but the Organization preview succeeding (Fenwal, Inc. n47 has `REGISTERED_BY ← 2`) returns `registrationBasis = DECRS_2026_12_04`, because registration information was returned for the organization hit;
    - `moreAvailable` is boolean and no numeric "more" count exists.
  - Neighbourhood: the first-ring expectations of NX-D§6.3 for n898, n889, n950, n888 and n1146.
  - Group pages: the Baxter manufacture group pages reach 165 unique declarations, with no duplicates.
  - Paths:
    - manufacturing mode, North Cove (n898) → Fenwal, Inc. (n47): 3 paths of length 3 [AT, DECLARES, LABELED_BY], with `morePossible = true` (5 exist);
    - Docetaxel product (n7431) → site n872: one 2-hop manufacture path in manufacturing mode; in declaration mode, 2-hop paths through analysis, manufacture, pack and label declarations, classified DECLARATION with those operations;
    - Hospira sites n871 → n1159: no path in manufacturing mode (showing FS-14); a 6-hop DECLARATION path (label and analysis operations) in declaration mode; a 2-hop REGISTRATION path in evidence mode.
  - Every path response has `evidenceCategory: "DERIVED_GRAPH_RESULT"` and `versionScope: "ALL_STORED_VERSIONS"`.
  - No route accepts unknown parameters, or relationship types outside the enum.
- **UI (real store, via `tests/e2e/stack.ts`):**
  - search registration statements: the North Cove hit (`q=059140764`) shows FS-05 and FS-25 beside its `REGISTERED_BY → 1` preview row; the product hit (`q=0338-0049`) shows neither; with the preview route mocked to fail, the hit shows FS-30 only, no counts and no FS-05 or FS-25;
  - search → open → grouped first ring (North Cove: 14 visual nodes / 13 visual edges, with the four counts shown separately);
  - Apotheca shows "More groups (18)";
  - loading group pages;
  - budget refusal at the cap leaves the graph unchanged;
  - filter change, then load: no skipped members;
  - keyboard selection opens the inspector;
  - paths in all three modes, titled by kind;
  - a layout switch keeps the selection;
  - Back and Forward across 10 actions;
  - the partial banner;
  - List view parity;
  - G1–G4 unaffected;
  - full-card titles ≥ 9 px in the initial view at 1280×720 and 1440×900.
- **Performance** is reported, and gated at phase acceptance: the V2-R5 measurements, using the `_bench` method against the real explorer build.
