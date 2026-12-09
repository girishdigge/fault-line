# Stage 7 / S7-06A Factual Accuracy and Final Submission Audit

Date: 2026-12-09 (IST). Nothing committed, tagged or pushed. `.env` not inspected, no live AI call, store not mutated, no application redesign, S7-07 not started. The project is **not frozen**.

Checked against: the application source, the committed store, the official rules and rubric (`research/00-rules-and-rubric.md`, from relate.devpost.com), and the live public repository (read-only GitHub requests).

## 1. Corrections made

| # | File | Was | Now | Why |
|---|---|---|---|---|
| C1 | `stage7-demo-script.md`, narration segment 2 | "label version to labeler, to a declaration, to the site" | "A label version links to its labeler, and separately to a declaration. The declaration links to the establishment." | The labeler is not between the label version and the declaration. In the store `LABELED_BY` and `DECLARES` both start at the label version. |
| C2 | `stage7-demo-script.md`, screen note for segment 2 and wording rules | no structure rule | Says the label version sits at the centre of each path with the labeler on one branch and the declaration on the other, and states all four stored directions | same |
| C3 | `stage7-demo-shot-list.md`, shot 5 evidence | "one Labeler node on the left, four Label version nodes, four Declaration nodes…" | Describes each label version with a left-pointing `LABELED_BY` arrow to the labeler and a separate right-pointing `DECLARES` arrow to its own declaration; `AT` to the single establishment; `REGISTERED_BY` to the registrant; "the labeler is not between the label version and the declaration" | same |
| C4 | `stage7-devpost-draft.md`, "How Relate is used" | listed relationships without describing the shape | Now says a label version points to its labeler and, separately, to its declaration; the declaration points to the establishment, which points to its current registrant | same |
| C5 | `stage7-demo-script.md` segment 2 | "North Cove, a Baxter site in North Carolina" | "North Cove, an establishment whose current DECRS registrant is Baxter Healthcare Corporation" | A registration is not ownership |
| C6 | `stage7-devpost-draft.md` solution (G1) | "the Baxter North Cove establishment" | "the North Cove establishment in Marion, North Carolina (its current DECRS registrant is Baxter Healthcare Corporation)" | same |
| C7 | `stage7-final-submission-checklist.md`, creativity row | "declared at a Baxter site" | "declared at an establishment whose current DECRS registrant is Baxter Healthcare Corporation" | same |
| C8 | `stage7-demo-shot-list.md`, shot 4 and a new wording note | Showed the establishment under the name Baxter Healthcare Corporation | Notes that this is the registered name on screen and gives the phrase to say instead of "a Baxter site" | same |
| C9 | `stage7-demo-script.md`, segment 5 | "Every number traces to a Relate query row." | "The counts, rows and graph elements on screen come from Relate query results, with their call and row recorded. The app's fixed notes say what this data cannot establish: …" | Not everything on screen is a query result: notes, the six limitations and the legend are fixed app text, and the closure and snapshot dates are properties stored in the graph that came from outside sources |
| C10 | `stage7-demo-script.md` wording rules | none on provenance | Added a provenance rule naming what is and is not a Relate result | same |
| C11 | `stage7-demo-script.md` segment 2 | "every element opens its source" | "Arrows show stored direction." (the inspector shows stored properties and a registry element id; the "source" is a stored property on some elements, not on all) | accuracy |
| C12 | `stage7-devpost-draft.md`, architecture "Evidence" row and results | "each number carries its call, row and field" | Limits the claim to counts, rows and graph elements; says explanatory text is fixed; adds a provenance bullet: closure, snapshot and source facts are stored properties sourced from Baxter, AHA and CDC, which Relate stores but does not verify | same |
| C13 | `README.md`, AI analyst mode bullet | "It needs an `OPENAI_API_KEY` that you supply in a git-ignored `.env`." | Gives the full path: `cp .env.example .env`, put the key in `.env`, start with `node --env-file=.env --import ./scripts/register-ts.mjs server/index.ts`; states `npm start` alone does not read `.env` and that the server reads the key only from its process environment; the header shows `AI available` only when a key is present | **Found a real defect, see section 2** |
| C14 | `stage7-devpost-draft.md`, paid-services paragraph | "reads `OPENAI_API_KEY` from a git-ignored `.env` that the judge creates" | Same corrected instruction as C13 | same |
| C15 | `tests/repo/docs.test.ts` | no test for the AI setup text | One new test asserts the README names OpenAI, `gpt-6-luna`, `OPENAI_API_KEY`, `cp .env.example .env`, `--env-file=.env` and the "`npm start` alone does not read `.env`" sentence | regression |

