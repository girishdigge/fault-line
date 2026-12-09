# Fault Line final submission checklist (S7-06 state, NOT frozen)

Date: 2026-12-09 (IST). Deadline: Fri 2026-12-11 18:00 PST = Sat 2026-12-12 07:30 IST (official Rules §1; edits allowed until then). The project is **not frozen**: the tree is uncommitted, the video does not exist, and owner confirmations are open. S7-07 has not started.

Sources: official rules and rubric (`research/00-rules-and-rubric.md`, retrieved 2026-12-01 from relate.devpost.com), the Stage 7 backlog, and the S7-00 to S7-05 reports in `docs/submission/`.

## 1. Rubric mapping: strongest existing evidence

Scores are not predicted. "Evidence" means something already verified in a report. Independent validation is **pending**, so nothing below relies on reviewer outcomes.

| Criterion (points) | Strongest evidence that exists | Gap |
|---|---|---|
| Creativity (10) | A real-data discovery (Fenwal-labelled products declared at an establishment whose current DECRS registrant is Baxter Healthcare Corporation) shown as a connected, time-aware path | Needs the demo to show it in the first 45 s |
| Relate and connected context (30) | Embedded Relate 1.5.0, committed persistent store with documented SHA-256, read-only open, graph drawn only from query results with stored directions and inspectable elements, three tested read-only queries (CLI and Node), SQL 13/13 vs Relate 13/13 stated honestly, README states mode and why. This criterion also covers how easily a judge can run it. | **The public repo still has the old README with no build step (blocker B1).** Graph text is tiny at laptop sizes (R-03) |
| Functionality and completeness (25) | G1 to G4 work without a key on the real store; 377 unit and 109 Playwright tests pass; clean-clone C-01 to C-12 passes on the working tree; graphless and error states tested | Verified only on the uncommitted tree; public-clone proof pending |
| Usefulness (20) | Clear analyst persona, concrete tasks, honest limitations; reviewer protocol ready | **No independent reviewer has used it.** Domain validation unproven |
| Documentation and reproducibility (15) | README quickstart (`npm ci`, `npm run build`, `npm start`), store hash, G1 to G4 table, queries, limits, AI disclosure | Not yet public (B1); Relate CLI install pointer missing; `.env` setup line for the optional AI mode is implicit |

## 2. Official requirements (Rules §3, §4 and the Overview checklist)

| Requirement | Status | Evidence or action |
|---|---|---|
| Public GitHub repository | PASS (verified live 2026-12-09) | GitHub API `visibility: public`; `main` = `bff7544` |
| Topic `relate` (required) | PASS | topics `relate`, `relate-neo4j-hackathon` |
| Topic `relate-neo4j-hackathon` (recommended) | PASS | same |
| Apache-2.0 licence | PASS | GitHub API, `LICENSE`, `package.json` |
| Repo stays public through winner announcement (2026-12-17) | OWNER | Do not change visibility |
| Project started on or after 2026-11-11 | PASS on repo evidence; OWNER CONFIRM | Repository created 2026-12-06; first commit 2026-12-06. The owner must confirm no earlier project code was reused. The research notes began 2026-12-01 (also inside the window). |
| Meaningful use of Relate; Relate actually running | PASS | `/api/health` reports Relate 1.5.0; all results come from Relate queries |
| Persistent Relate store judges can inspect | PASS | `data/faultline.rl` tracked on `main`; hash `cc2b8fb9…1d0c` |
| README states mode (memory, directory, single file) and why | PASS on working tree; **FAIL on public repo** | S7-02 README; public README is stale (B1) |
| Setup instructions | PASS on working tree; **FAIL on public repo** | same |
| Demo: video up to 2 minutes, or a working demo link | **FAIL** | No video recorded (B2). Script and shot list ready |
| Title and description | DRAFT | `stage7-devpost-draft.md` |
| Statement of Relate capabilities, third-party tools, AI tools used | DRAFT | `stage7-devpost-draft.md`, `ai-tools-disclosure.md`; owner confirmations open (B3) |
| Significant AI-assisted development disclosed | DRAFT | wording ready, models and proportion unconfirmed (B3) |
| Paid services: provider, model and where to enter the key named in setup | PASS with minor gap | README names OpenAI, `gpt-6-luna`, `OPENAI_API_KEY` in a git-ignored `.env`. It does not say "copy `.env.example` to `.env`". Optional mode, not needed for the demo. |
| Team of 1 to 4, one identity per person | OWNER | Fill the team fields |
| Submitted before the deadline | OWNER | 2026-12-12 07:30 IST |

## 3. AI disclosure: unresolved `[confirm]` placeholders

Updated in S7-06B. `docs/submission/ai-tools-disclosure.md` now records ChatGPT (OpenAI GPT-6) as owner-stated and keeps these open (the owner must answer; none is invented):

