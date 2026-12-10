# Design Document — Fault Line V2: Manufacturing Concentration Intelligence (MC)

## MC-D§1 Overview
- **Server.** The module `server/explore/concentration.ts` exposes fixed templates behind GET routes under `/api/explore/concentration/*`.
- **UI.** The view `web/src/concentration/` has four tabs: **Ranking**, **Matrix**, **Shared sites (two labelers)** and **Multi-site products**. The ranking and the matrix share one detail drawer.
- **Migration.** The existing `GET /api/explore/concentration` and `GET /api/explore/site` routes stay until MC-T2 replaces their consumers. MC-T2 removes them and updates their tests in the same task (Q-08).
- **Scope.** Every response has `versionScope = CURRENT`. `registrationBasis` follows the V2-D§6 rule: `DECRS_2026_12_04` for responses that return registrant status (sites, site, shared, registrant-classes); `NOT_INCLUDED` for responses that do not (site/evidence, matrix, multisite).

## MC-D§2 Contracts (`shared/explore/concentration.ts`; `Provenance` from `shared/explore/provenance.ts`, V2-D§6)
```ts
type RegistrantStatus = "CURRENT_REGISTRANT" | "NOT_IN_CURRENT_DECRS" | "UNRESOLVED";
type RegistrantClass = "REGISTRANT_IS_DECLARING_LABELER" | "REGISTRANT_NOT_DECLARING_LABELER" | "NOT_IN_CURRENT_DECRS" | "UNRESOLVED";
interface Registrant {
  status: RegistrantStatus;
  identityBasis: string | null;           // stored Establishment.identity_basis, verbatim
  registrant: { key: string; name: string; duns: string } | null; // present only for CURRENT_REGISTRANT
  isDeclaringLabeler: boolean | null;     // null unless CURRENT_REGISTRANT
  statementId: "FS-01" | "FS-23" | "FS-24"; // FS-01 for CURRENT_REGISTRANT, FS-23 for NOT_IN_CURRENT_DECRS, FS-24 for UNRESOLVED
}
interface Aggregate { evidenceCategory: "DERIVED_GRAPH_RESULT"; derivedSubtype: "AGGREGATE"; provenance: Provenance }
interface SiteRow { establishment: ExploreNode; labelers: number; labelerNotStoredRows: number; labelVersionRows: number; declarations: number; productNdcs: number; declarationsWithoutProduct: number; registrant: Registrant }
interface SiteRanking extends Aggregate { rows: SiteRow[]; total: number; offset: number; limit: number; truncated: boolean; sort: "labelers" | "ndcs" | "rows" | "decls"; filters: { minLabelers: number; registrant: "any" | RegistrantStatus | "REGISTRANT_IS_DECLARING_LABELER" | "REGISTRANT_NOT_DECLARING_LABELER"; country: string | null /* "NOT_IN_CURRENT_DECRS" is a value */ }; statementIds: ["FS-11", "FS-12", "FS-01", "FS-25"] }
interface SiteDetail extends Aggregate { establishment: ExploreNode; registrant: Registrant; labelers: { labeler: ExploreNode | null /* null = labeler not stored, FS-28 */; labelVersionRows: number; productNdcs: number }[]; labelerTotal: number /* count template */ }
interface EvidenceRow { setid: string; version: number; published: string | null; effective: string | null; productNdc: string | null; productName: string | null; declarationId: string; keys: { labeler: string; labelVersion: string; declaration: string; establishment: string; product: string | null } }
interface EvidencePage { rows: EvidenceRow[]; total: number; offset: number; truncated: boolean; evidenceCategory: "DERIVED_GRAPH_RESULT"; derivedSubtype: "PATH"; provenance: Provenance }
interface Matrix extends Aggregate { sites: ExploreNode[]; labelers: ExploreNode[]; cells: { site: string; labeler: string; labelVersionRows: number; productNdcs: number }[]; sitesTruncated: boolean }
interface SharedSites extends Aggregate { a: ExploreNode; b: ExploreNode; sites: { establishment: ExploreNode; registrant: Registrant; aRows: number; bRows: number }[] }
interface RegistrantClassSummary extends Aggregate { sharedEstablishments: number; classes: { cls: RegistrantClass; count: number }[] /* all four, including zeros */ }
interface MultiSiteProducts extends Aggregate { rows: { product: ExploreNode; sites: { key: string; duns: string; name: string }[] }[]; total: number; offset: number; truncated: boolean }
```

