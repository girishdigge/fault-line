# Stage 7 / S7-06B Owner Disclosure and Release Preflight

Date: 2026-12-09 (IST). Nothing committed, tagged or pushed. `.env` not inspected, no live AI call, `scripts/smoke-luna.mjs` not run, no AI spend, store not mutated, S7-07 not started. The project is **not frozen**. `OPENAI_API_KEY` was unset for every command.

## 1. Changes made

| File | Change |
|---|---|
| `.env.example` | Comment block rewritten. The variable line is byte-identical (`OPENAI_API_KEY=`, empty). The comments now say: optional, only for the AI analyst mode; G1 to G4 need no key and no `.env`; copy to `.env`, which is git-ignored; `npm start` alone does not load `.env`; start with `node --env-file=.env --import ./scripts/register-ts.mjs server/index.ts` or export the variable into the server's shell; the header's "AI available" only means a key was detected. No key or secret added. |
| `docs/submission/ai-tools-disclosure.md` | Rewritten (see section 2). |
| `README.md` | AI-assisted development bullet now names ChatGPT and its limits. "AI available" sentence corrected: a key was detected, which does not prove validity or provider acceptance, and no live provider call has been made. |
| `docs/submission/stage7-devpost-draft.md` | AI section split into ChatGPT (owner-stated) and Kiro with owner-confirm placeholders; "AI available" meaning; recorded fixtures are not live testing. |
| `docs/submission/stage7-final-submission-checklist.md` | Disclosure placeholder table updated to the current open items. |
| `tests/repo/docs.test.ts` | One new test: README says the key is not proven valid by "AI available", and that ChatGPT did not run commands or edit the repository. |
| `docs/submission/stage7-release-preflight-report.md` | This report. |

No application code changed. No change to the AI architecture, the model (`gpt-6-luna`), the ADR-014 override or budgets. The existing test that `.env.example` declares only an empty `OPENAI_API_KEY` still passes (comments are ignored by it).

## 2. AI disclosure: resolved and pending

Resolved from the owner's S7-06B statement (recorded as "owner-stated", not independently verifiable by me):

| Item | Recorded as |
|---|---|
| ChatGPT (OpenAI GPT-6) was used | Product and technical planning; architecture discussions; review of implementation transcripts and technical decisions; drafting Kiro implementation prompts; demo script and submission documentation preparation. It did not run commands in the owner's WSL environment and did not modify the repository directly. |
| Kiro attribution kept separate | Kiro agents executed the work in the repository. The Stage 5C Claude Opus 5.5 evaluation is labelled historical and for that experiment only. The Stage 7 orchestrator session reports its model as "Auto"; the underlying model is not known. |
| Optional AI status | "AI available" means a key was detected. No provider request has been made, so authentication and operation are unverified. Not live-validated. Guided mode is the primary demonstrated experience. Fixtures are recordings, not live testing. ADR-014 and the ADR-005 failure are unchanged and still disclosed. |

Pending owner confirmation (placeholders kept; none invented):

| # | Item |
|---|---|
| 1 | Kiro development-session model(s) |
| 2 | Approximate AI contribution to application code and tests |
| 3 | Owner's final licence and asset review (an inventory is in the disclosure: no image, font, audio or video file tracked; MIT for 26 direct dependencies, Apache-2.0 for 5, ISC for `lucide-react`; transitive dependencies not reviewed) |
| 4 | That no other assistant was used besides ChatGPT and Kiro |
| 5 | That the ChatGPT description is accurate and complete |

Also still owner-only in the Devpost draft: intended-user wording, source names and URLs, team and contribution, contest-window statement (repository and first commit are dated 2026-12-06), contact, and keeping reviewer validation "pending".

## 3. Verification (final state of the tree)

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | built |
| `npm test` | 0 | 22 files, **379 tests passed** |
| `npm run test:e2e` | 0 | **109 passed** |
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |
| `bash scripts/clean-clone-test.sh --worktree` | 0 | `clean-clone: OK (C-01..C-12)`; `npm ci` 8 s; health 1,699 ms (limit 5,000 ms); `GET /` 200 with 3 assets (2 JS, 1 CSS); store hash, Relate 1.5.0, 47,283 / 83,085, AI not-configured; G1 4 paths, 11 nodes, 13 edges; G2 92 = 35 + 56 + 1; G4 42 compared, 5 no longer declare; clean stop |

Store: `data/faultline.rl` SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, identical before and after. `git ls-files web/dist` returns 0 files.

## 4. Git status

`main` at `bff7544` (equal to `origin/main`), with uncommitted changes only:

```text
Modified (15): .env.example, .gitignore (pre-existing user change), README.md, scripts/clean-clone-test.sh,
  tests/e2e/clean-clone.spec.ts, tests/repo/docs.test.ts, tests/ui/graph.spec.ts, vitest.config.ts,
  web/src/app/Panes.tsx, web/src/graph/EvidenceGraph.tsx, web/src/graph/graph-view.ts,
  web/src/inspector/Inspector.tsx, web/src/panels/DeterministicPanels.tsx,
  web/src/products/ProductTable.tsx, web/src/products/VersionRowsCard.tsx
Untracked (20): docs/submission/ (16 files, including this report), tests/e2e/relate-clarity.spec.ts, tests/ui/relate-clarity.spec.ts,
  web/src/graph/GraphLegend.tsx, web/src/panels/InspectedProducts.tsx
```

## 5. Remaining blockers for publishing and recording

| ID | Blocker | Owner action |
|---|---|---|
| B1 | Nothing from S7-01 to S7-06B is committed or pushed. The public `main` still has the old README: no `npm run build`, and an instruction that `.env` works (checked live in S7-06A). A judge cloning now gets a 404 page. | Review, commit and push; then S7-07 verifies a fresh public clone. |
| B2 | No demo video. Script (237 words, about 1:49 estimated) and shot list are ready but unrecorded. Record from the pushed build, measure the length (≤ 2:00), confirm it plays without login. | Record and upload |
| B3 | Disclosure confirmations 1 to 5 above and the Devpost owner fields. | Answer |
| B4 | Devpost entry not created. Deadline 2026-12-12 07:30 IST. | Create and submit |

Not blockers, still open: independent reviewer validation is pending; the `.gitignore` entry for the backlog file is uncommitted; Node 22.12 untested (all runs on v26.13.1); graph text is small at standard sizes (record at 1920×1080 or widen the pane).

Stopped after S7-06B.
