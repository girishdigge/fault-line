# Fault Line independent reviewer validation protocol

Status: prepared, **not yet executed**. No reviewer has used the application for this protocol. Do not share this file with reviewers: it contains the expected answers.

Related files: `stage7-reviewer-task-sheet.md` (the only document a reviewer sees), `stage7-reviewer-feedback-template.md` (one copy per reviewer, filled in by the facilitator).

## 1. Purpose

Find out whether a first-time user can (a) understand what Fault Line is for, (b) discover the connected manufacturing evidence without help, (c) read the results correctly, and (d) recognise what the data does not show. The result is evidence for the usefulness criterion and a list of real comprehension problems. It is not a score and it is not an endorsement.

## 2. Reviewers

- Two reviewers, each independent: they do not know the implementation, did not help build it, and do not compare notes before both sessions are finished.
- Record them as R1 and R2. Store no names. Record only: role, years of relevant experience, and whether they know (a) pharmaceutical regulation or supply chains, (b) graph databases or Cypher, (c) hospital pharmacy.
- Prefer different backgrounds. For example R1 technically experienced (software, data or analytics) and R2 with no graph-database or pharmaceutical-regulation background, or a domain person (pharmacy, regulatory data, supply chain) if one is available.
- Label the result honestly. If neither reviewer has pharmaceutical supply-chain, hospital pharmacy or regulatory-data experience, the outcome is **technical usability feedback, not domain validation**, and domain validation remains unproven.
- Do not use anyone who has seen the demo, README, reports or screenshots, or who is a member of the build team.

## 3. Rules for the facilitator

1. **No coaching.** Do not explain the product, the data, the graph, the terms or the answers. Do not react to answers with approval or surprise.
2. **No answers beforehand.** Reviewers get only the task sheet. They never see this protocol, the README, `docs/`, the audit reports or the answer key.
3. **Introduction (say only this):** "This is a prototype. I will start it for you. I will ask you some questions about what you see. There are no right or wrong answers and I am testing the software, not you. Please think aloud. I cannot answer questions about the software during the tasks."
4. **Starting the application.** The facilitator starts it, so the reviewer does not need the README. Commands (from a checked-out copy of the exact build under test): `npm ci`, `npm run build`, `npm start`, then open `http://127.0.0.1:5174` in Chromium. The reviewer is told how to use the mouse and keyboard only if asked about the browser, not about Fault Line.
5. **Hints.** If a reviewer is stuck for 3 minutes on a task, or asks for help, record the time and the exact question, then give a **neutral Level 1 hint**: "Take a moment to look at everything on the screen." If still stuck after another 2 minutes, give Level 2: tell them which pane to look at (left, middle or right) without saying what is there. Level 3 is "move on to the next task". Every hint is counted. A task that needed a Level 2 hint or higher is at best *partially completed*. The target is zero hints.
6. **No leading follow-ups.** Allowed prompts: "Can you say more about that?", "What makes you say that?", "Is there anything else?".
7. **No fabrication.** Write what the reviewer did and said. Quote only words actually said, in quotation marks, and mark paraphrases as paraphrases. Do not fill in missing fields. Leave blank or write "not observed".
8. **Do not fix during sessions.** Do not change the application between R1 and R2. If a defect blocks a task, record it, give the hint ladder as above, and continue.
9. **No AI or network use.** Run with no API key and no provider access. The reviewer must not use an AI assistant during the session.
10. **Independence.** Run the sessions separately. Do not tell R2 anything about R1's session.

## 4. Session set-up

