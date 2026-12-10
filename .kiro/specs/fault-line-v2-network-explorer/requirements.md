# Requirements Document — Fault Line V2: Network Explorer (child spec NX)

Parent: `.kiro/specs/fault-line-v2/`. It holds the cross-cutting requirements V2-R1…V2-R11, the budgets in V2-R5, the provenance DTO (V2-D§6), the fixed statements (V2-D§13) and the evidence categories (V2-D§14).

Research: `research/fault-line-v2/05`–`07` (graph technology), `08` (data capability, hubs, path semantics) and `10` (vision).

Baseline findings: `docs/product-excellence/v2-baseline-audit.md`, register F-01…F-22.

## Introduction
The Network Explorer is Fault Line's signature experience. An analyst starts from any real entity and sees its declared neighbourhood.
- Large neighbourhoods are **grouped**, not exploded.
- The analyst expands step by step within a visible budget.
- Every node and relationship can be inspected: stored properties, direction, meaning, version scope and provenance.
- The analyst can find bounded paths whose **kind** is stated.

Everything comes from fixed, parameterised Relate queries on the read-only packaged store. The browser never holds the whole graph and never sends Cypher.

## Glossary
| Term | Definition |
|---|---|
| Stored element | A node or relationship that exists in `data/faultline.rl`, identified by its store ID (`n<id>`, `r<id>`) |
| Summary bucket | A server-computed count of stored relationships around one node, keyed by (relationship type, stored direction, neighbour label, optional facet) |
| Group (presentation group) | A UI-only node that stands for one summary bucket. Key `g:<nodeKey>:<signature>`. **Not a stored element** |
| Presentation connector | The line from a node to one of its groups. Key `c:<nodeKey>:<signature>`. **Not a stored relationship** |
| Facet | An extra grouping dimension for specific hubs: declaration operation and labeler (Establishment ← AT); operation (LabelVersion → DECLARES); current or not (Organization ← LABELED_BY); operation (Product ← FOR) |
| First ring | The visual node elements drawn around the focus when an entity is opened: inline stored neighbours plus groups. **At most 24 in total** (V2-R5.4) |
| Deferred bucket | A summary bucket not drawn at open because the first ring is full. Listed off-canvas under "More groups" |
| Visual node element / visual edge element | As in the parent glossary. Budget accounting: nodes = stored nodes + groups (≤ 250); edges = stored relationships + presentation connectors (≤ 500) |
| Version scope | As in the parent glossary. The Explorer's discovery and traversal scope is `ALL_STORED_VERSIONS` |
| Path mode | `manufacturing` (default), `declaration` (any operation), or `evidence` (general connectivity over the evidence relationship set) |
| Path kind | A classification of a returned path, computed from its relationship categories and declaration operations (NX-R5.5) |

## Requirements

### NX-R1 Global entity search
**User story:** As an analyst, I want to find a real entity by any identifier or name I have, so that I can start an investigation from it.
1. THE SYSTEM SHALL search:
   - establishment: DECRS name, declared name, address, DUNS, FEI;
   - organization: name, DUNS;
   - product: name, product NDC, NDC prefix;
   - package: package NDC, resolving to its package node;
   - label document: set ID, or a set-ID prefix of at least 8 characters;
   - label version: `setid@version`;
   - event: name, event ID.
2. THE SYSTEM SHALL detect identifier formats and match them exactly:

   | Input | Treated as |
   |---|---|
   | 9 digits | DUNS |
   | 1–10 digits | FEI, normalised to 10 digits with leading zeros (the store holds `0001025114`; sources often print `1025114`) |
   | `^\d{4,5}-\d{3,4}$` | product NDC |
   | three-segment NDC | package |
   | UUID | set ID |
   | `UUID@n` | label-version ID |
