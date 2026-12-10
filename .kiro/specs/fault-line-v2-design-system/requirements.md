# Requirements Document — Fault Line V2: Design System (child spec DS)

Parent: `.kiro/specs/fault-line-v2/` (programme requirements V2-R1…V2-R11; fixed statements V2-D§13). Research basis (workspace research archive): `research/fault-line-v2/11-visual-design-research.md` and `06-graph-performance-benchmark.md` (label readability). Baseline audit: `docs/product-excellence/v2-baseline-audit.md`.

## Introduction
The design system gives every V2 surface (Guided, Network Explorer, Concentration, Temporal, Workspace, Brief) one dark analytical visual language. It also gives the graph a visual grammar in which type, direction, grouping, uncertainty and selection are each encoded **without relying on colour alone**. It changes presentation only. It must not change evidence content, Guided-mode figures or existing test IDs.

## Glossary
| Term | Meaning |
|---|---|
| Token | A named CSS custom property (colour, space, radius, type size, motion) |
| LOD | Level of detail of a graph node: `card`, `pill` or `dot`, chosen by the zoom level |
| Group node | A presentation-only node that stands for a set of stored relationships of one kind. It is never a stored Relate entity |
| Presentation connector | The line between a node and its group node. A visual aid, never a stored relationship |
| Surface 0/1/2 | Background, panel and raised layers |

## Requirements

### DS-R1 Tokens and theme (functional, non-functional)
**User story:** As a developer, I want one token set, so that every view looks consistent and contrast is guaranteed.
1. THE SYSTEM SHALL define colour, typography, spacing, radius, elevation and motion tokens as CSS custom properties in one stylesheet, using the values in design DS-D§2.
2. THE SYSTEM SHALL apply the same token set to the Guided view, the explorer views and the brief, so that switching views does not switch theme. The Guided change is visual only: its behaviour, test IDs, wording and figures stay unchanged (D-17, V2-R1.8).
3. WHEN a component needs a colour THE SYSTEM SHALL use a token, not a literal hex value. A lint or test check SHALL fail on new literal colours in `web/src/` outside the token file and the graph style map.
4. Text tokens SHALL meet WCAG 2.1 AA contrast on their intended surfaces: ≥ 4.5:1 for text below 18.66 px bold or 24 px regular, and ≥ 3:1 for UI component boundaries and graph strokes against surface-0.
5. Red (`--danger`) SHALL be used only for errors and failed requests. It SHALL NOT encode any data value.

### DS-R2 Typography (usability, accessibility)
1. THE SYSTEM SHALL use the type scale 11/12/13/14/16/20 px with tabular numerals for every count and monospace only for identifiers and relationship types.
2. THE SYSTEM SHALL NOT render any graph text smaller than 9 CSS px on screen. WHERE the zoom would make it smaller, the node SHALL switch LOD (DS-R6) instead.
3. Interface text SHALL remain readable and not clipped at browser zoom 100 % and 125 % at 1280×720, 1440×900 and 1920×1080.

### DS-R3 Core components (functional)
1. THE SYSTEM SHALL provide these components, each with default, hover, focus-visible, active, disabled and (where applicable) selected states:
   - controls: Button (primary, secondary, ghost, danger), IconButton, ToggleGroup, TextInput and SearchInput, Select, Checkbox, Tabs;
   - indicators: Badge (neutral, accent, caution, danger, category);
   - overlays: Tooltip, Popover/Menu, Dialog, Drawer, Toast;
   - data display: DataTable, ListRow, Panel/Section, KeyValue list, Kbd;
   - states: Skeleton, EmptyState, ErrorBanner, PartialBanner;
   - wording: FixedStatement, which renders a catalogue statement (V2-D§13) as one complete text block.
2. A ListRow SHALL support two-line content without overflow. Two-line list items SHALL NOT be built from the Button component (baseline audit F-04).
3. Component styles SHALL live in the same cascade layer as Tailwind utilities, or be expressed as utilities. A component class SHALL NOT silently override utility classes applied to the same element (root cause of F-04).
4. DataTable SHALL support sortable columns with `aria-sort`, a sticky header, right-aligned tabular numerals, row selection with a visible selected state, and a caption that states grain and snapshot.
5. Every icon-only control SHALL have an accessible name and a tooltip.