| # | Placeholder | Needed from owner |
|---|---|---|
| 1 | Kiro development-session model(s) | Model name per session; Stage 5C's `claude-opus-5.5` applies to that experiment only |
| 2 | Approximate AI contribution to application code and tests | Accurate wording |
| 3 | Owner's final licence and asset review | Sign-off (an inventory is in the disclosure) |
| 4 | That no AI assistant other than ChatGPT and Kiro was used | Yes, or add it |
| 5 | That the ChatGPT description is accurate and complete | Re-read |

Also owner-only items in `stage7-devpost-draft.md`: intended-user wording, validation paragraph (keep "pending" unless real sessions occur), public source names and URLs, team name and members, who built what, contest-window statement, contact.

Preserved and consistent in all drafts: ADR-014 (the model was chosen by human override), ADR-005 failure (Luna did not qualify, 0/4 in Phase A), live AI mode not validated, Stage 5C labelled historical and not a feature, recorded fixtures described as offline test fixtures and not as live model testing.

## 4. Exact outstanding submission blockers

| ID | Blocker | Why it blocks | Owner action |
|---|---|---|---|
| **B1** | Nothing from S7-01 to S7-05 is committed or pushed. The public repo's README lacks `npm run build`; a judge following it gets the API but a 404 page. Also missing from the public repo: the legend, product card and G4 placement changes, the clean-clone C-09 to C-12 checks, the new docs. | Judges clone the public repo. This is the single largest risk to the Relate (30) and documentation (15) criteria. | Review and commit the working tree, push, then verify with `bash scripts/clean-clone-test.sh https://github.com/girishdigge/fault-line.git` (S7-07). I have not committed or pushed. |
| **B2** | No demo video. | The submission requires a video up to 2:00 or a working demo link. | Record from the pushed build per `stage7-demo-script.md` and `stage7-demo-shot-list.md`; upload; confirm it plays without login. |
| **B3** | AI-disclosure `[confirm]` items 1 to 4 and the Devpost owner fields (team, contribution, sources, contest-window statement, contact). | Required disclosures and form fields; cannot be answered from the repository. | Answer and edit `ai-tools-disclosure.md` and the Devpost form. |
| **B4** | Devpost entry not created or filled. | Submission must exist before the deadline. | Paste from `stage7-devpost-draft.md`, add video link, submit. |

## 5. Risks that do not block submission

| ID | Risk | Mitigation |
|---|---|---|
| R-01 | Independent validation pending; usefulness evidence is thin and domain validation is unproven | Say "pending" everywhere; run sessions only if time allows (protocol ready); never quote anyone |
| R-02 | Start screen has no product description (K7 untested) | The video and README carry the explanation; decision whether to add one line after reviewers if any |
| R-03 | Graph text about 4 to 5 px at 1440×900 and 1280×720 with default panes | Record at 1920×1080, widen the pane, or use zoom; judges can zoom |
| R-04 | Establishment and registrant both display "Baxter Healthcare Corporation"; inspector shows raw `duns` and `duns_s` | Roles are named in the UI and in the narration; observe in reviewer sessions if run |
| R-05 | Relate CLI is a separate install and the README gives no install link; Node alternative works after `npm ci` | Add the official pointer if you have it |
| R-06 | README does not say "copy `.env.example` to `.env`" for the optional AI mode | One-line README fix before freeze (S7-07) |
| R-07 | Benchmark (13/13 vs 13/13, 6/13, 2/13) is from notes outside the repo; a judge cannot reproduce it | Present as "earlier internal benchmark"; do not lead with it |
| R-08 | Tested on Node v26.13.1 only; the stated minimum 22.12 is unverified | Run the clean-clone on Node 22 in S7-07 |
| R-09 | Uncommitted `.gitignore` change hides `STAGE7_EXECUTION_BACKLOG.md`; `.gitignore` has no trailing newline | Commit it deliberately or revert; your decision |
| R-10 | The clean-clone E2E raised its health limit to 20 s because of parallel workers; the standalone script still enforces 5 s | Documented in the S7-04 report |

## 6. What not to claim (any asset)

- Independent or domain validation, reviewer quotes, testimonials.
- Live AI validation, or Stage 5C as a product feature.
- That Relate is more accurate than SQL.
- Ownership, capacity, inventory, availability, replacement lead time, independent supply, clinical substitutability, or operational supply resilience.
- A disruption date: closure announced 2024-09-29, snapshot 2024-09-25.
- That Fenwal and Baxter are related by ownership, contract or commerce.

## 7. Current verification state (for reference)

| Check | Result |
|---|---|
| `npm run build`, `npm test`, `npm run test:e2e`, `npm run lint`, `npm run typecheck`, `scripts/clean-clone-test.sh --worktree` | Pass on the working tree at S7-05 (377 unit, 109 E2E, C-01 to C-12). Not re-run in S7-06; no application code changed in S7-06. |
| Store hash | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| Git | `bff7544` plus uncommitted work; nothing committed, tagged or pushed |
| Frozen? | **No.** Do not mark frozen until B1 to B4 are closed and S7-07 passes on a fresh clone of the public repository |
