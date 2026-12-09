# Stage 7 / S7-05 Independent Reviewer Validation Report

Date: 2026-12-09 (IST).

## Outcome

**Human validation is pending. No independent reviewer has used Fault Line.** I could not recruit or observe people from this environment, and I did not simulate them. This report contains no reviewer results, scores, quotations or endorsements. What exists now is the verified build under test and a ready-to-run protocol, task sheet and recording template.

Nothing was committed, tagged or pushed. The application was not changed in this task. `.env` not inspected, no AI call, `scripts/smoke-luna.mjs` not run, store not mutated, S7-06 not started. `OPENAI_API_KEY` unset for every command.

## 1. Verification of the build under test

Commit `bff7544a3d45992628f56c36abb7b7cc3f6634de` plus uncommitted work (S7-01 to S7-04 changes and documents). The build under test is therefore the **working tree**, not any pushed commit. Reviewers must be given this exact tree until it is committed.

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | built |
| `npm test` | 0 | 22 files, 377 tests passed |
| `npm run test:e2e` | 0 | 109 passed |
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |
| `bash scripts/clean-clone-test.sh --worktree` | 0 | `clean-clone: OK (C-01..C-12)`; `npm ci` 6 s; health in 1,313 ms against a 5,000 ms limit; `GET /` 200 with 3 assets (2 JS, 1 CSS); G1 4 paths / 11 nodes / 13 edges; G2 92 = 35 + 56 + 1; G4 42 compared, 5 no longer declare; clean stop |

Store: `data/faultline.rl` SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` before and after. `git ls-files web/dist` returns 0 files. Evidence logs: `/tmp/s705/` (outside the repo, not persisted).

## 2. Materials prepared

| File | Purpose | Audience |
|---|---|---|
| `docs/submission/stage7-reviewer-validation-protocol.md` | Reviewer selection, facilitator rules, no-hint policy with a counted hint ladder, session set-up, timing, completion rubric with the **answer key**, known-risk observation list (K1 to K7), closing questions, data handling, analysis and stopping rules | Facilitator only; must not be shown to reviewers |
| `docs/submission/stage7-reviewer-task-sheet.md` | Six task statements and the introduction; no answers, no mention of Fenwal | Reviewers |
| `docs/submission/stage7-reviewer-feedback-template.md` | One record per reviewer: background, per-task completion, time, hints, incorrect interpretations, K1 to K7 observations, closing answers, quotation permission, facilitator summary | Facilitator |

How the brief is met:

- **Two independent reviewers, no coaching, no answers beforehand, introduction limited to starting the app.** The facilitator starts the app, so reviewers never see the README or docs. Hints are counted (target zero); a Level 2 hint or more limits a task to "partially completed".
- **Different backgrounds.** Protocol prefers a technical reviewer and a reviewer without graph-database or pharmaceutical-regulation background, or a domain person if available. If neither has supply-chain, pharmacy or regulatory-data experience, results must be labelled technical usability feedback, not domain validation.
- **Tasks T1 to T6** follow the brief. T2 does not name Fenwal and says only "another company, other than the one whose name is shown for the site". T1 is measured at 30 seconds with no clicks and again after two minutes of exploration.
- **Known risks** (graph legibility at 1440×900 and 1280×720, zoom and selection discovery, same company name at establishment and registrant, `duns` versus `duns_s`, G4 location, product-table and 36-versus-35 comprehension) are recorded as observations only. R1 runs at 1440×900 and R2 at 1280×720, and each sees the other size at the end. Nothing is fixed on speculation. K7 was added: the start screen shows the guided list and the line "Choose a guided investigation to begin. Nothing is shown until the data has been queried." with no product description, so whether the purpose is clear at 30 seconds is an open question that only reviewers can answer.
- **Evaluation fields** per reviewer: completion, time, hints, incorrect interpretations, navigation and terminology difficulty, their own explanation of why connections matter (asked without naming Relate or graph databases), and their most important suggestion.

## 3. Reviewer outcomes

| Reviewer | Background | T1 | T2 | T3 | T4 | T5 | T6 | Hints | Notes |
|---|---|---|---|---|---|---|---|---|---|
| R1 | pending | not run | not run | not run | not run | not run | not run | n/a | no session held |
| R2 | pending | not run | not run | not run | not run | not run | not run | n/a | no session held |

Combined findings table (to fill after the sessions, with reviewer-level rows preserved):

| Issue | R1 | R2 | Severity (Blocker / Comprehension / Polish) | Proposed action |
|---|---|---|---|---|
| (none recorded; no sessions held) | | | | |

## 4. What this means for the submission

- Usefulness evidence: **none from independent reviewers yet.** The backlog's usefulness target (18 to 19 of 20) depends on this. The evidence-backed usefulness score must not include reviewer-based points until real sessions are run. Domain validation is unproven in any case unless a domain reviewer participates.
- The earlier self-checks (automated tests, screenshots, S7-04 audit) check that numbers and caveats appear. They do not show that people understand them.
- Devpost and the demo must not say reviewers validated the product.

## 5. Unresolved risks (hypotheses to test, not findings)

1. Start-screen purpose (K7). The first screen has no product description.
2. Graph text is about 4 to 5 px at both target viewports (S7-04). Zoom or a larger window is needed to read labels.
3. The site and the registrant both display "Baxter Healthcare Corporation". The edge-direction text now names the roles, but the node cards and parties list may still invite an ownership reading.
4. The establishment inspector shows raw `duns` (59140764) and `duns_s` (059140764).
5. G4's list scrolls inside its card (about six of 42 rows visible).
6. Pharmacy and supply-chain wording is untested with a real analyst: "declared exposure", "alternative declared site", "product grain" and "version rows".
7. The tree under test is uncommitted. A reviewer-ready public build does not exist until you commit and push.
8. Two reviewers can reveal usability problems but cannot support statistical claims.

## 6. Decisions and actions for the next stage

1. **Recruit two reviewers** who have not seen the project, ideally one technical and one with pharmacy, regulatory or supply-chain background. Decision: who and by when. Time budget about 60 minutes each, plus about 30 minutes of facilitation notes.
2. **Facilitator.** Someone other than the build team should facilitate if possible. Decision: you, or a third person.
3. **Commit and push** (your action) so reviewers use a stable build, or run sessions from this working tree and record that.
4. **Timing against the deadline** (2026-12-12 07:30 IST): sessions must finish early enough to fix a Blocker or Comprehension issue and still record the demo (S7-06). If no sessions can be held, S7-06 and the Devpost text must state that independent validation was not performed.
5. **Whether to add a one-sentence purpose line to the start screen** before the sessions. The protocol assumes the current screen (K7). Changing it first would remove the chance to observe the original; deciding after observing is cleaner.
6. **Whether any reviewer finding that changes the UI triggers a second round.** Suggested rule: only Blockers and issues seen by both reviewers.

## 7. Final state

`git status --short` still shows 19 entries (the untracked `docs/submission/` directory counts as one); the only changes since S7-04 are the four new files below. Store hash unchanged.

New in this task:
- `docs/submission/stage7-reviewer-validation-protocol.md`
- `docs/submission/stage7-reviewer-task-sheet.md`
- `docs/submission/stage7-reviewer-feedback-template.md`
- `docs/submission/stage7-independent-validation-report.md`

Stopped after S7-05.