### DS-R4 Application shell and responsive layout (usability)
1. THE SYSTEM SHALL provide an app shell with a header, view tabs (Guided, Explorer, Concentration, Label versions, Workspace when enabled), store status (hash prefix, counts, Relate version) and a help entry.
2. The explorer workspace SHALL have a left rail (default 240 px, collapsible to a 48 px icon rail), a flexible canvas, and a right inspector (default 360 px, resizable 300–480 px, collapsible).
3. WHEN the viewport is 1280×720 THE SYSTEM SHALL start with the left rail collapsed and keep the canvas at ≥ 60 % of the viewport width.
4. WHEN the viewport is narrower than a panel's minimum THE SYSTEM SHALL present that panel as an overlay drawer, not shrink it below its minimum.
5. Panel collapsed or expanded state and sizes SHALL persist in local storage per browser and be restorable with a "Reset layout" action.
6. THE SYSTEM SHALL show no horizontal page scrollbar at 1280×720, 1440×900 or 1920×1080.

### DS-R5 Graph node visual language (functional, accessibility)
1. Each stored entity type SHALL have a distinct icon, an accent hue, a type label and a title rule, as listed in DS-D§5.1. Type SHALL be identifiable from the icon and type label without colour.
2. A full-LOD node card SHALL show the type label, a title (truncated with an ellipsis and the full text in a tooltip), an identifier subtitle and, where applicable, a `+N not loaded` badge. Every card text element SHALL be sized so that it is ≥ 9 px on screen at the card threshold zoom (design DS-D§5.2).
3. Declaration cards SHALL show the operation and, when the loaded graph provides them, the labeler and product. They SHALL NOT repeat the establishment name, which the card's connection already shows (F-09 identical-card problem).
4. Group nodes SHALL use a dashed outline, a "GROUP" type label, a stack icon, the member count and the relationship type and direction. They SHALL never use the solid entity accent stripe.
5. Selected, hover, neighbour, dimmed, on-path, partial and missing-data states SHALL be visually distinct, and each SHALL be distinguishable without colour (outline width, glow, opacity, badge or pattern).

### DS-R6 Level of detail (performance, usability)
1. THE SYSTEM SHALL render nodes as `card` at zoom ≥ 0.75, `pill` at 0.40 ≤ zoom < 0.75 and `dot` below 0.40.
2. WHILE a node is selected, hovered or on the highlighted path THE SYSTEM SHALL keep a readable label for it at any zoom.
3. Changing LOD SHALL NOT recompute layout or change node positions.
4. A node component SHALL re-render on zoom only when its LOD level changes, not on every zoom step (design DS-D§6; benchmark `rfopt`).

### DS-R7 Graph edge visual language (functional, accessibility)
1. Every edge SHALL be drawn in its stored direction, with a closed arrowhead at the end node.
2. Relationship categories SHALL be distinguished by stroke pattern as well as colour: declaration chain solid; labeler and listing dashed; registration dotted; version history dash-dot; other fine-dotted.
3. Edge labels (relationship type in monospace) SHALL be shown when the visible graph has ≤ 30 edges, and always for selected, hovered, on-path or selection-adjacent edges. Edge labels SHALL obey DS-R2.2: hidden below zoom 0.75 unless selected, hovered or on the path, in which case they render at a fixed screen size.
4. A presentation connector SHALL be drawn with a distinct double-dash pattern and a count label such as `AT ×165`. Its accessible name SHALL contain "presentation connector". It SHALL never be counted, listed or exported as a stored relationship.
5. The legend SHALL be generated from the relationship types and node types present in the current visible graph. Stored relationship types and presentation connectors SHALL be listed separately.

### DS-R8 States: loading, empty, partial, error (usability)
1. Every data region SHALL have a loading state (skeleton or labelled spinner naming the query), an empty state that explains why it is empty and what to do, and an error state that shows the error code and message with Retry and Dismiss.
2. A partial-graph banner SHALL appear whenever any visible node has unloaded relationships or deferred summary buckets. It SHALL render the fixed statement FS-17 (`EXPLORE_NOTES.partialGraph`) with the counts filled in.
3. "No path found" SHALL be shown in caution style with the fixed statement FS-14 (`EXPLORE_NOTES.noStoredPath`).

### DS-R9 Motion and reduced motion (accessibility)
1. Viewport transitions SHALL last ≤ 250 ms. New nodes SHALL appear at their final positions with a fade of ≤ 150 ms, and existing nodes SHALL NOT move during expansion.
2. WHEN `prefers-reduced-motion: reduce` is set THE SYSTEM SHALL disable all transitions and animations, including React Flow viewport animations (duration 0).

### DS-R10 Focus and keyboard visibility (accessibility)
1. Every interactive element SHALL show a visible focus indicator with ≥ 3:1 contrast against its surroundings.
2. Keyboard shortcuts SHALL be listed in a shortcuts dialog opened with `?`.

## Deferred (DS)
- A light theme (single dark theme in v2).
- User-customisable colour schemes.
- Print styles other than the brief's (IW spec).
