# Requirements Document — Fault Line V2: Manufacturing Concentration Intelligence (child spec MC)

Parent: `.kiro/specs/fault-line-v2/` (V2-R1…V2-R11; provenance V2-D§6; fixed statements V2-D§13; categories V2-D§14).
Data basis: `research/fault-line-v2/08-existing-data-capability-map.md` §4.
Template feasibility and timings: `research/fault-line-v2/_audit/probe-templates.log`.
Registrant states and counts were re-queried in the correction pass (`docs/product-excellence/v2-spec-correction-report.md` §P1-02).

## Introduction
Concentration Intelligence answers the question "where does the declared manufacturing network overlap?" using counts derived from the graph. Every count states its grain and its version scope (`CURRENT`). The feature presents:
- **declared-site concentration**;
- **shared-establishment exposure**;
- **observed manufacturing-network overlap**.

It never presents a risk score, a production volume, a capacity figure or supply independence (V2-R2). Every result is a **Derived graph result — aggregate** (V2-D§14).

## Glossary
| Term | Definition (fixed) |
|---|---|
| Current scope | Label versions with `is_current = true` (2,737 versions). Provenance `versionScope = CURRENT` |
| Manufacture declaration | `Declaration.operation = 'manufacture'` |
| Labelers (count) | Distinct `Organization` nodes reached by `LABELED_BY` from current label versions that declare the site for manufacture. Versions without a stored labeler are counted separately (FS-28) |
| Label-version rows | Distinct current label versions that declare the site for manufacture |
| Product NDCs | Distinct `Product` nodes reached by `FOR` from those declarations. Manufacture declarations with no `FOR` product are counted separately |
| Declarations | Distinct manufacture declarations at the site in current label versions |
| Shared establishment | An establishment declared for manufacture by current label versions of two or more distinct labelers |
| Registrant status | `CURRENT_REGISTRANT`: a stored `REGISTERED_BY` relationship exists **and** `identity_basis = "DECRS 2026-12-04 by DUNS"`. `NOT_IN_CURRENT_DECRS`: no `REGISTERED_BY` relationship **and** `identity_basis = "not in current DECRS"`. `UNRESOLVED`: any other combination (relationship without the DECRS basis, the DECRS basis without a relationship, missing `identity_basis`, or more than one registrant). Registration basis: DECRS 2026-12-04, current only. **"None" is never used** |
| Registrant class (shared establishments) | `REGISTRANT_IS_DECLARING_LABELER`, `REGISTRANT_NOT_DECLARING_LABELER` (both `CURRENT_REGISTRANT`), `NOT_IN_CURRENT_DECRS`, `UNRESOLVED` |

## Requirements

### MC-R1 Ranked establishments
**User story:** As a supply-assurance analyst, I want to rank establishments by declared-site concentration, so that I can see which sites many labelers or products declare.
1. THE SYSTEM SHALL list the establishments that have at least one current manufacture declaration (400 in the packaged store), ranked by a key the user selects:
   - labelers (the default);
   - product NDCs;
   - label-version rows;
   - declarations.
   
   The tie-break order SHALL be fixed and documented (MC-D§3).
2. THE SYSTEM SHALL support these filters:
   - **minimum labelers:** 1–10;
   - **registrant:** `any`, `CURRENT_REGISTRANT`, `NOT_IN_CURRENT_DECRS`, `UNRESOLVED`, `REGISTRANT_IS_DECLARING_LABELER` or `REGISTRANT_NOT_DECLARING_LABELER`;
   - **country:** taken from DECRS. Establishments that are not in current DECRS form a separate value, "not in current DECRS".
3. THE SYSTEM SHALL show the total number of establishments matching the filters. The total SHALL come from a separate count query and never from a capped page (this fixes the pattern behind F-03).
4. THE SYSTEM SHALL page results (20 per page by default, 50 maximum) with a working "Load more" control, and SHALL state "Showing X of Y".
5. Each row SHALL show:
   - establishment name and DUNS;
   - FEI, or FS-23 when the establishment is not in current DECRS;
   - the registrant status. For `CURRENT_REGISTRANT` this is the registrant name with FS-01 and FS-25. For `NOT_IN_CURRENT_DECRS` it is FS-23. For `UNRESOLVED` it is FS-24;
   - the four counts, in tabular numerals.
6. A missing registrant name SHALL NOT be used on its own to decide the status (V2-R2.16).

### MC-R2 Grains, scope and caveats (data and evidence)
1. Every count column header SHALL have a tooltip and a footnote with its fixed grain definition from the glossary. The definitions SHALL also appear in `provenance.grains`.
2. THE SYSTEM SHALL display the scope above the table: "Current label versions in the packaged store · Registration basis: DECRS 2026-12-04, current only".
3. THE SYSTEM SHALL display these fixed statements: FS-11 (counts describe declarations, not production, capacity or inventory); FS-12 (not a risk score); and FS-01 (current registration, not ownership).
4. THE SYSTEM SHALL NOT combine counts into a composite metric, a percentile, a colour scale labelled "risk", or any score.
5. WHERE a site has current label versions with no stored labeler, or manufacture declarations with no product, THE SYSTEM SHALL show those counts as separate values: FS-28, or "declarations without a product NDC".
6. Concentration SHALL be offered for the current scope only (D-12). The as-of 2024-09-25 flag covers only the North Cove scan scope, so THE SYSTEM SHALL NOT offer an as-of ranking. North Cove as-of analysis stays in Guided G2/G3 and in TE-R7.