3. **Results and previews:**
   - Results SHALL be grouped by entity type. Each hit SHALL show its title, subtitle and matched field.
   - Each hit SHALL also show a bounded **relationship preview**: stored relationship counts by relationship type, stored direction and neighbour type, labelled with their meaning and the scope "all stored label versions" (for example "876 declarations name this establishment (AT ←)").
   - Previews SHALL be computed by one batched, fixed preview query per result type over the at most 8 returned hit keys.
   - WHEN a preview cannot be computed THE SYSTEM SHALL show FS-30 ("Preview unavailable."), never an inferred count. An unavailable preview SHALL show no relationship counts and no registration statements, and SHALL NOT imply that any registration information was retrieved.
   - **Registration preview rows.** A preview row of type `REGISTERED_BY` is registration information (V2 glossary). Its meaning SHALL be rendered as FS-05 (`RELATIONSHIP_MEANING.REGISTERED_BY`, the relationship-level caveat), together with FS-25 (`EXPLORE_NOTES.registrationBasis`), as V2-R2.2 requires.
   - **Registration basis of the response.** `provenance.registrationBasis` SHALL be `DECRS_2026_12_04` if and only if at least one returned preview with status `ok` contains a `REGISTERED_BY` row. Otherwise it SHALL be `NOT_INCLUDED` (V2-D§6 rule). Search hits never show FS-05 or FS-25 when the basis is `NOT_INCLUDED`.
   - WHEN more hits exist than are shown (the sentinel row is present) THE SYSTEM SHALL show FS-29 ("More results available — refine your query."). It SHALL NOT show a numeric "N more" unless a dedicated count template supplies the exact number.
4. THE SYSTEM SHALL:
   - debounce input (250 ms);
   - require 2–80 characters;
   - cancel superseded requests;
   - ignore stale responses.
5. Results SHALL be navigable with arrow keys. Enter opens the highlighted hit, and Escape closes the list.
6. WHEN nothing matches THE SYSTEM SHALL say which fields were searched and show example identifier formats.
7. Investigation presets SHALL resolve to stored keys, not free text. "North Cove establishment" SHALL open DUNS 059140764 (store key n898). This fixes F-01.

### NX-R2 Open and focus an entity
1. WHEN a search hit, preset, deep link or hand-off from another view is opened THE SYSTEM SHALL:
   - resolve the stored element and make it the focus;
   - load its neighbourhood summary (NX-R3);
   - populate the inspector;
   - push a history entry;
   - show the version scope ("All stored label versions") and, when registration information is shown, FS-25 together with FS-05 or FS-01 as V2-R2.2 requires.
2. After opening, the viewport SHALL fit the focus and its first ring at a zoom that renders full cards (≥ 0.75), where they fit. Otherwise it SHALL centre on the focus at zoom 0.75 and show the minimap.
3. Opening a new entity SHALL replace the visible graph by default. A "Keep current graph and add" option SHALL merge into the visible graph, subject to the budget.
4. Label-version nodes SHALL show whether they are the current version or an earlier stored version. Traversal shows all stored versions unless a filter restricts it.

### NX-R3 Neighbourhood summary and hub grouping
**User story:** As an analyst, I want a hub's neighbourhood summarised into meaningful groups, so that a site with hundreds of declarations is understandable at a glance.
1. THE SYSTEM SHALL request a server-computed neighbourhood summary of at most 40 summary buckets. Each bucket counts stored relationships by (relationship type, stored direction, neighbour label, facet), using count queries.
2. **First-ring allocation.** THE SYSTEM SHALL allocate the first ring deterministically (NX-D§6.3), with **at most 24 visual node elements in total**.
   - A bucket with ≤ 8 relationships that fits the remaining slots SHALL be drawn as its stored member nodes and relationships. Each member uses one slot.
   - Any other bucket SHALL be drawn as one group node, using one slot, while slots remain.
   - Buckets left over SHALL be **deferred**: not drawn, and listed off-canvas under "More groups (n)", each with its count and an "Add to graph" action.
3. Facets SHALL be applied as defined in the glossary. For North Cove the first ring SHALL contain:
   - 6 groups, for example "165 manufacture declarations · Baxter Healthcare Corporation" and "26 api manufacture declarations · Baxter Healthcare Corporation";
   - 5 inline manufacture declarations by Fenwal, Inc.;
   - the inline registrant;
   - the inline Helene event.
   
   Versions with no stored labeler SHALL be grouped as FS-28 ("Labeler not stored for this label version.").
