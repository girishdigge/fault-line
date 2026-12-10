# Design Document — Fault Line V2: Temporal Evidence Intelligence (TE)

## TE-D§1 Overview
**Server.** `server/explore/temporal.ts` provides three routes:
- `/api/explore/temporal/documents`
- `/api/explore/temporal/compare`
- `/api/explore/temporal/snapshot`

**View.** `web/src/temporal/` has:
- a document list (left);
- the comparison (centre);
- a mode switch: **Document versions** | **North Cove snapshot (2024-09-25 vs current)**.

The vNext `TemporalView` is replaced. Its routes `/temporal/documents` and `/temporal` are retired, and their tests updated, in TE-T2 (Q-08).

## TE-D§2 Contracts (`shared/explore/temporal.ts`; `Provenance` from V2-D§6)
```ts
interface DocumentRow { key: string; setid: string; storedVersions: number; currentLabeler: string | null; productName: string | null; manufactureSitesChanged: boolean | null }
interface DocumentPage { rows: DocumentRow[]; total: number; offset: number; truncated: boolean; filters: { q: string | null; change: "any" | "changed" | "unchanged" }; provenance: Provenance /* versionScope ALL_STORED_VERSIONS */ }
interface VersionInfo { key: string; lvid: string; version: number; published: string | null; effective: string | null; isCurrent: boolean; labeler: { key: string; name: string; duns: string } | null; documentId: string | null }
interface DeclDiffRow { operation: string; establishment: { key: string; duns: string; name: string; fei: string | null; identityBasis: string | null /* stored identity_basis, verbatim */ }; earlier: { productNdcs: number } | null; later: { productNdcs: number } | null; status: "both" | "earlierOnly" | "laterOnly"; statementIds: string[] /* ["FS-10"] when status = earlierOnly */ }
interface Comparison { setid: string; documentKey: string; storedVersions: number; versions: VersionInfo[]; propertyDiff: { field: string; earlier: unknown; later: unknown; changed: boolean }[]; declarations: DeclDiffRow[]; products: { ndc: string; name: string | null; status: "both" | "earlierOnly" | "laterOnly" }[]; coverageStatementId: "FS-19" | "FS-20"; dailyMedHistoryUrl: string; evidenceCategory: "DERIVED_GRAPH_RESULT"; derivedSubtype: "COMPARISON"; provenance: Provenance /* versionScope EXPLICIT_VERSION_PAIR; versionPair {earlier, later} */ }
interface SnapshotComparison { site: { key: string; duns: string }; rows: { setid: string; asofVersion: number; asofPublished: string; currentVersion: number; currentPublished: string; currentLabelerDuns: string | null; currentStillDeclares: boolean; bothStored: boolean }[]; total: number; notDeclaringNow: number; ruleStatementId: "FS-21"; evidenceCategory: "DERIVED_GRAPH_RESULT"; derivedSubtype: "COMPARISON"; provenance: Provenance /* versionScope NORTH_COVE_ASOF_2024_09_25 */ }
```
- A one-version document returns `versions.length = 1` with no diff rows.
- `versionScope` is `NOT_APPLICABLE` for a one-version document. A single version is not a pair, so `EXPLICIT_VERSION_PAIR` would be wrong.

## TE-D§3 Templates (validated in `research/fault-line-v2/_audit/probe-templates.cjs`)
| Template | Purpose | Bound | Median |
|---|---|---|---|
| `te_docs_page` / `te_docs_count` | Multi-version documents, with q and change filters | limit ≤ 50 | 37 ms (search) / 33 ms (changed count) |
| `te_doc_versions` | Versions plus properties for a set ID | ≤ 2 rows in this store; the template caps at 20 | < 5 ms |
| `te_doc_declarations` | (version, operation, DUNS, product count) | ≤ 500 rows | 3 ms |
| `te_doc_products` | Products listed per version | ≤ 500 | 1 ms |
| `compare_label_versions` (existing) | North Cove snapshot | 100 | existing |

**`q` handling.**
- `$q` is used only through `STARTS WITH` (set ID) and `toLower(...) CONTAINS $ql`.
- It is bound as a parameter and validated (2–80 printable characters).

**`change` filter.** Compares, per version, the collected DUNS sets of manufacture declarations, ordered by version.

**Diff.** Computed in TypeScript from the template rows by the pure, unit-tested function `diffVersions()`. `diffVersions()` attaches `FS-10` to every `earlierOnly` declaration row.

## TE-D§4 Timeline rendering
- **Canvas.** An SVG with `viewBox` width W and side padding P = 120 px.
- **Lanes.** Published at y = 40; Effective at y = 100.
- **Placement.**
  - Markers are placed by published date.
  - Each effective marker is placed on its own lane by effective date, using a shared x-scale over [min(published ∪ effective), max(…)].
  - Each effective marker is joined to its version by a dotted connector.
- **Label anchoring.** The first marker uses `text-anchor=start`, the last uses `end`, and the others use `middle`. A single marker is centred.
- **Check.** Every text `getBBox()` must lie within the viewBox at the three viewport widths (Playwright).

## TE-D§5 UI
- **List.** A DS ListRow with two lines, a filter input, a change-state ToggleGroup and Load more.
- **Comparison**, in this order:
  - header: product, labeler, set ID with a copy button, DailyMed link;
  - coverage statement (FS-19 or FS-20, caution style);
  - scope line: "Versions v{a} and v{b}";
  - timeline;
  - property table: two columns plus a "changed" badge column;
  - declaration diff table: operation filter (manufacture | all), and a status column with text and icon. Each "earlier only" row renders FS-10 through `FixedStatement`;
  - product diff table;
  - the "Derived graph result — comparison" label.
- **Snapshot mode.**
  - a table of the 42 rows;
  - the summary "5 of 42 current versions no longer declare North Cove for manufacture";
  - FS-21;
  - a row action that opens the document comparison.

## TE-D§6 Testing
**Unit.**
- `diffVersions()`: both, earlierOnly and laterOnly; all operations versus manufacture only; empty versions; FS-10 attached exactly to the earlierOnly rows.

**Data (real store).**
- 200 multi-version documents; changed = 37; unchanged = 163.
- Every two-version document has exactly one current version.
- The snapshot comparison returns 42 rows with 5 not declaring, identical to the G4 fixture.
- Every comparison has `versionScope = EXPLICIT_VERSION_PAIR` and a `versionPair` matching its two version keys, and `registrationBasis = NOT_INCLUDED`.
- The snapshot comparison has `versionScope = NORTH_COVE_ASOF_2024_09_25`.

**Wording.** Run on the Temporal surface, in `tests/grounding/wording-v2.test.ts` and the e2e scan.
- The FS-10 text block alone passes.
- These all fail:
  - FS-10 with an appended clause;
  - FS-10 with "does not show" changed to "shows";
  - FS-10 in different letter case;
  - "Production stopped at this site.";
  - "The declaration was transferred to another site.";
  - "This site was replaced."

**UI (real store).**
- Load more reaches all 200 documents.
- No clipped timeline text at the three widths.
- No overflowing list rows.
- Explorer hand-off and return.
