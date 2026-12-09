# Stage 7 / S7-03 Relate Differentiation and Judge Clarity

Date: 2026-12-09 (IST). Nothing committed, tagged or pushed. `.env` not inspected, no provider call, live smoke test not run, store not mutated, S7-04 not started. `OPENAI_API_KEY` unset for every command.

## 1. Initial audit findings (before any change)

Method: read `web/src`, `shared/panels.ts`, `shared/semantics.ts`, `server/guided`, the tool templates in `server/tools/templates.ts`, and the S7-02 report. Rendered text of G1, G2 and G4 was captured from the built app in headless Chromium (screenshots in `/tmp/s702/before-*.png`, not persisted).

| # | Question | Finding |
|---|---|---|
| 1 | Where is Relate in the execution path? | Every Guided result. `server/relate` opens `data/faultline.rl` read-only (one connection, 5 s statement timeout). Fixed Cypher templates in `server/tools/templates.ts` run through it for each tool call (`resolve_establishment`, `discover_site_dependencies`, `inspect_product_declaration`, `analyze_site_exclusion`, `compare_label_versions`). The panels, the counts and the graph are built from those rows. The header shows the store hash, node and relationship counts and Relate 1.5.0. |
| 2 | How does G1 build the path? | G1 runs three template calls. A separate deterministic graph query (relationship types `LABELED_BY`, `DECLARES`, `AT`, `REGISTERED_BY` and others) returns registry elements: 4 paths, 11 nodes, 13 edges. Arrows follow stored start and end ids, laid out left to right. No model contributes any element. |
| 3 | Are the six identities distinct? | Partly. Graph nodes carry role titles (Labeler, Label version, Declaration, Establishment, Current registrant). **Gap A:** the subject card headed the site with the name "Baxter Healthcare Corporation", the same string as the registrant and one of the labelers, with nothing saying it was the physical site. **Gap B:** products and NDCs appeared nowhere in G1. The graph holds no Product nodes (the 11 nodes are Fenwal, Baxter, North Cove, 4 label versions and 4 declarations). `inspectedProducts` (three NDCs with names and label versions) were returned by the backend and never rendered, so "→ product" could not be followed on screen. Only a count ("3 product NDCs") was visible. |
| 4 | Direction and provenance | Direction: the edge inspector shows `start → end` and each arrow points start to end. Provenance: graph elements show only `registry element <id>`. **Gap C:** nothing on the page explained what `LABELED_BY`, `DECLARES`, `AT` or `REGISTERED_BY` mean, or how to read the layout, so a judge had to know the schema. |
| 5 | Can a judge see why the graph matters without source? | Not fully. The graph is visible and clickable, but unexplained (Gap C) and ends at the declaration, with no products (Gap B). |
| 6 | Why did the smoke check see `UNKNOWN` in G2, G3, G4? | **Appropriate, not a defect.** The only `UNKNOWN` text in the page body is the always-rendered **Limitations** panel (`web/src/panels/Narrative.tsx`, `LimitationsPanel`): six fixed rows (Ownership, Capacity, Inventory, Upstream supply, Lead time, Clinical alternative), each with the evidence that would be needed. They state what the data cannot establish. No result row, count or claim is `UNKNOWN`. A test now pins this (section 3). |
| 7 | G4 dates | G4 rows show "published" dates only, labelled as such. The `compare_label_versions` tool returns no effective date, so none is shown, but the page never said so. Elsewhere (Inspector label-version view, G1 product list) published and effective are separate fields. **Gap D:** G4 did not state that its dates are publication dates. **Gap E:** each G4 row's set id was a link that opened the inspector on "Label version … is not in the loaded results", because G4 loads no product rows. That is a dead end, not a wrong fact. |

G2 to G4 are graphless by design. That was confirmed and left unchanged.

## 2. Relate's actual role

Relate is the query engine and the evidence store, not a hidden cache:

- One embedded `@relate/relate` 1.5.0 connection opens the committed single file read-only. SHA-256 `cc2b8fb9…1d0c`, 47,283 nodes, 83,085 relationships.
- Every number on screen traces to a row returned by a Cypher template (call, row, field). The server refuses to start if the hash or fingerprint is wrong.
- The graph is the answer to the G1 question. "Which other labelers' products are declared at this site?" is one traversal: Fenwal ← label version → declaration → North Cove → current registrant. The inspector, the legend and the product list show the stored relationships and their sources.
- Time-aware traversal: `HAS_VERSION`, `NEXT_VERSION` and the snapshot flag `nc_asof` select the label version in force on 2024-09-25. G4 compares those versions with the current ones.

Claim discipline (unchanged): the benchmark in the project notes recorded SQL 13/13, Relate 13/13, full-SPL retrieval 6/13, plain label text search 2/13. Relate is not claimed to be more accurate than SQL. The value claimed is connected-context traversal, inspectable evidence paths, relationship-aware discovery of shared sites, time-aware version traversal and the analyst workflow built on them. The benchmark itself is outside this repository and was not re-run.

## 3. Changes made and rationale

No change to the graph layout, node set, edge set, store, server, model settings or tests' expectations of 11 nodes, 13 edges and 4 paths.

| File | Change | Answers |
|---|---|---|
| `web/src/graph/graph-view.ts` | `EDGE_EXPLANATION` (fixed wording per relationship type) and `edgeTypeSummary(graph)` (types and counts present in the payload only). | C |
| `web/src/graph/GraphLegend.tsx` (new) | Legend under the graph: "4 evidence paths" (from `paths.length`), one row per relationship type actually drawn with its count and plain-language reading, the dashed registration arrow explained, "REGISTERED_BY … current registration, not ownership", and the statement that labeler, physical establishment and current registrant are different things and the graph shows no ownership relationship. Hidden when the graph is empty. | C, 3 |
| `web/src/app/Panes.tsx` | Renders the legend under the graph and the new product card. | B, C |
| `web/src/panels/InspectedProducts.tsx` (new) | G1 card "Products on the inspected declarations (declared at this site)": NDC, name, and each label version with labeler name, published date and effective date as separate values. A version opens in the inspector. Shown only when products were inspected and no product-grain list exists. Note: reached through the stored `FOR` relationship; labeler is neither the site nor its registrant. | B |
| `web/src/panels/DeterministicPanels.tsx` | Subject card caption "Physical manufacturing establishment (the site)". | A |
| `web/src/inspector/Inspector.tsx` | G4: note that dates are label publication dates, that the comparison does not use effective dates, and that neither is a disruption date. Removed the dead-end link on G4 set ids (now plain text). | D, E |
| `README.md` | One sentence in the G1 row: legend plus the three Fenwal NDCs with publication and effective dates. | docs |
| `tests/ui/relate-clarity.spec.ts` (new, 8 tests) | Mocked: legend path count and per-type rows; legend lists only drawn types; none when graphless; site caption and distinct registrant and labeler; product card with separate dates; no card without inspected products; G4 dates note and no dead-end buttons; `UNKNOWN` appears only inside the six Limitations rows. | |
| `tests/e2e/relate-clarity.spec.ts` (new, 5 tests) | Real store, no key: G1 4 paths / 11 nodes / 13 edges, 4 legend rows, NDCs `0942-0641`, `0942-9504`, `0942-9505`, one labeler, one registrant and one establishment node; G2, G3, G4 graphless with no legend; G4 42 compared / 5, dates note, six limitations. Asserts the store hash after. | |

Deliberately not done: adding Product nodes to the G1 graph (would change 11 / 13 / 4 and the stored-path query), synthetic graphs for G2 to G4, a model-written explanation, any change to graph sizing.

## 4. Evidence a judge can inspect

