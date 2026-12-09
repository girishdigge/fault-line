# Fault Line demo shot list (DRAFT, not recorded)

Every shot uses the running app on the packaged store with no key. "Evidence" is the exact on-screen text or element that proves the narration; the recorder checks each item during rehearsal and the take is rejected if any differs. Test ids are the app's `data-testid` values, for the person scripting the capture. Selectors are for checking, not for recording tricks.

Capture set-up: final pushed build; `npm ci`, `npm run build`, `npm start`; Chromium, fresh profile; 1920×1080 capture, or 1440×900 with the right-hand pane widened by dragging its separator. Reload before the take. Screen capture only; no webcam needed.

| # | Time | Screen | Action | Evidence on screen (exact) | Narration segment |
|---|---|---|---|---|---|
| 1 | 0:00 to 0:08 | Start screen | Hold. Caption overlay: "See the factory behind the label." | Header `data-testid=health`: `Store cc2b8fb9… · 47,283 nodes · 83,085 relationships · Relate 1.5.0 · AI not-configured (gpt-6-luna)`. Four guided buttons G1 to G4. Finding pane: "Choose a guided investigation to begin." | S1 |
| 2 | 0:08 to 0:15 | Start screen | Slow move over the header, then toward G1 | same | S1 |
| 3 | 0:15 to 0:20 | G1 running | Click **G1**. Trace fills. | Left pane trace: `resolve_establishment`, `discover_site_dependencies`, `inspect_product_declaration` (about 1 to 4 rows each, a few ms). Run state `COMPLETED`. | S2 |
| 4 | 0:20 to 0:26 | Finding pane top | Pause on site card and Parties | Caption in app: "Physical manufacturing establishment (the site)"; the establishment's registered name, shown as Baxter Healthcare Corporation, DUNS 059140764, FEI 0001025114 (say "an establishment whose current DECRS registrant is Baxter Healthcare Corporation", not "a Baxter site"); `Current registrant: Baxter Healthcare Corporation (DUNS 005083209)`; "current registration, not ownership". Parties: Baxter (Current registrant, Labeler, 38 label versions), Fenwal, Inc. (Labeler, 4 label versions, 3 product NDCs) | S2 |
| 5 | 0:26 to 0:34 | Right pane graph | Widen pane or press `+` once or twice so labels are legible. Move to show all of it. | Summary `11 nodes · 13 edges`; legend `4 evidence paths`; relationship rows `LABELED_BY × 4`, `DECLARES × 4`, `AT × 4`, `REGISTERED_BY × 1`; one Labeler node "Fenwal, Inc." at the left; four Label version nodes, each with a `LABELED_BY` arrow pointing left to the labeler and a separate `DECLARES` arrow pointing right to its own Declaration node; each Declaration has an `AT` arrow to the single Establishment node; one `REGISTERED_BY` arrow to the Current registrant node. The labeler is not between the label version and the declaration | S2 |
| 6 | 0:34 to 0:40 | Graph + inspector | Click the **Fenwal, Inc.** node; then click the `REGISTERED_BY` arrow label | Inspector: Labeler, Fenwal, Inc., `duns_s 794519020`, source "SPL labeler", registry element id. Then: Relationship `REGISTERED_BY`, Direction `Establishment: Baxter Healthcare Corporation · DUNS 059140764 → Current registrant: Baxter Healthcare Corporation`, source "DECRS 2026-12-04", note "current registration, not ownership". Unrelated nodes dim. | S2 |
| 7 | 0:40 to 0:45 | Finding pane | Scroll to "Products on the inspected declarations" | `0942-0641 ACD-A` (two label versions), `0942-9504`, `0942-9505`; each version row "labeler Fenwal, Inc. · published 2022-02-14 · effective 2022-02-11" | S2 |
| 8 | 0:45 to 0:52 | G2 summary | Click **G2**. Scroll to the Site-exclusion summary. | Products 92; No other declared site 35; Other declared site 56; Mixed across versions 1; With an alternative declared site 57; Same / Different current registrant 48 / 9; the notes "a different current registrant is not proof of independent ownership or supply" and "an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability". Right pane: "No evidence graph for this investigation" (do not apologise for it). | S3 |
| 9 | 0:52 to 1:10 | G2 table and version rows | Scroll past the product table (92 rows, window of the list) to "Version rows (product × label version)" | Version rows 95; No-alternative version rows 38; Distinct products in those rows 36; note "36 distinct products here, against 35 with no other declared site at product grain: the 36 includes the 1 mixed product…"; "Version rows count one product once per label version. They are not a number of products." | S3 |
| 10 | 1:10 to 1:17 | G4 | Click **G4**. | Run state `COMPLETED`; trace `resolve_establishment`, `compare_label_versions` (42 rows). Right pane notice as before. | S4 |
| 11 | 1:17 to 1:35 | Finding pane, G4 card | Pause on the "Label-version changes since the snapshot" card; scroll the list a little | `42 compared · 5 no longer declaring`; "The data does not show why."; "Dates here are label publication dates. This comparison does not use effective dates, and neither is a disruption date."; first rows, for example `9afdcc3e… snapshot v10 (published 2024-03-15) → current v12 (published 2026-05-11) · no longer declaring` | S4 |
| 12 | 1:35 to 1:45 | Limitations | Scroll to Limitations | Six rows each marked `UNKNOWN` with "Evidence needed": Ownership, Capacity, Inventory, Upstream supply, Lead time, Clinical alternative | S5 |
| 13 | 1:45 to 1:52 | G1 inspector (optional cut-back) | If time allows: click G1, click a label-version link in the product card | Inspector Label version: Published 2022-02-14, Effective 2022-02-11 (separate rows); source line `inspect_product_declaration · call 2 · row 0`; note "Published and effective are separate dates. Neither is a disruption date." | S5 |
| 14 | 1:52 to 2:00 | End card | Static card: "Fault Line: see the factory behind the label." Repository URL. "Embedded Relate 1.5.0, persistent read-only store." No features beyond what was shown. | Repository URL must match the pushed public repo | S5 |

## Wording note

Say the label version links to its labeler and, separately, to a declaration. Say the establishment's current DECRS registrant is Baxter Healthcare Corporation; do not call it a Baxter site or imply ownership. Claim query provenance only for the counts, rows and graph elements the app shows. The legend, the notes and the six limitations are fixed app text.

## Do not show

- The AI analyst question box with prominence, `.env`, an API key, or the live smoke script.
- Any invented overlay figure, chart, map or logo claiming partnership.
- Reviewer quotes or the words "validated by".
- Terminal output unless it is a real, unedited command (the optional extra below).

## Optional extra, only if it fits within 2:00 (cut first if short)

A 6-second terminal clip of README query 1 run with `relate --database data/faultline.rl --read-only --markdown query "…"`, showing Baxter 38 and Fenwal 4 label versions. It shows the store is independently inspectable. The exact query is in the README and was verified in S7-02. It displaces shot 13.

## Rehearsal checks (do before recording)

1. Every "Evidence" cell above matches the screen of the final build. Differences mean the script, not the screen, is wrong.
2. Total runtime 1:50 to 2:00. The video upload host reports duration of 2:00 or less.
3. Graph text is readable at the recording size (shot 5). If not, widen the pane or use zoom. This is the known visual risk R-03.
4. No notifications, bookmarks, tabs or paths showing a username.
5. The video link opens in a private window without login.