The graph legend and README prose were already correct: README's relationship diagram and Fenwal path (`Fenwal <-LABELED_BY- LabelVersion -DECLARES-> Declaration -AT-> establishment -REGISTERED_BY-> registrant`) show the label version as the junction, and the UI legend lists the four arrows separately. No application code changed.

Narration is now 237 words (about 1:49 at 130 words per minute), recomputed from the file.

## 2. Defect found: `.env` is not loaded by the application

While checking README item 4, I traced how `OPENAI_API_KEY` reaches the server. `server/config/env.ts` and `server/agent/client.ts` read `process.env` only. There is no `dotenv`, no `loadEnvFile`, and `npm start` is plain `node --import ./scripts/register-ts.mjs server/index.ts` without `--env-file`. A `.env` file in the repository root is therefore **ignored**. The previous README ("Copy `.env.example` to `.env`… set `OPENAI_API_KEY`") and the header comment in `.env.example` ("Copy to .env") both imply it works. The public README on GitHub carries the same claim (line 25).

Verified with a throwaway file outside the repository containing a dummy value (`/tmp`, not a real key): starting the server with `node --env-file=<file> --import ./scripts/register-ts.mjs server/index.ts` made `/api/health` report `ai.status: "available"`, model `gpt-6-luna`, and the server stopped cleanly with exit 0. No investigation was started, so no provider request was made. I did not create a `.env` and did not open the real one.

Effect: a judge who followed the old instructions would still see "AI analyst is not configured". This affects only the optional mode, but the rules require setup instructions to say where to enter the key (Rules §4), and it should be correct. Fixed in the README (C13). Not changed: the `.env.example` comment, which remains tracked and slightly misleading ("Copy to .env"). Owner decision, see section 5.

## 3. README and AI-service verification

| Requirement | Result | Evidence |
|---|---|---|
| Distinguishes no-key Guided from optional AI mode | PASS | "Guided mode is the primary experience and needs no model… no step of the quickstart needs a key"; quickstart says "No API key. No `.env`." |
| Names OpenAI and `gpt-6-luna` where the optional mode is documented | PASS | AI analyst bullet and model-decision bullet |
| Identifies `OPENAI_API_KEY` and the `.env` location | PASS after C13 | `.env` at the repository root, plus how it is loaded |
| Explains creating `.env` from `.env.example` | PASS after C13 | `cp .env.example .env` |
| States live AI operation is not validated | PASS | "It has not been validated live and is not used in the Guided demonstration. Live validation is deferred." |
| Does not claim the AI mode works in production or in the demo | PASS | No such claim in README, Devpost draft, script or shot list. The shot list says not to show the question box prominently. |
| AI development disclosures present | PASS | README links `ai-tools-disclosure.md`; ADR-014, ADR-005 failure and Stage 5C (historical) kept |
| Recorded fixtures not presented as live testing | PASS | README, disclosure and Devpost say "offline tests with recorded fixtures" |

## 4. Devpost and video compliance