On G1, without reading source:
1. The graph shows 11 nodes and 13 edges, with the legend stating 4 evidence paths and the count of each relationship type (`LABELED_BY` × 4, `DECLARES` × 4, `AT` × 4, `REGISTERED_BY` × 1).
2. Clicking any node or arrow shows its stored properties, type and direction.
3. The product card lists Fenwal's three NDCs, each with its label versions, labeler and separate published and effective dates (for example `0942-0641`, published 2022-02-14, effective 2022-02-11).
4. The subject card names the site as the physical establishment. The registrant is stated separately as "current registration, not ownership".
5. The trace lists the three Relate tool calls. README queries 1 and 2 reproduce the same rows from the CLI or Node (verified in S7-02).

## 5. G1 to G4 verification

| Id | Real store, no key | Result |
|---|---|---|
| G1 | 4 paths, 11 nodes, 13 edges. Fenwal DUNS 794519020: 4 label versions, 3 NDCs, visible in the new card (`0942-0641` ×2 versions, `0942-9504`, `0942-9505`). Baxter appears as current registrant and labeler. Legend has 4 rows. | PASS |
| G2 | Graphless notice, no legend. 92 products, 35 / 56 / 1, 57; 95 version rows (unchanged panels). | PASS |
| G3 | Graphless, no legend. Same summary and six limitations. | PASS |
| G4 | Graphless, no legend. 42 compared, 5 no longer declaring, "The data does not show why.", dates note added, publication dates only. | PASS |

Not conflated: labeler (Fenwal) vs establishment (North Cove) vs registrant (Baxter) are three separate roles on screen. Publication and effective dates are separate fields wherever both exist. No capacity, inventory, ownership-independence, lead-time or resilience claim was added; the only new prose says what the graph does and does not show.

## 6. Remaining limitations and unresolved decisions

- The graph still ends at the declaration. Products are shown in a card, not as nodes, to keep 11 / 13 / 4. Decision for you: whether the demo should add Product nodes (a store-query and test change, out of S7-03 scope).
- At 1440×900 the graph's node text is small because the fit scales the wide layout into the pane. The layout was not changed (existing fit tests pass). The legend and inspector carry the detail. A demo recording may want a larger pane or zoom.
- G4 shows publication dates only; the store's effective dates are not returned by that tool.
- The legend sentence "the graph shows no ownership relationship" is fixed text. It holds for the G1 payload (types listed beside it) but is not computed.
- The 13-question benchmark and the Stage 5C evidence live outside this repository; this report relies on the backlog's recorded figures.
- Browser-level check was Chromium only, at 1440×900 by screenshot and at the existing two viewports by the fit specs.
- Still open from S7-02: the public repository does not yet contain any of this (commit and push are yours), and the `[confirm]` items in `ai-tools-disclosure.md`.

## 7. Test results

| Command | Exit | Total |
|---|---|---|
| `npx playwright test tests/ui/relate-clarity.spec.ts tests/e2e/relate-clarity.spec.ts` | 0 | 13 passed |
| `npm run build` | 0 | built |
| `npm test` | 0 | 22 files, 377 tests passed |
| `npm run test:e2e` | 0 | **105 passed** (92 earlier plus 13 new), includes the C-01..C-12 clean-clone spec and the graph-fit specs at 1280×800 and 1440×900 |
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean (includes `web` and `tests/ui`) |

## 8. Final Git status and store hash

`git status --short -uall`:

```text
 M .gitignore                        (pre-existing user change, preserved)
 M README.md
 M scripts/clean-clone-test.sh
 M tests/e2e/clean-clone.spec.ts
 M tests/repo/docs.test.ts
 M vitest.config.ts
 M web/src/app/Panes.tsx
 M web/src/graph/graph-view.ts
 M web/src/inspector/Inspector.tsx
 M web/src/panels/DeterministicPanels.tsx
?? docs/submission/ (5 files including this report)
?? tests/e2e/relate-clarity.spec.ts
?? tests/ui/relate-clarity.spec.ts
?? web/src/graph/GraphLegend.tsx
?? web/src/panels/InspectedProducts.tsx
```

`git ls-files web/dist` returns 0 files. `data/faultline.rl` SHA-256 before and after: `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`.

Stopped after S7-03.
