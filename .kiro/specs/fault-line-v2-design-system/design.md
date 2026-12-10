# Design Document — Fault Line V2: Design System (DS)

## DS-D§1 Overview
A presentation-only layer used by every view. The Guided re-theme is visual only (D-17). Built with Tailwind 4 utilities (already a dependency), Radix primitives through the `radix-ui` package (already a dependency) and lucide icons (already a dependency). **No new dependencies.**

## DS-D§2 Tokens (`web/src/design/tokens.css`)
```
--surface-0 #0b1118  --surface-1 #111a24  --surface-2 #172433  --border #2a3b4e  --border-strong #3a5169
--text-1 #e6eef7  --text-2 #b8c7d6  --text-3 #8aa0b5  --text-4 #6f8499 (≥12px meta only)
--accent #2dd4bf  --accent-bg #0e2226  --caution #f5b84a  --caution-bg #2a2415  --danger #f87171  --danger-bg #2a1215  --danger-text #ffb4b4
--ent-establishment #2dd4bf --ent-organization #7cb7ff --ent-product #c4a7ff --ent-label #9fb3c8 --ent-declaration #f5b84a --ent-misc #8aa0b5
--space-1..8 = 4,8,12,16,20,24,32,40 px   --radius-sm 4  --radius-md 6  --radius-lg 8  --radius-pill 999
--type-11..20 (11,12,13,14,16,20)   --motion-fast 150ms  --motion-base 250ms  --ease-out cubic-bezier(.2,.8,.2,1)
```
Contrast (WCAG 2.1, computed; research file 11 §3): text-1 16.2:1, text-2 11.0:1, text-3 7.0:1, text-4 4.9:1 on surface-0; accent 10.2:1; caution 10.7:1; danger-text 10.4:1 on danger-bg.

**Cascade rule (fixes F-04):** component classes are declared inside `@layer components`. Tailwind 4 orders `theme, base, components, utilities`, so utilities applied to an element override component defaults. The current `.fl-*` classes are unlayered, which is why `h-auto` lost to `.fl-btn { height }`.

## DS-D§3 Components (`web/src/design/`)
One file per component, plus `index.ts`. Radix gives Dialog, Popover, Tooltip, DropdownMenu, Tabs, ToggleGroup and Checkbox. DataTable is our own: `<table>` with a sticky `thead`, `aria-sort` and a `caption` slot. ListRow is a `<button>` or `<a>` with `display:grid` and two text rows, and no fixed height. Toasts stay on `sonner` (existing).

## DS-D§4 App shell (`web/src/app/`)
`AppShell` = Header (title, tagline, view tabs, store status, help) plus `<main>`. Views: Guided (existing panes, re-themed), Explorer, Concentration, Temporal, Workspace (feature-flagged until IW gate). Panel layout uses `react-resizable-panels` (existing dependency) with `minSize` in pixels via its pixel-size API. At 1280 px the left rail starts collapsed. Panel state is stored in `localStorage` key `fl.layout.v1`.

Guided re-theme constraint: keep every existing `data-testid`, text string and figure asserted by `tests/ui/*.spec.ts` and `tests/e2e/*`. Visual changes only.

## DS-D§5 Graph visual grammar
### §5.1 Node types
| Label | Icon (lucide) | Hue token | Type label | Title | Subtitle |
|---|---|---|---|---|---|
| Establishment | Factory | ent-establishment | ESTABLISHMENT | DECRS name, else declared name | `DUNS … · FEI …` |
| Organization | Building2 | ent-organization | ORGANIZATION | name | `DUNS …` (+ source: SPL labeler / DECRS registrant) |
| Product | Pill | ent-product | PRODUCT | name | `NDC …` |
| LabelVersion | FileText | ent-label | LABEL VERSION | `v{version} · published {date}` | `set {setid8}…` |
| SPLDocument | Files | ent-label | LABEL DOCUMENT | `Set {setid8}…` | `{n} stored versions` when known |
| Declaration | ScrollText | ent-declaration | DECLARATION | `{operation}` | `{labeler} → {product}` when known, else `{setid8}@v` |
| Package | Package | ent-misc | PACKAGE | `Package {ndc}` | package NDC |
| Ingredient | FlaskConical | ent-misc | INGREDIENT | name | key |
| Shortage | TriangleAlert | caution | SHORTAGE RECORD | generic name | `posted {date} · public signal` |
| Event | CalendarDays | caution | EVENT | name | `{eid} · {kind}` |
| *Group* | Layers | text-3 (dashed) | GROUP | `{count} {neighbour label plural}` | `{TYPE} {→/←} · {facet}` |