## MC-D§3 Routes and templates
All routes are GET with strict Zod query schemas, and unknown keys are rejected. Node keys match `^n\d{1,9}$`, enums are closed and integers are bounded.

| Route | Template(s) | Bounds | Measured (probe, median) |
|---|---|---|---|
| `concentration/sites?sort&minLabelers&registrant&country&offset&limit` | `mc_sites_page`, `mc_sites_count` | limit ≤ 50, offset ≤ 10,000 | page 73 ms; filtered count 56 ms |
| `concentration/site?id` | `mc_site_detail`, `mc_site_labeler_count` | ≤ 50 labelers | 4 ms |
| `concentration/site/evidence?id&labeler&offset&limit` | `mc_site_evidence`, `mc_site_evidence_count` | limit ≤ 50 | 5 ms |
| `concentration/matrix?limit` | `mc_matrix` | ≤ 50 sites; ≤ 2,000 cells | 43 ms (25 sites, 122 cells) |
| `concentration/shared?a&b` | `mc_shared_sites` | ≤ 50 sites | 618 ms |
| `concentration/registrant-classes` | `mc_registrant_classes` | 4 rows | 10 ms (correction-pass probe) |
| `concentration/multisite?minSites&offset&limit` | `mc_multisite_page`, `mc_multisite_count` | limit ≤ 50 | 88 ms / 63 ms |

**Ranking order.** `ORDER BY <key> DESC, labelers DESC, productNdcs DESC, id(e)`. The last term, `id(e)`, is the store's internal ID. It keeps the order deterministic because the store is immutable.

**Registrant status (in Cypher, from stored evidence only):**
```
OPTIONAL MATCH (e)-[:REGISTERED_BY]->(r:Organization)
WITH e, collect(r) AS regs
WITH e, regs, CASE
  WHEN size(regs) = 1 AND e.identity_basis = 'DECRS 2026-12-04 by DUNS' THEN 'CURRENT_REGISTRANT'
  WHEN size(regs) = 0 AND e.identity_basis = 'not in current DECRS'     THEN 'NOT_IN_CURRENT_DECRS'
  ELSE 'UNRESOLVED' END AS status
```
The two `identity_basis` literals are template text. They are the exact values present in the store (research file 08 §2), and are checked at start-up: a fixed query asserts that `identity_basis` takes only these two values. If it fails, concentration routes return `QUERY_FAILED` rather than misclassifying.

**Measured state counts** (correction-pass probe):

| Population | `CURRENT_REGISTRANT` | `NOT_IN_CURRENT_DECRS` | `UNRESOLVED` |
|---|---|---|---|
| All 554 establishments | 408 | 146 | 0 |
| 400 current-manufacture establishments | 277 | 123 | 0 |
| 85 shared establishments | 41 + 39 | 5 | 0 |

For the 85 shared establishments, the 80 with `CURRENT_REGISTRANT` split into 41 `REGISTRANT_IS_DECLARING_LABELER` and 39 `REGISTRANT_NOT_DECLARING_LABELER`. The 5 `NOT_IN_CURRENT_DECRS` sites are DUNS 011036910, 078598396, 117696832, 421148992 and 942344649. The earlier label "no current registrant (5)" described the same 5 sites. Their correct state is "not in current DECRS 2026-12-04". This is not a finding that no registrant exists.

**Other templates:**
- Base pattern: `MATCH (e:Establishment)<-[:AT]-(d:Declaration {operation:'manufacture'})<-[:DECLARES]-(lv:LabelVersion {is_current:true})`.
- Shared sites: `MATCH (a)<-[:LABELED_BY]-(la {is_current:true})-[:DECLARES]->(:Declaration {operation:'manufacture'})-[:AT]->(e)<-[:AT]-(:Declaration {operation:'manufacture'})<-[:DECLARES]-(lb {is_current:true})-[:LABELED_BY]->(b)`.
- `country` is validated against the distinct country values in the store, loaded once at start-up by a fixed query. No free text reaches a template.

