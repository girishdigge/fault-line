# Requirements Document — Fault Line V2: Investigation Workspace and Evidence Brief (child spec IW)

Parent: `.kiro/specs/fault-line-v2/`. Relevant parent sections: provenance (V2-D§6), fixed statements (V2-D§13), category mapping (V2-D§14).

Ranking: `research/fault-line-v2/09-product-opportunity-ranking.md` (D = 62/80, E = 57/80).

**Boundary decision (D-07).** The Workspace (Part A) and the Evidence Brief (Part B) share one spec because the brief renders the workspace's evidence collection, using the same data model. Part B has its own later gate (IW-R12) and can be deferred or dropped without blocking Part A.

## Introduction
The Workspace holds three things for an investigation:
- the question;
- the evidence the analyst collects: stored entities and relationships, and derived paths, aggregates and comparisons;
- the analyst's notes.

It persists **only in the analyst's browser**, and in files the analyst exports. It never writes to the server, the Relate store or any database.

The Brief renders that evidence into a print-friendly HTML report, labelled by the six evidence categories.

## Glossary
| Term | Definition |
|---|---|
| Investigation | A named record holding: question, created and updated times, store hash, evidence items, notes and findings |
| Evidence item | A captured element or result. It holds: kind (`node`, `edge`, `path`, `evidenceRow`, `aggregate`, `comparison`); display values as shown; keys; the response `Provenance` verbatim (V2-D§6: route, template(s), params, requestedAt, ms, storeSha256, versionScope, versionPair, registrationBasis, grains); and `capturedAt` |
| Evidence category | One of six top-level categories. **(1) Direct graph fact** (`DIRECT_FACT`): a stored node or stored relationship. **(2) Derived graph result** (`DERIVED_GRAPH_RESULT`), with subtype `PATH`, `AGGREGATE` or `COMPARISON`: a computed traversal, count or version comparison. **(3) External-source fact** (`EXTERNAL_SOURCE_FACT`): stored Shortage and Event records and their relationships. **(4) Interpretation**. **(5) Unknown**. **(6) Data limitation**. The mapping is in V2-D§14 |
| Finding | An analyst-written statement linked to one or more evidence items. Category (4) by default |

## Part A — Investigation Workspace

### IW-R1 Investigation record
1. THE SYSTEM SHALL let the analyst create, rename, switch and delete investigations. Each investigation has a question of at most 500 characters.
2. Each investigation SHALL record the store SHA-256 at creation. WHEN it is opened against a store with a different hash THE SYSTEM SHALL:
   - mark every item "captured from a different store";
   - disable re-verification.
3. THE SYSTEM SHALL keep at most 20 investigations and 200 evidence items per investigation, and SHALL also enforce the byte budget in IW-D§1. At a limit it SHALL refuse new items and explain why.

### IW-R2 Evidence tray
1. From the explorer inspector, the path panel, the concentration views and the temporal comparisons, the analyst SHALL be able to "Add to evidence". The captured item SHALL contain:
   - the response `Provenance` unchanged, including all contributing template IDs, `requestedAt`, `ms`, `versionScope`, `versionPair` when applicable, `registrationBasis` and `grains`;
   - a separate `capturedAt`;
   - every element, group or path key needed to re-verify the item.
2. THE SYSTEM SHALL assign the category automatically, using the V2-D§14 mapping:
   - stored node or edge → (1), or (3) for Shortage and Event records and the FOR_PACKAGE and AFFECTED relationships;
   - path and evidence row → (2) `PATH`;
   - count, ranking row, matrix cell, shared-site or multi-site row → (2) `AGGREGATE`;
   - version or snapshot comparison → (2) `COMPARISON`.
   
   A path or comparison SHALL never be categorised as (1). The analyst SHALL NOT be able to change a category to (1) or (2).
3. The tray SHALL be a collapsible bottom panel: 200 px tall at 1920×1080, and a drawer at 1280×720. It lists each item with its category badge (category and subtype), title and capture time, plus these actions: open in explorer, remove, add note, re-verify.
4. **Re-verify** SHALL re-run the item's recorded route and parameters through the same API and report "unchanged" or "differs". Because the store is immutable, the expected result is "unchanged". The check proves that the item came from the API.

### IW-R3 Notes and findings
1. The analyst SHALL be able to attach a plain-text note of at most 2,000 characters to any item, and to the investigation itself.
2. The analyst SHALL be able to write findings of at most 1,000 characters each. A finding SHALL link to at least one evidence item before it can be saved.
3. Findings SHALL be stored and displayed as category (4) Interpretation, unless the analyst marks one as (5) Unknown or (6) Data limitation.
4. THE SYSTEM SHALL NOT generate findings, summaries or conclusions automatically.