| Item | Status | Evidence or gap |
|---|---|---|
| Demo at most two minutes | NOT VERIFIED | No video exists. Script estimates about 1:49 (237 words). Must be measured on the recording. |
| Accessible without login or payment | NOT VERIFIED | No video exists |
| No third-party music or images without permission | PASS for the repository, NOT VERIFIED for the video | No image, font, audio or video file is tracked in the repository. The UI uses system fonts and `lucide-react` icons (ISC licence). The plan has no music, stock footage or logos. The recording itself must be checked. |
| Public repository linked | PASS | GitHub API 2026-12-09: `visibility: public` |
| Required `relate` topic (and `relate-neo4j-hackathon`) | PASS | topics `["relate","relate-neo4j-hackathon"]` |
| Apache-2.0 | PASS | GitHub API `Apache-2.0` |
| Persistent Relate store documented | PASS on working tree, **FAIL on public repo** | README and `data/STORE.md` give path, hash, counts and version. The store file is on public `main`. |
| Reproducible setup documented | PASS on working tree, **FAIL on public repo** | The public README contains no `npm run build` (0 matches fetched today). A judge cloning now gets a 404 page. |
| AI and third-party disclosures accurate | PASS as drafts, owner confirmation open | See section 5. Direct dependency licences (read from `node_modules`): MIT for 25 packages, Apache-2.0 for `@playwright/test`, `typescript`, `@relate/relate`, `openai` and `class-variance-authority`, ISC for `lucide-react`. The owner still has to confirm the asset review. |
| Reviewer-validation status | Pending | Unchanged. No Devpost text, script or checklist claims reviewer validation. |

## 5. Owner confirmations still required (not invented)

From `docs/submission/ai-tools-disclosure.md`:

1. Line 10: which models wrote the application code (the repository records only `claude-opus-5.5` for the Stage 5C experiment).
2. Line 11: whether any other assistant (ChatGPT, Copilot, Claude apps, others) was used, and which.
3. Line 17: accurate wording for the proportion of code and tests written by AI.
4. Line 50: licence and asset review. Facts to help you decide: no image, font or media file is tracked; icons come from `lucide-react` (ISC); dependency licences are listed above.

From `docs/submission/stage7-devpost-draft.md`:

5. Intended-user wording, including the line about hospital pharmacy, regulators and policy analysts.
6. Public source names and URLs to cite (DailyMed, FDA DECRS and the closure sources are named from the store's own records).
7. Team name, members (1 to 4), who built what, contact.
8. Contest-window statement: the repository and first commit are dated 2026-12-06, after the 2026-11-11 start. Confirm that no earlier project code was reused.
9. The validation paragraph: keep "pending" unless real sessions are run and recorded.
10. Whether to leave the `.env.example` header comment as is (it says "Copy to .env" without saying the server does not load it; the README now explains this).

## 6. Unresolved compliance risks

| ID | Risk | Status |
|---|---|---|
| B1 | Public README is stale: no `npm run build`, and an instruction that `.env` works. Nothing from S7-01 to S7-06A is committed or pushed. | Open. Owner must review, commit and push; then S7-07 verifies a fresh clone. |
| B2 | No demo video. | Open |
| B3 | Owner confirmations 1 to 10 above. | Open |
| B4 | Devpost entry not created. | Open (deadline 2026-12-12 07:30 IST) |
| R-A | The video narration is estimated at 1:49 but unmeasured; a second take may run over. | Measure on the recording |
| R-B | Establishment and registrant both display "Baxter Healthcare Corporation" in the app. The narration and shot list now say "an establishment whose current DECRS registrant is Baxter Healthcare Corporation", but a viewer sees the same name on two nodes. | Accepted; observe if reviewers run |
| R-C | Graph text is about 4 to 5 px at standard laptop sizes. | Record at 1920×1080 or widen the pane |
| R-D | `.env.example` comment still says "Copy to .env" with no loading instruction. | Owner decision (item 10) |
| R-E | Closure and snapshot facts are stored properties sourced from outside documents; Relate holds them but does not verify them. The Devpost draft now says so. | Accepted |
| R-F | Node 22.12 untested (all runs on v26.13.1). | S7-07 |

## 7. State

| Check | Result |
|---|---|
| `npm test` | exit 0, 378 passed (377 plus the new README test) |
| `npm run lint`, `npm run typecheck` | exit 0 |
| `bash scripts/clean-clone-test.sh --worktree` | exit 0, C-01 to C-12 OK |
| `npm run test:e2e` | not re-run; no application code or E2E spec changed since the last green run (109 passed) |
| Store SHA-256 | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, unchanged |
| Git | `bff7544` plus uncommitted work; nothing committed, tagged or pushed |

Stopped after S7-06A.
