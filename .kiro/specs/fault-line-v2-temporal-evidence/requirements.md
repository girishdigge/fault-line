# Requirements Document — Fault Line V2: Temporal Evidence Intelligence (child spec TE)

Parent: `.kiro/specs/fault-line-v2/` (provenance V2-D§6; fixed statements V2-D§13; categories V2-D§14).

Data basis: `research/fault-line-v2/08-existing-data-capability-map.md` §5:
- 2,701 documents have one stored version.
- 200 documents have two stored versions; 37 of these have a changed manufacture-site set.
- Each two-version document has exactly one current version.

Guided G4: 42 label sets; 5 no longer declare North Cove in their current version.

## Introduction
Temporal Evidence lets an analyst compare the **stored** versions of a label document. It shows which declarations appear or disappear between them, and keeps publication and effective dates separate.

The store holds at most two versions per document. The feature therefore presents a **two-version comparison with an explicit coverage statement**, not a complete history or timeline (D-13).

It never explains *why* a declaration changed, and never treats a removal as proof that production stopped. A comparison is a **Derived graph result — comparison** (V2-D§14). Its provenance carries `versionScope = EXPLICIT_VERSION_PAIR` with both version keys.

## Glossary
| Term | Definition |
|---|---|
| Published date | `LabelVersion.published`: the date DailyMed published that version (DailyMed history) |
| Effective date | `LabelVersion.effective`: the SPL `effectiveTime` set by the labeler. It can predate publication by years |
| Stored versions | The versions of a set ID present in the packaged store. DailyMed may hold more |
| Declaration key | (operation, establishment DUNS) within a version |
| Version-pair comparison | A comparison of two named stored versions. Scope `EXPLICIT_VERSION_PAIR`, `versionPair = { earlier, later }` |
| Snapshot comparison | North Cove only: as-of 2024-09-25 versus current, using the existing `compare_label_versions` template (G4). Scope `NORTH_COVE_ASOF_2024_09_25` |

## Requirements

### TE-R1 Document discovery
1. THE SYSTEM SHALL list documents with more than one stored version (200). The list SHALL be paged (25 per page, maximum 50), with a working "Load more", and SHALL show a total from a count query (fixes F-08).
2. THE SYSTEM SHALL filter the list:
   - by text: a set ID prefix of at least 8 characters, a product name or a labeler name;
   - by change state: any, manufacture-site set changed (37), or unchanged.
3. Searching by set ID for a one-version document SHALL open it with the TE-R2 coverage statement instead of returning "not found".
4. List rows SHALL show the product name, labeler, set ID prefix and stored version count. Rows have two lines and SHALL NOT overflow (fixes F-04).

### TE-R2 Coverage statement (data and evidence)
1. Every comparison SHALL show FS-19 (`EXPLORE_NOTES.temporalCoverage`) with N filled in.
2. A document with one stored version SHALL show its details, FS-20 (`EXPLORE_NOTES.temporalSingleVersion`) and no change indicators.
3. THE SYSTEM SHALL provide the public DailyMed history URL for the set ID as an external link that the user opens. The app SHALL never fetch it.

### TE-R3 Version timeline
1. THE SYSTEM SHALL draw a horizontal axis of **published** dates, with one marker per stored version. Each marker SHALL be labelled with the version number, and with "current" where applicable.
2. Effective dates SHALL be drawn on a **separate lane** labelled "Effective (labeler-set)", with a connector to the version's published marker. They SHALL never share the published axis label.
3. No timeline text SHALL be clipped at 1280×720, 1440×900 or 1920×1080. The first and last labels SHALL be anchored inward (fixes F-05).
4. THE SYSTEM SHALL NOT draw markers, ticks or segments for versions that are not stored.

### TE-R4 Side-by-side version properties
1. THE SYSTEM SHALL show the two versions side by side, with these properties:
   - version number;
   - published date and effective date;
   - current flag;
   - labeler (name and DUNS);
   - document ID and label-version ID.
2. Differing values SHALL be marked with a "changed" badge (text, not colour alone). Absent properties SHALL show "not stored".

### TE-R5 Declaration comparison
1. THE SYSTEM SHALL compare declarations of all operations, keyed by (operation, establishment DUNS). It SHALL classify each key as "in both", "only in the earlier stored version" or "only in the later stored version".
2. The default view SHALL show manufacture declarations, with a toggle for all operations.
3. Each establishment SHALL show its name, DUNS, FEI (or "not stored"), its stored `identity_basis` value verbatim, and the number of linked product NDCs per version. The comparison does not return registration information (no `REGISTERED_BY`, registrant or registrant status), so its provenance has `registrationBasis = NOT_INCLUDED` (V2-D§6).
4. A declaration absent from the later stored version SHALL be labelled "not declared in the later stored version". It SHALL be accompanied by exactly one fixed caveat, FS-10 (`EXPLORE_NOTES.temporalDeclarationAbsence`), defined centrally in V2-D§13:
   > A declaration absent from the later stored version is not declared in that version. The data does not say why, and this absence does not show that production stopped or moved.
   
   UI copy and other documents SHALL reference the constant and SHALL NOT paraphrase it.
5. Change indicators SHALL appear only where the two stored versions differ in the store. No change SHALL be inferred from missing data.

### TE-R6 Product listing comparison
1. THE SYSTEM SHALL compare the products listed by each version (`LISTS`), by product NDC, using the same three classes as TE-R5.1.

### TE-R7 Snapshot comparison (North Cove, G4)
1. THE SYSTEM SHALL offer the North Cove snapshot comparison: as-of 2024-09-25 versus current for the 42 label sets, 5 of which no longer declare North Cove for manufacture in the current version.
   - It SHALL reuse the existing `compare_label_versions` template and match Guided G4 exactly.
   - Its provenance SHALL carry `versionScope = NORTH_COVE_ASOF_2024_09_25`.
2. THE SYSTEM SHALL show FS-21 (`EXPLORE_NOTES.asofRule`). No global as-of mode is offered (V2-R2.8).
3. Each row SHALL open its document in the TE-R4/TE-R5 comparison when both versions are stored, or show the coverage statement when they are not.

### TE-R8 Navigation to evidence
1. Every declaration, establishment, labeler, product and version in this feature SHALL open in the Network Explorer (NX-T9), focused on the stored path label version → declaration → establishment (→ product).
2. Returning from the explorer SHALL restore the selected document and comparison mode.

### TE-R9 Dates and wording (data and evidence)
1. Published and effective dates SHALL always carry their labels. A bare "date" SHALL NOT appear in this feature.
2. On the Temporal surface, the words "stopped", "discontinued", "moved", "transferred" and "replaced" SHALL NOT be used **affirmatively** to describe a declaration change.
   - The **only** permitted occurrence of any of these words is inside the complete, exact text block FS-10.
   - FS-10 is on the V2-R2.1 exact-string allowlist (V2-D§13).
   - Any other text block containing one of these words fails the wording test. This includes an altered, truncated, case-changed or extended FS-10.

## Deferred (TE)
- Multi-version timelines (needs DailyMed history ingestion; research file 04, v3).
- An animated time slider (Bloom-style slicer): with two versions per document it would add no information.
- Explanations for changes (no source data).