### IW-R4 Persistence, export and import
1. THE SYSTEM SHALL persist investigations in browser `localStorage` under the versioned key `fl.workspace.v1`. It SHALL NOT send investigation content to the server.
2. THE SYSTEM SHALL export an investigation as a JSON file (schema `fault-line.investigation.v1`), and import such a file after schema validation. An invalid file SHALL be rejected with a message, and no partial import SHALL occur.
3. Nothing in this feature SHALL write to `data/faultline.rl`, to any server file, or to any other database (V2-R1.4).

### IW-R5 Deep links and navigation history
1. The explorer view state SHALL be encoded in the URL hash: focused entity, layout, filters and selection, for example `#/explorer?focus=n898&layout=lr&sel=n898`.
   - Opening such a URL SHALL restore the view by re-running the queries.
   - The URL SHALL NOT embed graph data.
2. Navigation history (NX-R8) SHALL be available within a session. Investigations SHALL store the history list as actions and keys (not graph data), so that a session can be resumed.

### IW-R6 Category and provenance integrity
1. Every evidence item and finding SHALL display its category badge as text with a distinct icon, never colour alone. Derived items SHALL show their subtype (path, aggregate, comparison).
2. The tray SHALL refuse an item whose provenance is incomplete, with a message naming the missing field. Provenance is incomplete when it lacks any of: `route`, `template`, `params`, `requestedAt`, `ms`, `storeSha256`, `versionScope`, `registrationBasis` or `capturedAt`, or when `versionScope = EXPLICIT_VERSION_PAIR` and `versionPair` is missing.

## Part B — Evidence Brief Builder (gated)

### IW-R7 Brief composition
1. THE SYSTEM SHALL compose a brief from one investigation, with these sections in this order:
   1. Title and question.
   2. Scope and snapshot: store hash, Relate version, the version scopes present, and the registration basis.
   3. Findings: analyst-written, each with its evidence references.
   4. **Direct graph facts.**
   5. **Derived graph results — paths.**
   6. **Derived graph results — aggregates (counts and grains).**
   7. **Derived graph results — comparisons**, with published and effective dates in separate columns.
   8. **External-source facts.**
   9. Unknowns.
   10. Data limitations.
   11. Sources and provenance appendix.
2. The Unknowns section SHALL always include FS-22 (`EXPLORE_NOTES.briefUnknowns`).
3. The Data limitations section SHALL always include:
   - the coverage and snapshot limitations from `docs/limitations.md`;
   - the fixed statements that apply to the included items, rendered by constant: FS-01 for status-level registrant items; FS-05 and FS-25 for relationship-level registration items (V2-R2.2); FS-03, FS-10, FS-11, FS-12 and FS-19. FS-25 appears whenever an included item's provenance has `registrationBasis = DECRS_2026_12_04`.

### IW-R8 Rendering and export
1. THE SYSTEM SHALL render the brief as a self-contained HTML document: inline CSS, no script, no external resources. It SHALL be downloadable and printable, with print styles for A4 and Letter and page breaks between sections.
2. PDF output SHALL rely on the browser's print-to-PDF. A built-in PDF generator is deferred (V2-R11).

### IW-R9 Provenance in the brief
1. Every evidence reference in the brief SHALL resolve to an appendix entry. The entry SHALL list: category and subtype, route, template(s), parameters, version scope (and the version pair, if any), registration basis, grains, store hash, `requestedAt`, `ms`, `capturedAt` and the element keys.
2. A finding without a resolvable reference SHALL block brief generation, and the system SHALL list the offending findings.

### IW-R10 Wording guardrails
1. The brief SHALL use the frozen vocabulary and SHALL pass the V2-R2.1 wording test, with the exact allowlist.
2. Analyst-written text SHALL be shown verbatim and marked as analyst-written. It is not reworded. If it contains a banned term, the wording check SHALL warn the analyst but not block.

### IW-R11 No automatic conclusions
1. THE SYSTEM SHALL NOT generate text for findings, summaries or recommendations.
2. Fixed templated captions are allowed only for direct facts, for example "Label version {setid}@{v} (published {date}) declares {establishment} for {operation}". Derived results get only fixed captions that name the derivation and its scope, for example "Path (3 relationships) · all stored label versions".

### IW-R12 Gate
1. Part B SHALL NOT be enabled in the production build until both of these hold:
   - the V2.4 gate (IW-T6) has passed;
   - the owner has recorded an explicit "go" at V2-T5.0 (Q-07).
   
   Part B is not authorised at specification time.

## Deferred (IW)
- Server-side or shared persistence, and multi-user collaboration.
- Built-in PDF generation.
- Automatic summaries of any kind.