## MC-D§4 Caching
- **Server LRU.** Up to 256 entries. Keys follow V2-D§8: `storeSha256 | template IDs | canonical params | versionScope`. The store is immutable and hash-verified, so entries are valid for the life of the process. Because the hash is part of the key, a different store cannot collide with a cached result.
- **Client.** TanStack Query with `staleTime: Infinity`. The key includes the store hash from `/api/health`.

## MC-D§5 UI
- **Ranking.**
  - A DataTable whose caption states scope and grain.
  - A sort selector, filter chips (the registrant filter uses the state names, never "none"), the "Showing X of Y" line and Load more.
  - Selecting a row opens the detail drawer.
  - Counts are drawn with bar glyphs scaled within the column. A bar is decoration only: its label is the number, and it carries no "risk" colour encoding.
- **Registrant cell.** Shows the status badge text and the fixed statement for that status, plus the registrant name for `CURRENT_REGISTRANT`.
- **Detail drawer.**
  - Identity, and registrant status with FS-01, FS-25 or FS-23/FS-24.
  - A list of labelers. Each opens an EvidencePage table with "Open path in explorer" on every row.
- **Matrix.**
  - A CSS grid. Sites are rows, with a sticky first column. Labelers are columns, with rotated headers and full names in tooltips.
  - Cell shading is a neutral monochrome ramp of label-version rows, and the number is always printed.
  - Keyboard: roving `tabindex` with arrow keys.
  - The caption states truncation.
- **Shared sites.** Two labeler pickers, using search restricted to `Organization`. A result list. FS-18 as the empty state.
- **Registrant classes.** Four counts, including zeros, with FS-01, FS-02 and FS-25 (FS-23 and FS-24 on their own classes). Each count links to the filtered ranking.
- **Multi-site products.** A DataTable with expandable site lists, and FS-03.
- **CSV export.** `web/src/concentration/csv.ts` writes the provenance header from the response `provenance`. It contains no Workspace hook in V2.2.

## MC-D§6 Error handling
- Uses the V2 error model (V2-D§7).
- A timeout (5 s statement timeout) shows `QUERY_TIMEOUT` with Retry.
- When a filter changes, the previous request is aborted, and a sequence guard ignores its response.

## MC-D§7 Testing
- **Data (real store, Vitest).**
  - The top 5 sites by labelers equal the independent formulation (201719960: 10/18/19 …; research file 08 §4). Total = 400.
  - Filters:
    - ≥ 2 labelers → 85;
    - `REGISTRANT_NOT_DECLARING_LABELER` with ≥ 2 labelers → 39;
    - `REGISTRANT_IS_DECLARING_LABELER` with ≥ 2 labelers → 41;
    - `NOT_IN_CURRENT_DECRS` with ≥ 2 labelers → 5;
    - `UNRESOLVED` → 0.
  - Across all 400 sites: `CURRENT_REGISTRANT` 277, `NOT_IN_CURRENT_DECRS` 123.
  - Registrant classes summary = {41, 39, 5, 0}.
  - Multi-site total = 253.
  - Shared(Baxter Healthcare Corporation n35, Fenwal, Inc. n47) = {059140764}, with rows 34 / 4.
  - Every response has `versionScope = CURRENT` and complete provenance. `registrationBasis = DECRS_2026_12_04` for sites, site, shared and registrant-classes, and `NOT_INCLUDED` for site/evidence, matrix and multisite (V2-D§6 rule).
- **Unit.**
  - The registrant-status classifier over every combination, including synthetic `UNRESOLVED` cases: an edge without the DECRS basis, the basis without an edge, a null basis, and two registrants.
  - The CSV header builder.
- **API.**
  - Validation rejects unknown keys, bad enums, limit > 50, non-key IDs and the value `none`.
  - Totals do not depend on the limit.
- **UI (Playwright, real store via the stack).**
  - Sort, filter, Load more, drill-down to evidence, open path in explorer, and return with state restored.
  - Matrix keyboard navigation.
  - CSV header content.
  - The word "none" never appears as a registrant state.
  - The wording test (V2-R2.1) passes.
