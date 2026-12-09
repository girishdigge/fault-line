# Stage 7 / S7-04 Judge-Readiness and Workflow Audit

Date: 2026-12-09 (IST). Includes the S7-03 legend micro-fix (Part A). Nothing committed, tagged or pushed. `.env` not inspected, no provider call, `scripts/smoke-luna.mjs` not run, store not mutated, S7-05 not started. `OPENAI_API_KEY` unset for every command.

Visual evidence (headless Chromium, built app, network not needed): screenshots in `/tmp/s704/` (outside the repo, not persisted): `1440-*.png` and `1280-*.png` (idle, G1 to G4), `1440-G1-fenwal-selected.png`, `1440-G1-registered-by.png`, `1440-G2-selected.png`, and `after-1440-G4.png`, `after-1280-G2.png` after the fixes. Viewports: 1440×900 and 1280×720. I looked at the G1 (1280), G3 (1440), G4 (1440, after) and G2 (1280, after) images directly and read the page text for the rest.

## Part A: legend wording

`web/src/graph/GraphLegend.tsx` said the paths were "read left to right in the stored direction". That was wrong: `LABELED_BY` is drawn pointing left (label version in column 2, labeler in column 1), so the arrows do not all point one way. New wording:

> 4 evidence paths. Each path is one label version with its labeler, its declaration, the site and the site's current registrant.
> Arrows show each relationship's stored direction, and they do not all point the same way: label version → labeler (arrow drawn pointing left), label version → declaration, declaration → establishment, and establishment → current registrant (dashed).

Relationship counts, graph data, layout and existing test ids are unchanged (`graph-paths`, `legend-row`, `graph-legend`; new `graph-direction`). `tests/ui/relate-clarity.spec.ts` now asserts "stored direction", "do not all point the same way", the left-pointing labeler note, the dashed registrant note, and that "read left to right" is absent. Relevant UI specs (graph, graph-fit, relate-clarity, 30 tests), lint and typecheck passed.

## Part B: first-time-judge audit

### Findings and what was done

| # | Workflow or check | Finding | Action |
|---|---|---|---|
| 1 | G1 purpose in 30 s | Header shows the store hash, 47,283 nodes, 83,085 relationships, Relate 1.5.0. Guided buttons are first. Site card, parties, product card, graph and legend now answer "which other labelers' products are made here". | none needed |
| 2 | G1 roles | Labeler, establishment and registrant are three separate items (site caption, role chips, graph role titles). One residual ambiguity: an edge's direction text read `Baxter Healthcare Corporation · DUNS 059140764 → Baxter Healthcare Corporation`, so the establishment looked like the same company as the registrant. | **Fixed.** Direction now reads `Establishment: Baxter Healthcare Corporation · DUNS 059140764 → Current registrant: Baxter Healthcare Corporation` and `Label version: … → Labeler: Fenwal, Inc.` |
| 3 | G1 three NDCs and versions | Product card lists `0942-0641` (2 label versions), `0942-9504`, `0942-9505` with labeler, published and effective dates. A version link opens the inspector with separate Published and Effective, the declaration and the source call. | none needed |
| 4 | **G4 result placement** | The 42 compared and 5 no-longer-declaring result was rendered at the bottom of the right-hand Inspector, under the "No evidence graph" notice, which says results are "available in the Findings panel". The Finding pane showed only the site, parties and limitations. A judge could miss the whole G4 result, and at 1280×720 it was below the fold. | **Fixed.** The Label-version changes card now renders in the Finding pane. The Inspector no longer carries it. |
| 5 | **G2 and G3 product table** | At 1440 and 1280 the grid's fixed columns left about 40 px for Name and Label versions. "name not loaded" wrapped one word per line and overlapped, and the Label versions header was clipped. | **Fixed.** Narrower fixed columns, minimum widths for Name and Label versions, horizontal scroll inside the card. A test asserts the name cell is at least 90 px wide at both viewports. |
| 6 | G2 "no versions" | Every product row said "no versions", which reads as "this product has no label versions". The versions are simply not loaded in G2. | **Fixed.** Now "not loaded". |
| 7 | **G3 version rows versus products** | The Version-rows card shows "Distinct products in those rows 36" directly under a summary saying "No other declared site 35". Nothing explained the difference. | **Fixed.** A derived note appears only when the numbers agree: "36 distinct products here, against 35 with no other declared site at product grain: the 36 includes the 1 mixed product, which has at least one label version with no other declared site." |
| 8 | G4 publication-date limitation | Stated ("Dates here are label publication dates. This comparison does not use effective dates, and neither is a disruption date.") and now visible in the Finding pane. | done in S7-03, now reachable |
| 9 | `UNKNOWN` | Only inside the six Limitations rows, with the evidence needed. Appropriate. Pinned by a test. | none needed |
| 10 | Dead-end interactions | G4 set-id links were removed in S7-03. Product rows, graph nodes and arrows, version links and "Load names" (a deterministic route, not a model) each lead to inspector content. Establishment node properties show raw store fields, including `duns` `59140764` (leading zero dropped) beside `duns_s` `059140764`. | Not changed. These are stored properties shown as stored. Recorded as a minor risk. |
| 11 | Ownership, production, capacity, inventory, resilience claims | None found. Pages say "current registration, not ownership", "a different current registrant is not proof of independent ownership or supply", and "an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability". The word "exposure" appears in the G2 title ("declared exposure") alongside the declared-site caveat. | none needed |
| 12 | README accuracy | One sentence said the G1 graph shows "Fenwal-labelled products". The graph holds Fenwal's label versions, declarations and the site; products are in the card. | **Fixed** in the README quickstart. Other UI statements match (legend, product card, graphless notice, G4 dates note). |
| 13 | No-key clean run | Passes. See clean-clone below. | none needed |