| Item | Setting |
|---|---|
| Build under test | Record commit hash, `git status --short` summary, and `data/faultline.rl` SHA-256 (expected `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`). The current tree is uncommitted work on `bff7544`; record that. |
| Browser | Chromium or Chrome, fresh profile, no extensions |
| Viewport | R1 at 1440×900, R2 at 1280×720 (set with the browser's device-size tools). At the end, show each reviewer the other size for the legibility question only. |
| Network | Offline except loopback. No API key (`OPENAI_API_KEY` unset). |
| Recording | Screen and audio recording only if the reviewer consents in writing; otherwise facilitator notes and a timer. |
| Duration | 45 to 60 minutes. A 5-minute break is allowed between Tasks 3 and 4. |
| Facilitator materials | Timer, feedback template (one per reviewer), this protocol |

Pre-flight (facilitator, before each session): `npm test`, `npm run test:e2e`, `bash scripts/clean-clone-test.sh --worktree` pass; the app starts and `/api/health` reports Relate 1.5.0 and `ai.status` `not-configured`; the app is in its start state (reload the page; no investigation selected). The most recent pre-flight results are in `stage7-independent-validation-report.md`.

## 5. Tasks and measures

The reviewer-facing wording is in `stage7-reviewer-task-sheet.md`. Read each task aloud or hand over the sheet. Start the timer when the reviewer starts, stop it when they say they are done or the limit is reached.

| Task | Limit | What is measured |
|---|---|---|
| T1 Product understanding | 30 s at the start screen, then 2 min free exploration | Whether the purpose is stated correctly within 30 s without clicking; again after exploration |
| T2 Connected evidence discovery | 8 min | Whether they find the other labeler, the evidence path, and the direction of the relationships |
| T3 Entity distinction | 5 min | Labeler vs physical establishment vs current registrant; any inferred ownership |
| T4 Product concentration | 8 min | The 92-product classification; product grain vs version-row counts |
| T5 Time-aware comparison | 6 min | The 42 / 5 comparison; dates; no cause claimed |
| T6 Evidence limitations | 5 min | What else would be needed to establish operational supply resilience |

Time is recorded in whole seconds from first instruction to final answer, plus time to first correct finding for T2.

### 5.1 Completion rubric (facilitator-only answer key)

A task is **Completed** when every must-have element is stated correctly without hints and without a Level 2 or higher prompt. **Partially completed** when some must-haves are correct, or a Level 1 hint was used. **Failed** when no must-have is correct, the reviewer gave up, or a Level 2+ hint was needed and the answer remained wrong. Record any incorrect interpretation separately even when the task is Completed.

**T1.** Must-have: says, in their own words, that it shows which products or companies depend on the same manufacturing sites (or links medicine labels to factories), and that it is for people who assess supply risk. Not required: the words Relate, Cypher, graph database. Red flag: describes it as a live shortage or inventory monitor, a recommender, or a predictor of disruption.

**T2.** Must-have: identifies **Fenwal, Inc.** as the other labeler; shows or describes the chain label version → declaration → North Cove establishment (and the labeler link from the label version); states that the link comes from what labels declare. Bonus: names the three products (`0942-0641`, `0942-9504`, `0942-9505`); notes the arrows do not all point the same direction. Red flag: says Fenwal is owned by, part of, or contracted by Baxter.

**T3.** Must-have: labeler = the company named on the label (Fenwal, or Baxter for its own labels); establishment = the physical site (North Cove, Marion NC, DUNS 059140764); current registrant = who the regulator's registration names today for the site (Baxter Healthcare Corporation, DUNS 005083209). Must also say that registration does not mean ownership. Red flags: "Baxter owns Fenwal"; "the registrant is the manufacturer"; treating the establishment and registrant as the same entity because both display "Baxter Healthcare Corporation".

**T4.** Must-have: 92 distinct finished-product NDCs declare the site at the snapshot; 35 have no other declared site, 56 have another declared site, 1 is mixed across versions (so 57 have at least one other declared site); 95 product-version rows count a product once per label version; 38 no-other-site version rows cover 36 distinct products; the 36 is the 35 plus the one mixed product. Must also say that "another declared site" does not mean it could take over production. Red flags: adds 35 + 57; says 95 products; says 57 products have another site in every version; reads "no other declared site" as "no other manufacturer exists".

**T5.** Must-have: 42 label sets that declared the site at the 2024-09-25 snapshot were compared with their current versions; 5 no longer declare that site in the current version; the data does not show why. Must also say the dates shown are publication dates, not effective dates, and that neither is a disruption date. Red flags: says the 5 changes prove the closure caused a change; says production moved; reads publication dates as effective dates.

**T6.** Must-have (at least four of six, unprompted or with Level 1 only): ownership or corporate relationships; capacity; inventory; upstream or raw-material supply; lead time for transfer or substitution; clinical alternatives or substitutability. Also acceptable: actual production or shipment records, regulator inspection status. Red flags: says the tool already shows resilience, or that "other declared site" answers it.

### 5.2 Known risks to observe (do not mention to reviewers)

Record what actually happens, with times and words, for each. Do not infer. No fix is made on the basis of speculation.

| Id | Risk | What to observe |
|---|---|---|
| K1 | Graph labels readable at 1440×900 and 1280×720 | Does the reviewer comment on, squint at or fail to read node text? Do they zoom, and how long until they do? |
| K2 | Zoom and selection discoverable | Do they find the zoom controls and click a node or arrow unprompted? How long? |
| K3 | Same company name at establishment and registrant | Do they confuse the establishment with the registrant, or Baxter-as-site with Baxter-as-labeler? |
| K4 | DUNS shown differently in the inspector | After selecting the establishment node, do the `duns` and `duns_s` rows (59140764 and 059140764) cause confusion? |
| K5 | G4 result easy to find | Which pane do they check first? Time to find "42 compared · 5 no longer declaring". |
| K6 | Product table and version-row explanation | Do they understand the table and the note about 36 vs 35 without help? Any misreading of "not loaded" or "name not loaded"? |
| K7 | Start screen | At the start screen, is the purpose understandable? (The start screen contains the guided list and the message "Choose a guided investigation to begin. Nothing is shown until the data has been queried.") |

## 6. Closing questions (ask after T6, in this order, with no leading)

1. "In your own words, why might the connections between records matter in this tool?" (Relate and connected-context usefulness; do not mention Relate or graph databases first.)
2. "Who would you give this to, and for what?"
3. "What was the most confusing part?"
4. "What is the one improvement you would make first?"
5. "Is there anything you did not trust or did not believe, and why?"

If a reviewer is technical, ask afterwards, and separately: "Did you notice what database it uses?" (record only; do not explain).

## 7. Data handling

- Anonymise. Store R1 and R2 only. Remove names from notes and recordings before they leave the facilitator.
- Keep raw notes, then write the summary. Do not rewrite a reviewer's wording to sound better. Quote exactly or paraphrase and mark it as a paraphrase.
- Do not publish quotations without the reviewer's permission. Record permission per quotation (`permission: yes/no`).

## 8. Analysis

1. Fill one feedback template per reviewer. Keep them separate.
2. Combine in the validation report's table, preserving reviewer-level rows.
3. Classify each issue as **Blocker** (reviewer could not complete or reached a wrong conclusion that matters), **Comprehension** (needed hints or misread), **Polish**. A change is proposed only if an actual reviewer met the issue. Issues seen by one reviewer are recorded as single-reviewer findings.
4. Report limitations: two reviewers, one build, one facilitator, prototype conditions, no claim of statistical significance.

## 9. Stopping rules

- Stop a session if a reviewer asks to stop.
- Stop and restart the session (and discard that run) if the application crashes or the store hash changes; record why.
- Do not run any live AI feature, `scripts/smoke-luna.mjs` or anything that needs `.env`.
