# Fault Line two-minute demo script (DRAFT, not recorded)

Status: script only. No video exists. Everything on screen must come from the running application on the packaged store; nothing is mocked, edited or mocked up. The video must be 2:00 or shorter, public or link-accessible without login or payment (Rules §4: a video up to 2 minutes, or a working demo link).

Companion: `stage7-demo-shot-list.md` (exact screen, action and evidence per shot).

## Recording conditions

- Build: the committed, pushed final build (not today's uncommitted tree), started with `npm ci`, `npm run build`, `npm start`, no API key, no `.env`. Header must read `Relate 1.5.0`, 47,283 nodes, 83,085 relationships, `AI not-configured`.
- Browser: Chromium, fresh profile, no extensions, recording at 1920×1080 so the graph pane is wide enough to read, or 1440×900 with the right-hand pane dragged wider (the panel separator is part of the app). Graph text is about 4 to 5 px at 1440×900 with default panes, so use the zoom control (`+`) or a wider pane for the graph shot. See risk R-03 in the checklist.
- Pre-select nothing. Reload the page before the take.
- Voice-over recorded separately or live, rehearsed with a stopwatch to finish by 1:55.
- Burned-in captions only for facts the app itself shows. No stock footage, no invented numbers, no reviewer quotes.

## Narration (timed, trimmed to fit)

Word counts are counted from this text. At 130 words per minute the total reads in about 1:50, leaving margin. Do not speed up speech to fit; if a take runs over, cut words, not seconds from the screen actions.

### 0:00 to 0:15, Problem (31 words)

> A medicine label names a company, not the factory. Different labelers can depend on the same manufacturing site, hidden across thousands of regulatory label documents. Fault Line makes that network visible.

Screen: start screen, header with Relate 1.5.0 and the store counts. Caption overlay: "See the factory behind the label."

### 0:15 to 0:45, Relate discovery, G1 (64 words)

> Start with North Cove, an establishment whose current DECRS registrant is Baxter Healthcare Corporation. In G1, Relate traverses stored relationships. A label version links to its labeler, and separately to a declaration. The declaration links to the establishment. Four paths, eleven nodes, thirteen edges. One path reaches Fenwal, a different labeler. Arrows show stored direction. Fenwal's three products are listed with their label versions.

Screen: click G1; trace shows three Relate tool calls; the graph and its legend, with the label version at the centre of each path (labeler on one branch, declaration on the other) ("4 evidence paths"); click the Fenwal node; click the `REGISTERED_BY` arrow; scroll to the product card.

### 0:45 to 1:10, Concentration, G2 (44 words)

> G2: ninety-two finished products declare North Cove. Thirty-five declare no other site, fifty-six declare another, one is mixed across label versions. Version rows are a different count: ninety-five rows, and thirty-six distinct products among the no-other-site rows, because the mixed product counts there too.

Screen: click G2; site-exclusion summary; scroll to the version-rows card and its note.

### 1:10 to 1:35, Time-aware evidence, G4 (43 words)

> G4 compares label versions at the September twenty-fifth, 2024 snapshot with current ones. Forty-two label sets compared; five no longer declare North Cove. The data does not show why. These are publication dates. Effective dates are separate, and neither is a disruption date.

Screen: click G4; label-version changes card in the Finding pane; point at the summary, the note and the dates line.

### 1:35 to 2:00, Trust and limits, close (55 words)

> The counts, rows and graph elements on screen come from Relate query results, with their call and row recorded. The app's fixed notes say what this data cannot establish: ownership, capacity, inventory, upstream supply, lead time, clinical alternatives. A registrant is a current registration, not an owner. Fault Line: see the factory behind the label.

Screen: Limitations panel with six `UNKNOWN` rows; briefly the inspector provenance line of a label version; end card with the repository URL.

Total: 237 words.

## Wording rules (must hold in the recording)

- **Graph structure.** Say that a label version links to its labeler and, separately, to a declaration. Never describe the labeler as lying between the label version and the declaration. Stored directions: `LABELED_BY` label version → labeler; `DECLARES` label version → declaration; `AT` declaration → establishment; `REGISTERED_BY` establishment → current registrant.
- **The site.** Say "an establishment whose current DECRS registrant is Baxter Healthcare Corporation". Do not say "a Baxter site", "Baxter's plant" or "owned by Baxter". The establishment is shown under the name in its registration record; that is not a statement of ownership.
- **Provenance.** Claim only that the counts, rows and graph elements shown come from Relate query results with a recorded call and row. Do not say that everything on screen comes from Relate: the explanatory notes, the six limitations and the legend are fixed application text, and the closure and snapshot dates are properties stored in the graph that were sourced from outside (Baxter, AHA, CDC).

- Say "declares", "declared", "current registration". Do not say "owns", "parent", "supplier of", "in shortage", "at risk", "resilient" or "will be affected".
- Do not call North Cove "the" supplier of any product. Do not give a production-loss date. The closure was announced 2024-09-29; the store's snapshot is 2024-09-25.
- Do not say Relate is more accurate than SQL. Do not mention the benchmark in the video.
- Do not show or mention any AI-analyst feature. Do not say reviewers validated the product.

## Facts used and their source (all verified in S7-00 to S7-04)

| Statement | Source |
|---|---|
| 4 paths, 11 nodes, 13 edges | `GET /api/investigations/:id/graph` for G1; legend and summary on screen |
| Fenwal, Inc. DUNS 794519020: 4 label versions, 3 NDCs | G1 Parties card; README query 2 |
| 92 / 35 / 56 / 1 / 57 | G2 site-exclusion summary; README query 3 |
| 95 version rows; 38 rows over 36 products | G2 version-rows card |
| 42 compared, 5 no longer declaring | G4 card |
| Snapshot 2024-09-25; closure announced 2024-09-29 | Subject card; event record in the store |