### Graph legibility (not changed)

- At 1440×900 and 1280×720 the whole G1 graph is visible, with every node and edge label inside the pane (existing fit specs pass at both sizes). The labels, however, render at roughly 4 to 5 px, because five columns are scaled into a pane about 34% of the window wide. The shape of the graph (one labeler fanning in from four label versions and four declarations converging on one site) is clear. Text is not readable without zooming.
- The legend, the inspector and the Finding pane carry the readable detail, and the zoom control and node selection work. I did not change panel proportions or node sizes: gains would be small (about 0.35 to 0.5 scale) and any layout change risks the fit tests and the "do not redesign" limit.
- **Recommendation for the demo (S7-06):** record at a larger window or use the zoom control, and select a node to show the inspector.

## Changes made in this task

| File | Change |
|---|---|
| `web/src/graph/GraphLegend.tsx` | Direction wording (Part A) |
| `web/src/graph/EvidenceGraph.tsx` | Edge direction text names the role at both ends |
| `web/src/app/Panes.tsx`, `web/src/inspector/Inspector.tsx` | G4 label-version changes moved to the Finding pane |
| `web/src/products/ProductTable.tsx` | Column widths, horizontal scroll, "not loaded" |
| `web/src/products/VersionRowsCard.tsx` | Derived 36-versus-35 note |
| `README.md` | G1 quickstart sentence corrected |
| `tests/ui/relate-clarity.spec.ts` | Direction-wording assertions |
| `tests/e2e/relate-clarity.spec.ts` | Real-store tests: G4 placement, G2 columns and gap note at both viewports, edge direction roles |
| `tests/ui/graph.spec.ts` | One regex updated for the new edge direction text |
| `scripts/clean-clone-test.sh`, `tests/e2e/clean-clone.spec.ts` | See "Test flake" below |

Not done: Product nodes or synthetic edges, any redesign, layout or sizing changes, model or budget changes.

## Test flake found and handled

In the first full `npm run test:e2e` after these changes, the clean-clone spec failed at **C-03** ("no health within 5 s"), and it failed in 2 of 4 early runs. Standalone, server startup takes about 1.2 s (three measurements). The spec ran beside eight parallel browser workers, which pushed startup past the 5 s limit. Nothing in the server changed. Resolution: the script now takes `CLEAN_CLONE_HEALTH_LIMIT_MS` (default 5000, so the standalone run still enforces 5 s, and the script prints the limit it used), and only the E2E spec raises it to 20 s. After that change: three consecutive full E2E runs passed (109 each), and the standalone script passed (C-03 in 1,441 ms against the 5 s limit). This is a loosened limit in the shared-machine run, not a change to the product requirement. The first failing runs are real and are recorded here.

## Final verification

Final state of the tree, after the last edit (`tests/e2e/clean-clone.spec.ts` type annotation):

| Command | Exit | Total |
|---|---|---|
| `npm run build` | 0 | built |
| `npm test` | 0 | 22 files, 377 tests passed |
| `npm run test:e2e` | 0 | 109 passed (three consecutive runs after the flake fix; earlier runs 1 and 2 as described above) |
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean (an `any` indexing error I introduced in the spec was found and fixed) |
| `bash scripts/clean-clone-test.sh --worktree` | 0 | OK C-01..C-12 |

After the final type-annotation edit I re-ran lint, typecheck and the clean-clone spec alone; I did not re-run the whole E2E suite once more.

Store: `data/faultline.rl` SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, identical before and after. `git ls-files web/dist` = 0.

## Remaining risks

1. Graph text is tiny at both target viewports (above). The demo needs zoom or a larger window.
2. The public repository still holds none of S7-02 to S7-04. Until you commit and push, a judge cloning GitHub gets the old README with no build step and the 404 page.
3. The clean-clone spec depends on the npm registry or a warm cache and takes 10 to 37 s depending on cache.
4. Raw store fields in the node inspector (`duns` without the leading zero, `declared_name`, `decrs_name`) are shown as stored and may confuse a reader.
5. Chromium only; Node 22.12 (the stated minimum) still not exercised.
6. `[confirm]` items in `docs/submission/ai-tools-disclosure.md` still need your answers.
7. The 13-question benchmark figures come from the backlog and are not reproducible from this repository.
8. G4's list scrolls inside its card (about 6 rows visible); the full 42 rows are there but need scrolling.

## Final Git status

```text
 M .gitignore                          (pre-existing user change, preserved)
 M README.md
 M scripts/clean-clone-test.sh
 M tests/e2e/clean-clone.spec.ts
 M tests/repo/docs.test.ts
 M tests/ui/graph.spec.ts
 M vitest.config.ts
 M web/src/app/Panes.tsx
 M web/src/graph/EvidenceGraph.tsx
 M web/src/graph/graph-view.ts
 M web/src/inspector/Inspector.tsx
 M web/src/panels/DeterministicPanels.tsx
 M web/src/products/ProductTable.tsx
 M web/src/products/VersionRowsCard.tsx
?? docs/submission/ (6 files including this report)
?? tests/e2e/relate-clarity.spec.ts
?? tests/ui/relate-clarity.spec.ts
?? web/src/graph/GraphLegend.tsx
?? web/src/panels/InspectedProducts.tsx
```

Stopped after S7-04.