### MC-R3 Establishment drill-down
**User story:** As an analyst, I want to see the declarations behind every count, so that I can verify each number.
1. WHEN a row is selected THE SYSTEM SHALL show the establishment detail: identity, registrant status (MC-R1.5) and labelers. Each labeler SHALL show its current label-version rows and product NDCs. The labeler total SHALL come from a count, not from the capped list.
2. WHEN a labeler in the detail is selected THE SYSTEM SHALL list the underlying evidence rows, paged 25 per page. Each row SHALL show:
   - set ID and version;
   - published date and effective date, in separate columns;
   - product NDC and product name;
   - declaration ID.
3. Every evidence row SHALL offer "Open path in explorer". This opens the stored path labeler ← label version → declaration → establishment (→ product, when present) in the Network Explorer.

### MC-R4 Labeler × establishment matrix
**User story:** As a network researcher, I want a matrix of labelers against shared sites, so that I can see the overlap pattern at once.
1. THE SYSTEM SHALL show a matrix of the top N shared establishments against every labeler that declares them (current scope, manufacture). N is 25 by default and at most 50. Establishments are ranked by labelers.
2. Each cell SHALL show its label-version rows, with the product NDCs in the cell tooltip. An empty cell SHALL mean "no current manufacture declaration in the packaged store", and the legend SHALL say so.
3. Selecting a cell SHALL open the MC-R3.2 evidence list for that labeler at that site.
4. The matrix SHALL be keyboard-navigable. The arrow keys move between cells, and Enter opens a cell.
5. THE SYSTEM SHALL state how many sites and labelers are shown, and whether the matrix is truncated.

### MC-R5 Shared sites between two labelers
**User story:** As a procurement analyst, I want to check whether two labelers declare the same manufacturing establishment, so that I don't treat their products as independent.
1. WHEN two labelers are chosen (by search) THE SYSTEM SHALL list the establishments named by current manufacture declarations of both labelers, with each labeler's label-version rows.
2. WHEN no shared establishment exists THE SYSTEM SHALL show FS-18. It SHALL NOT say the labelers are independent.
3. Each shared site SHALL offer "Open both paths in explorer".
4. The wording SHALL use the frozen vocabulary ("another declared manufacturing establishment exists"; "different labelers declare the same physical establishment") and SHALL pass the V2-R2.1 wording test.

### MC-R6 Products declaring more than one site
1. THE SYSTEM SHALL list the product NDCs whose current manufacture declarations name two or more distinct establishments (253 in the packaged store). Each row SHALL show the number of sites and the list of sites. The list SHALL be filterable by minimum sites (2–5) and paged, with a total count.
2. THE SYSTEM SHALL show FS-03 (`SEMANTICS_NOTES.alternativeSite`) with this list.

### MC-R7 Registrant classes of shared establishments
1. THE SYSTEM SHALL summarise the 85 shared establishments by registrant class. In the packaged store the counts are:
   - `REGISTRANT_IS_DECLARING_LABELER`: **41**;
   - `REGISTRANT_NOT_DECLARING_LABELER`: **39**;
   - `NOT_IN_CURRENT_DECRS`: **5**;
   - `UNRESOLVED`: **0**.
   
   Each class SHALL link to the ranking filtered to that class. A class with a count of 0 SHALL still be shown, with its count.
2. The class text SHALL include FS-01 (status level, V2-R2.2), FS-02 (`SEMANTICS_NOTES.differentRegistrant`) and FS-25. The `NOT_IN_CURRENT_DECRS` and `UNRESOLVED` classes show FS-23 and FS-24 respectively.

### MC-R8 Navigation
1. Every establishment, labeler and product in this feature SHALL be openable in the Network Explorer with the same entity focused (NX-T9). The explorer SHALL record the origin ("from Concentration") in its history.
2. Returning to Concentration SHALL restore the previous sort, filters, page and selection.

### MC-R9 CSV export and provenance of aggregate evidence
1. THE SYSTEM SHALL export the visible ranking, matrix, shared-site list or multi-site list as CSV. The file SHALL begin with commented header lines stating:
   - route and template IDs;
   - parameters;
   - version scope (`CURRENT`) and registration basis;
   - grains;
   - store SHA-256;
   - query time (`requestedAt`, `ms`) and export time.
2. Exported files SHALL contain only values returned by the API. The browser SHALL NOT recompute any value.
3. Every Concentration response SHALL carry the complete shared `Provenance` (V2-R3.4) and the evidence category `DERIVED_GRAPH_RESULT` with subtype `AGGREGATE` (V2-D§14). This lets the V2.4 Workspace capture any aggregate later (IW-R2.1). Capture into the Workspace is **not** part of V2.2.

### MC-R10 Performance (see V2-R5)
1. Each of these queries SHALL respond within the aggregate budget of V2-R5.2 on the packaged store: ranking, filtered count, site detail, matrix and multi-site.
2. The shared-sites query (measured median 618 ms) SHALL respond within the aggregate budget. If it does not, it SHALL show a progress state and remain cancellable.

## Deferred (MC)
- As-of concentration for any scope other than current (historical coverage is insufficient).
- Geographic maps (there are no coordinates; research file 09, option H).
- Any weighting of counts by volume or market share (there is no data for it).
- Workspace evidence-tray capture of aggregates (delivered by IW-T2 in V2.4).
