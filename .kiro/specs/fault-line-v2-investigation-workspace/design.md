# Design Document — Fault Line V2: Investigation Workspace and Evidence Brief (IW)

## IW-D§1 Overview and persistence decision
- **State:** `web/src/workspace/store.ts`. A small external store following the existing `web/src/lib/store.ts` pattern (`useSyncExternalStore`). No new state library.
- **Persistence:** browser `localStorage` under `fl.workspace.v1`, plus JSON export and import (D-08).
- **Alternatives rejected:**
  - Server-side JSON directory: adds a write path to a read-only server and new security surface.
  - SQLite or IndexedDB wrappers: new dependencies, and not needed at this volume.
  - Writing to the Relate store: forbidden by V2-R1.4.
- **Size budget:** an item is roughly 1–4 KB once the full provenance is included. The cap is enforced **by bytes** as well as by count: new items are refused when the serialised workspace reaches 4 MB, and the analyst is prompted to export. The IW-R1.3 count limits still apply.

## IW-D§2 Data model (`shared/workspace.ts`; Zod schema shared by export and import)
```ts
import type { Provenance } from "./explore/provenance";        // parent V2-D§6, reused verbatim
type Category = "DIRECT_FACT" | "DERIVED_GRAPH_RESULT" | "EXTERNAL_SOURCE_FACT" | "INTERPRETATION" | "UNKNOWN" | "DATA_LIMITATION";
type DerivedSubtype = "PATH" | "AGGREGATE" | "COMPARISON";
type ItemKind = "node" | "edge" | "path" | "evidenceRow" | "aggregate" | "comparison";
interface EvidenceItem {
  id: string; kind: ItemKind;
  category: "DIRECT_FACT" | "DERIVED_GRAPH_RESULT" | "EXTERNAL_SOURCE_FACT";
  derivedSubtype: DerivedSubtype | null;        // non-null iff category = DERIVED_GRAPH_RESULT
  includesExternalSource: boolean;              // derived results containing Shortage/Event elements
  title: string; display: Record<string, string | number | boolean | null>;
  keys: { nodes: string[]; edges: string[]; groups: string[]; versionPair?: { earlier: string; later: string } };
  provenance: Provenance;                       // the response provenance, unchanged: route, template | template[], params, requestedAt, ms, storeSha256, versionScope, versionPair?, registrationBasis, grains
  capturedAt: string;                           // when the analyst captured it (distinct from provenance.requestedAt)
  note: string | null;
}
interface Finding { id: string; text: string; category: "INTERPRETATION" | "UNKNOWN" | "DATA_LIMITATION"; evidence: string[] /* ≥ 1 item id */ }
interface Investigation { schema: "fault-line.investigation.v1"; id: string; name: string; question: string; storeSha256: string; createdAt: string; updatedAt: string; items: EvidenceItem[]; findings: Finding[]; history: { action: string; key: string | null; at: string }[]; note: string | null }
```
**Category assignment.** `categoryFor(kind, detail)` implements the V2-D§14 table:

| Kind | Detail | Category | Subtype |
|---|---|---|---|
| `node` | label Shortage or Event | `EXTERNAL_SOURCE_FACT` | — |
| `node` | any other label | `DIRECT_FACT` | — |
| `edge` | type FOR_PACKAGE or AFFECTED | `EXTERNAL_SOURCE_FACT` | — |
| `edge` | any other type | `DIRECT_FACT` | — |
| `path` | — | `DERIVED_GRAPH_RESULT` | `PATH` |
| `evidenceRow` | — | `DERIVED_GRAPH_RESULT` | `PATH` |
| `aggregate` | — | `DERIVED_GRAPH_RESULT` | `AGGREGATE` |
| `comparison` | — | `DERIVED_GRAPH_RESULT` | `COMPARISON` |

`includesExternalSource` is set when a derived result contains a Shortage or Event element.

**Schema validation** rejects an item when either holds:
- any provenance field required by IW-R6.2 is missing;
- `derivedSubtype` disagrees with `category`.

## IW-D§3 Capture points
| Surface | Item kinds |
|---|---|
| Inspector | `node`, `edge` |
| Path panel | `path` |
| Concentration | `aggregate` (ranking row, matrix cell, shared-site row, multi-site row, registrant-class count); `evidenceRow` (drill-down row) |
| Temporal | `comparison` (version-pair comparison, snapshot row) |

Each capture copies the response `provenance` object unchanged, using the `firstSeen` provenance for stored elements, and adds `capturedAt`.

**Re-verify** re-issues `GET <provenance.route>?<provenance.params>`. It compares a canonical JSON of the display values and keys, and does not compare timing fields.

## IW-D§4 URL state
- `web/src/app/route.ts` parses `#/<view>?<params>`.
- Explorer params:
  - `focus`
  - `layout` (radial|lr|tb|force)
  - `sel` (node or edge key)
  - `rels` (comma-separated enum)
  - `types`
  - `path=from,to,mode`
- Writes to the URL are debounced at 300 ms using `history.replaceState`. Only Back-worthy actions (open, expand, path) use `pushState`.
- Every param is validated against the same enums and key grammar as the server.

## IW-D§5 Brief renderer (`web/src/brief/`)
- **Rendering:** a pure function `renderBrief(investigation, storeInfo): string` returns an HTML string. It is built from escaped text only, through a small tagged-template escaper (`html\`\``) that is unit-tested against injection.
- **Output:** downloaded via a `Blob` (`type: text/html`) and printed via an iframe `print()`.
- **CSS:** `@page` size, margins, and running headers showing the investigation name and store hash.
- **Sections:** follow IW-R7.1. Items are grouped by category, and category (2) items by subtype.
- **References:** rendered as `[E3]`, linking to `#E3` in the appendix.
- **Appendix:** each entry lists the provenance fields of IW-R9.1. Multi-template provenance lists every template.
- **Fixed statements:** rendered from the V2-D§13 constants by ID.

## IW-D§6 Testing
- **Unit:**
  - Schema validation: valid; invalid; oversize; multi-template provenance (`template` as an array) accepted; a missing `requestedAt`, `ms`, `versionScope` or `capturedAt` rejected; `EXPLICIT_VERSION_PAIR` without `versionPair` rejected.
  - `categoryFor`: table-driven over every kind × detail row in IW-D§2. Asserts that `path`, `evidenceRow` and `comparison` never yield `DIRECT_FACT`, and that Shortage and Event items yield `EXTERNAL_SOURCE_FACT`.
  - A finding without evidence is rejected.
  - Escaper injection cases.
  - `renderBrief`: section order; separate sections for direct facts, paths, aggregates, comparisons and external-source facts; fixed Unknowns (FS-22) and Limitations text; no `<script>` in the output.
- **UI (real store):**
  - Capture from each capture point, with categories and subtypes as in the table.
  - Re-verify reports "unchanged".
  - Export → clear storage → import round trip.
  - Deep link restore.
  - Different-store warning, simulated by editing the stored hash in the test.
  - The downloaded brief contains every referenced item and passes the wording test.
- **Security:** no network request carries workspace content (Playwright request log), and no server route accepts it.