4. A group node SHALL show its count, relationship type, stored direction, neighbour type, facet and "loaded k of N". It SHALL be visually distinct from stored entities (DS-R5.4). Its connector SHALL be visually marked as a presentation connector (DS-R7.4).
5. Selecting a group SHALL open the group inspector, which shows:
   - what the group summarises, and FS-16 ("This group summarises stored relationships. It is not a stored entity.");
   - the member list (paged, 25);
   - actions: load the next page into the graph, load a chosen member, collapse.
6. Group members SHALL load in a deterministic order (documented per facet) and SHALL be reconciled with elements already visible (NX-R4.4).
7. Groups and connectors SHALL NOT:
   - be selectable as path endpoints;
   - be exported or captured as stored entities or relationships;
   - be counted in any count shown as evidence.

### NX-R4 Progressive expansion, budgets and reconciliation
1. THE SYSTEM SHALL NOT load the whole store into the browser. Every element SHALL arrive through a bounded query (page ≤ 50 relationships; default 25).
2. **Budget enforcement:**
   - THE SYSTEM SHALL enforce the visual budgets of V2-R5.4: ≤ 250 visual node elements (stored nodes plus groups) and ≤ 500 visual edge elements (stored relationships plus connectors).
   - Every load, add-group or merge action SHALL compute the elements it would add and **reserve budget before changing the graph**.
   - WHEN an action would exceed a budget THE SYSTEM SHALL leave the graph, positions and history unchanged. It SHALL explain which budget would be exceeded, and offer focus mode, collapse, hide, or "Replace view with this neighbourhood".
3. "Expand next level" SHALL add the neighbourhood **summaries** of the focus's visible first-ring stored nodes, with each first ring allocated as in NX-R3.2. It SHALL proceed only if the projected visual elements fit the budget.
4. Stored nodes and relationships SHALL be keyed by store ID and appear once, however many queries return them. A group SHALL report members already visible ("k already shown") instead of duplicating them.
5. Paging state SHALL be kept per (node, group signature). Changing filters SHALL NOT reuse an offset obtained under a different filter. This fixes F-02.
6. **Cancellation:**
   - Every expansion and group request SHALL be cancellable.
   - A superseded request SHALL be aborted, and its response ignored by a sequence guard.
   - Requests on different channels (search, graph, path, inspector, aggregates) SHALL NOT cancel each other. This fixes F-15.
7. Statement timeouts (5 s, server-side) SHALL surface as `QUERY_TIMEOUT` with Retry, and the graph SHALL be left unchanged.

### NX-R5 Path exploration
**User story:** As an analyst, I want to check whether and how two entities are connected by stored evidence, and what kind of connection it is.
1. THE SYSTEM SHALL let the analyst choose two stored entities (start and end) from the graph, the inspector or search. Groups SHALL NOT be eligible.
2. THE SYSTEM SHALL offer three path modes, each with a fixed relationship set:
   - `manufacturing` (default): AT, DECLARES, FOR, LABELED_BY. Every Declaration on the path has `operation = 'manufacture'`.
   - `declaration`: the same relationship types, any operation. Each declaration's operation is shown.
   - `evidence`: AT, DECLARES, FOR, LABELED_BY, LISTS, HAS_VERSION, NEXT_VERSION, REGISTERED_BY, AFFECTED.
   
   CONTAINS, HAS_PACKAGE and FOR_PACKAGE SHALL never be traversed, and the UI SHALL show FS-26.
3. THE SYSTEM SHALL return up to 3 shortest paths of at most 6 relationships, in a deterministic order. It SHALL state when more paths of equal length may exist.
4. For each path THE SYSTEM SHALL list every node and every relationship in order:
   - each relationship: its type, stored direction (`start → end`, with names) and fixed meaning;
   - each declaration: its operation;
   - each label version: its published and effective dates, separately labelled, and whether it is the current or an earlier stored version.