### §5.2 Sizes
Card 208×58 (unchanged, so existing layout constants remain valid) with text sizes in graph units: type label 12 px (uppercase, semibold), title 14 px, identifier 12 px, `+N` badge 12 px. At the card threshold (zoom 0.75) these render at 9, 10.5, 9 and 9 px, which satisfies DS-R2.2. Pill: the same 208×58 box with a 24 px title (9.6 px on screen at zoom 0.40). Dot: the same box drawn as a rounded bar with no text. The **box never changes size**, so LOD switches never move edges. Edge labels: 12 px monospace, shown at zoom ≥ 0.75, or at screen size (12 px ÷ zoom) when selected, hovered or on path.

### §5.3 Edges
| Category | Types | Dash | Hue |
|---|---|---|---|
| declaration | AT, DECLARES, FOR | solid | accent |
| label | LABELED_BY, LISTS | 7 4 | ent-organization |
| registration | REGISTERED_BY | 2 4 | caution |
| version | HAS_VERSION, NEXT_VERSION | 10 3 2 3 | ent-label |
| other | AFFECTED, CONTAINS, FOR_PACKAGE, HAS_PACKAGE | 1 3 | ent-misc |
| presentation connector | (presentation only; not a stored relationship) | 12 3 3 3 | text-3 |
Selected: width 3, accent. Path: width 2.2, caution. Adjacent to the selection: width 2.2. Dimmed: opacity .12.

## DS-D§6 LOD implementation
Each node component subscribes to `useViewportStore(s => lodOf(s.transform[2]))` (React Flow 13 API). Because the selector returns a small integer, the node re-renders only when the level changes. Thresholds: card ≥ 0.75, pill ≥ 0.40, dot below. The always-readable label for selected, hovered or path nodes is a sibling element scaled by `1/zoom`, capped at 14 px on screen. Benchmark evidence: the `rfopt` harness (research file 06 §4).

## DS-D§7 Selection and dimming without O(n) re-render
Dimming is applied by a CSS rule: `.graph-focus .react-flow__node:not(.hood):not(.sel) { opacity: .28 }`. The canvas wrapper gets `graph-focus`, and only the selected node and its neighbours get the `hood` or `sel` className. Node and edge objects are stable (memoised per element), so a selection change re-renders only the elements whose className changes. The current app recreates every node object on each selection. Measured cost: research file 06 §4.

## DS-D§8 States catalogue
Skeleton rows (3–8), a spinner with the query name, EmptyState (icon, title, explanation, actions), ErrorBanner (code, message, Retry, Dismiss; role="alert"), PartialBanner (caution; role="status"; renders FS-17), NoPath (caution; renders FS-14). `FixedStatement id` renders a catalogue constant as a single text node, so that the exact-string wording allowlist (V2-D§13) can match it.

## DS-D§9 Accessibility
Focus ring: 2 px accent, 1 px offset. Visible on surface-0 at 10.2:1. `?` opens the shortcut dialog. Reduced motion uses `MotionConfig reducedMotion="user"` (existing) plus the CSS media query (existing), and every `fitView`, `setCenter` or `setViewport` call reads a `motionDuration()` helper that returns 0 under reduced motion.

## DS-D§10 Testing
- Unit: `lodOf` thresholds; the token contrast table (a computed test that fails if a token pair drops below its threshold).
- Playwright (mocked API, existing `tests/ui` pattern): component states, focus visibility, no horizontal scroll at the three viewports, reduced-motion zero-duration check, ListRow two-line no-overflow (`scrollHeight <= clientHeight`).
- Visual review: screenshots at the three viewports archived under `docs/product-excellence/screenshots/v2/`.