5. **Path kind and caveats:**
   - THE SYSTEM SHALL classify each path and title it by kind: **Manufacturing-declaration path**; **Declaration path (operations: …)**; **Labeling path**; **Registration path**; **Regulatory-event path**; or **General connectivity path** (mixed).
   - Only the first kind may be described as a manufacturing-declaration path.
   - Registration segments (`REGISTERED_BY` steps) SHALL carry FS-05 and FS-25. This is the relationship-level form of the V2-R2.2 caveat.
   - Event segments SHALL carry FS-13.
   - Non-manufacture declarations SHALL carry FS-15.
   - This fixes F-07.
6. WHEN no path exists within the mode and hop limit THE SYSTEM SHALL:
   - say so in caution style;
   - state the mode and the hop limit;
   - show FS-14;
   - offer the next broader mode.
7. The path SHALL be highlighted in the graph. Missing path elements SHALL be added without moving existing nodes, after budget reservation (NX-R4.2).
8. Path search SHALL never use name similarity or any fuzzy matching.
9. A path result SHALL be labelled **Derived graph result — path** (V2-D§14). It SHALL never be labelled a direct fact, even though every element on it is stored.

### NX-R6 Selection and inspection
1. Clicking, or pressing Enter or Space on, a focused node, edge or group SHALL select it and populate the inspector. Escape SHALL clear the selection. This fixes F-12.
2. The node inspector SHALL show:
   - type, title and store element key;
   - its evidence category (Direct graph fact or External-source fact);
   - every stored property, distinguishing "not stored" (absent) from "null";
   - dates, each labelled with its source meaning: Published (DailyMed), Effective (labeler-set), Posted, Event date, As-of date;
   - the type's fixed statements (for example, establishment: FS-27). WHEN the stored relationship counts include `REGISTERED_BY`, FS-05 and FS-25 SHALL be shown beside that count (V2-R2.2, relationship level);
   - stored relationship counts by type and direction;
   - provenance: the query that brought the node into view (route, templates, parameters, requested-at time, elapsed ms), version scope, registration basis and store hash;
   - contextual actions.
3. The edge inspector SHALL show:
   - relationship type and category;
   - stored direction, with both endpoint names and keys;
   - the fixed meaning (`RELATIONSHIP_MEANING`);
   - stored properties, or "no properties are stored on this relationship";
   - the endpoint evidence fields that carry its source, for example `Declaration.location` (the SPL establishment XPath);
   - the fixed statements for REGISTERED_BY (FS-05 and FS-25), AFFECTED (FS-13) and FOR_PACKAGE (FS-04).
4. The group inspector SHALL meet NX-R3.5.
5. Contextual actions SHALL include, where valid:
   - expand, or load the next page;
   - collapse, hide, focus, centre;
   - start a path, or find a path to here;
   - add to evidence (IW-R2, from V2.4);
   - open in Concentration (establishment, labeler);
   - open in Label versions (label version, document).
6. A selected element SHALL never show an empty inspector. Loading and error states SHALL be shown in place.

### NX-R7 Filters, legend and find
1. Node-type and relationship-type filters SHALL hide matching visible elements client-side and show counts per type. The status line SHALL report how many elements filters hide.
2. WHEN relationship-type filters are active THE SYSTEM SHALL pass the allowed types explicitly to later summary and group requests, and SHALL key paging by that filter signature (NX-R4.5).
3. The legend SHALL be generated from the visible graph (DS-R7.5). It SHALL list stored relationship types and presentation connectors separately.
4. "Find in graph" SHALL match the titles, subtitles and identifiers of visible elements, and SHALL select and centre the chosen match.
5. Hidden elements SHALL be listed under "Hidden (n)" with Unhide and Unhide all. This fixes F-17.
6. Focus mode SHALL show only the selected node and its visible neighbours, until it is switched off.

### NX-R8 History and state continuity
1. THE SYSTEM SHALL record undoable steps for open, expand, load page, add deferred group, collapse, hide, unhide, path, filter change, layout change and reset. It SHALL keep at least 50 steps, with Back and Forward.
2. A history panel SHALL list the labelled steps. Selecting a step SHALL restore it.
3. Graph content, positions, selection, filters and layout SHALL be preserved when the analyst:
   - inspects an element or selects edges;
   - changes filters or layout;
   - switches to another view and returns;
   - opens a hand-off from another view and goes Back.
4. Reset SHALL clear the visible graph and filters, and SHALL itself be undoable.

### NX-R9 Layouts
1. THE SYSTEM SHALL offer four layouts: Radial (focus-centred), Layered left-to-right, Layered top-to-bottom and Force.
2. Each layout SHALL be deterministic: the same visible graph and focus SHALL give identical positions.
3. **When layout runs:**
   - Layout SHALL run only when a graph is opened, when the layout mode changes, or on an explicit "Re-layout".
   - Selection, hover, filter and inspector changes SHALL NOT trigger layout.
   - Expansion SHALL place only new elements. Existing elements SHALL NOT move.
4. Changing layout SHALL keep the selection, focus, filters and path highlight.
5. Each layout SHALL complete within the layout budget (V2-R5.5) at the maximum visual budget. A layout that cannot SHALL be disabled at that size, with an explanation.
6. Layered layouts SHALL respect stored direction: following a relationship forward moves one rank right (or down). The existing deterministic layered algorithm is the V2 baseline. No layout dependency is added (V2-R1.6, D-05).

### NX-R10 Viewport controls
1. THE SYSTEM SHALL provide:
   - pan, by dragging, and by arrow keys when the canvas is focused;
   - zoom, by wheel, by pinch, and by the + and − buttons and keys;
   - Fit all, Fit selection and Centre selected;
   - a minimap that is pannable and zoomable.
2. Viewport transitions SHALL follow DS-R9.

### NX-R11 Partial graph and truncation
1. WHEN any visible node has unloaded relationships, or summary buckets are deferred, THE SYSTEM SHALL show the partial-graph banner (FS-17), a `+N` badge on each affected node or group, and the "More groups (n)" count.
2. The status line SHALL show, as separate values:
   - stored nodes;
   - presentation groups;
   - stored relationships;
   - presentation connectors;
   - budget use (for example "Visual nodes 143 / 250 · visual edges 210 / 500").
3. THE SYSTEM SHALL NOT present a partial graph as complete in any text, export, legend or count.

### NX-R12 Keyboard and accessible alternative
1. **Shortcuts** (listed in the `?` dialog):

   | Key | Action |
   |---|---|
   | `/` | search |
   | Esc | clear |
   | Enter or Space | select the focused element |
   | E | expand |
   | C | collapse |
   | H | hide |
   | F | fit |
   | `.` | centre |
   | P | start or finish a path |
   | Alt+← | Back |
   | Alt+→ | Forward |
2. Expansion, path and error outcomes SHALL be announced in an aria-live region (for example "Loaded 25 of 165 manufacture declarations").
3. THE SYSTEM SHALL offer a **List view** of the visible graph, as an accessible alternative to the canvas. It SHALL contain tables of stored nodes, groups, stored relationships and connectors, each type clearly labelled, sharing the canvas selection and inspector.

### NX-R13 Loading, empty and error states
1. Each action SHALL show a progress state naming the query. Errors SHALL show code, message, Retry and Dismiss, without discarding the graph.
2. The empty explorer SHALL offer search, presets that resolve to stored keys, and a one-line explanation of what the graph can and cannot show.

### NX-R14 Provenance
1. Each visible stored element SHALL record:
   - the first query that returned it, as the shared `Provenance` DTO (V2-D§6) including version scope and registration basis;
   - every group or path that refers to it.
2. Provenance SHALL be shown in the inspector and carried verbatim into evidence capture (IW-R2).

### NX-R15 Guided integration
1. From the Guided G1–G4 graph and inspector, any registry element SHALL be openable in the explorer by its store key, without changing Guided behaviour, wording, figures or tests (V2-R1.1–1.2).

## Deferred (NX)
- Node dragging and manual pinning (positions are layout-owned in V2).
- Saving named graph views on the server (local deep links only; IW-R5).
- Multi-select batch actions beyond path endpoints.
- WebGL rendering for more than 1,000 visible nodes, and any renderer migration (D-02, D-03).
- Dagre or any other layout dependency (D-05).
