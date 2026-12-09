# Stage 7 / S7-02 Documentation and Reproducibility Report

Date: 2026-12-09 (IST). Working tree on `main` at `bff7544`, uncommitted. Nothing committed, tagged or pushed. `.env` not inspected. No provider call; `OPENAI_API_KEY` unset for every command (`env -u`). Live smoke test not run. S7-03 not started.

Raw logs: `/tmp/s702/` (outside the repo, not persisted).

## Files changed

| File | Change |
|---|---|
| `README.md` | Rewritten for judges (see below). Existing doc-test anchors kept (ADR-014, "Luna did not qualify under ADR-005", "not an invoice cap", `0.418816`, MCP command). |
| `scripts/clean-clone-test.sh` | Now follows `npm ci`, `npm run build`, `npm start`. Added C-09 to C-12 and a stronger C-04. |
| `tests/e2e/clean-clone.spec.ts` | Expects C-01 to C-12; timeout 240 s to 300 s. |
| `tests/repo/docs.test.ts` | New "README judge quickstart (S7-02)" suite (5 tests). |
| `docs/submission/stage7-documentation-reproducibility-report.md` | This report. |

Carried over unchanged from S7-01 and earlier: `.gitignore` (user change), `vitest.config.ts` (`passWithNoTests` removed), `docs/submission/{stage7-baseline-audit,stage7-eligibility-checklist,ai-tools-disclosure}.md`. `docs/submission/judge-quickstart.md` was **not** created: the README carries the full workflow, so it would only duplicate it. No source, store, UI or graph design change. `web/dist/` is untracked (`git ls-files web/dist` = 0).

## README changes

- Opening states the product, the problem, the intended analyst user and "see the factory behind the label".
- New "What Relate contributes" section: Relate 1.5.0 via `@relate/relate`, embedded in the server, a persistent single-file read-only store and the reason for that mode, the stored relationship pattern, and how paths are inspected. States that the 13-question benchmark was SQL 13/13 and Relate 13/13 (also full-SPL retrieval 6/13, plain text search 2/13) and that Relate is not claimed to be more accurate than SQL.
- Judge quickstart: `git clone`, `cd`, `npm ci`, `npm run build`, `npm start`; Node 22.12+; URL `http://127.0.0.1:5174`; Ctrl+C to stop; port override; explanation that the build is required; test commands; one-time `npx playwright install chromium` note.
- G1 to G4 table: what each shows and what it does not establish.
- Data and findings: Fenwal discovery and evidence path; labeler vs establishment vs current registrant; 92 / 95 / 35 / 56 / 1 / 57 with the reason they differ; 38 rows over 36 products at version grain; closure announced 2024-09-29, snapshot 2024-09-25.
- Store section: path, SHA-256, size, Relate version, counts, `sha256sum` and `node scripts/verify-store.mjs`, three read-only Cypher queries, a Node alternative with no CLI, optional MCP command.
- Sources, method and limits: snapshot rule, publication vs effective date, grain, L1/L2/L3, what the data cannot say.
- AI status: Guided is primary and needs no model; AI-assisted development with a link to the disclosure; Stage 5C labelled historical; AI analyst mode labelled not validated live; ADR-014 override and cost wording kept.

## C-11 regular expressions

The embedded Node script in `scripts/clean-clone-test.sh` was inspected. The shell file already holds single-escaped patterns (`/(?:src|href)="(\/[^"]+)"/g`, `/\.(js|css)$/`, `/^text\/javascript/`, `/^text\/css/`); the doubled backslashes existed only in the text I authored the patch with, not in the file. No change was needed. Evidence:

| Command | Exit | Result |
|---|---|---|
| `bash -n scripts/clean-clone-test.sh` | 0 | syntax ok |
| extracted JS, `node --check` | 0 | syntax ok (Node v26.13.1) |
| C-11 JS against a server with no `web/dist` (negative test) | 0 | prints `bad: GET / returned 404`, so the original failure is caught |
| C-11 in the full run | 0 | passes (below) |

Node 22 was not available here, so the script was not executed under Node 22. It uses `fetch`, global since Node 18.

## Clean-clone result

Command: `env -u OPENAI_API_KEY bash scripts/clean-clone-test.sh --worktree` (copies the files git would track plus untracked, never `.env`, so it tests the uncommitted working tree). **Exit 0**, `clean-clone: OK (C-01..C-12)`.

| Check | Result | Actual |
|---|---|---|
| C-01 copy | PASS | worktree copy, no `.env` |
| C-02 `npm ci` | PASS | 11 s (< 60 s), no prompt |
| C-09 README order | PASS | clone (line 43) < `npm ci` (45) < `npm run build` (46) < `npm start` (47) |
| C-10 build | PASS | `web/dist` absent before build; no tracked `web/dist`; `npm run build` produced `index.html`, JS and CSS |
| C-03 `npm start` | PASS | health OK in 2,460 ms (< 5 s), no `relate` CLI needed |
| C-11 UI served | PASS | `GET /` 200 `text/html`; 3 referenced assets (2 JS, 1 CSS) each 200 with `text/javascript` or `text/css` and non-empty; missing asset `/assets/does-not-exist.js` returns 404 |
| C-04 store and health | PASS | hash `cc2b8fb9…1d0c` equals file and `STORE.md`; Relate `1.5.0`; 47,283 nodes; 83,085 relationships; fingerprint matches; `ai.status` `not-configured`; `verify-store.mjs` OK |
| C-05 G1 | PASS | Fenwal DUNS 794519020 found; done event |
| C-06 G1 graph | PASS | 4 paths, 11 nodes, 13 edges |
| C-07 G3 | PASS | 35 with no other site, 57 with another site |
| C-12 G2 and G4 | PASS | G2: total 92 = 35 + 56 + 1, 57 with another site. G4: 42 compared, 5 no longer declare |
| C-08 stop | PASS | SIGTERM, exit 0, store hash unchanged |

Order printed by the script: C-01, C-02, C-09, C-10, C-03, C-11, C-04, C-05, C-06, C-07, C-12, C-08.

## Browser check of the production build

Method: `npm run build` in the real tree, then `npm start` (`FAULTLINE_PORT=5196`) inside a loopback-only network namespace (`unshare -rn`), driven by headless Chromium at 1440×900.

| Observation | Result |
|---|---|
| `GET /` | 200 |
| G1 | graph summary `11 nodes · 13 edges`, 11 graph nodes rendered |
| G2, G3, G4 | each clicked and rendered; page shows `UNKNOWN` rows |
| Hosts contacted by the browser | `127.0.0.1:5196` only |
| Responses with status 400 or above | none |
| Server log | 4 `investigation_started` events |
| Stop | exit clean |

This is a smoke check, not a pixel review of the UI.

## G1 to G4 (no key, real store)

| Id | Result |
|---|---|
| G1 | Baxter 38 label versions, Fenwal 4; 4 paths, 11 nodes, 13 edges |
| G2 | 92 products; 35 / 56 / 1; 57 with another declared site |
| G3 | same 35 / 56 / 1 summary; `UNKNOWN` rows shown; no graph |
| G4 | 42 compared, 5 no longer declare; no graph |

## Cypher query verification

Each README query was extracted from the README and executed as written: `relate --database data/faultline.rl --read-only --markdown query "…"` (Relate CLI v1.5.0), plus the Node example. All exit 0. Every query uses `{nc_asof:true}` on `LabelVersion`; `is_current` appears nowhere in the README. An earlier draft of query 2 omitted the filter and returned a fifth row (current version 7 of set `ab19b011…`, published 2025-11-26). It was corrected before the README was finalised.

| Query | Exit | Result | Matches README |
|---|---|---|---|
| 1 labelers declaring the site | 0 | Baxter Healthcare Corporation 38 label versions (91 declarations); Fenwal, Inc. 4 (4 declarations) | yes |
| 2 Fenwal path with dates | 0 | 4 rows: `0942-0641` (2 sets, version 6), `0942-9504` (version 5), `0942-9505` (version 5); all published 2022-02-14, effective 2022-02-11; site 059140764; registrant Baxter Healthcare Corporation | yes |
| 3 product-grain breakdown | 0 | `MIXED_ACROSS_VERSIONS` 1, `NO_OTHER_DECLARED_SITE` 35, `OTHER_DECLARED_SITE` 56 | yes |
| Node alternative (query 1) | 0 | Baxter 38, Fenwal 4 | yes |
| `sha256sum` and `verify-store.mjs` | 0 | hash and counts match | yes |

I also ran a scratch product-versus-row count (not in the README): 92 distinct product NDCs and 95 product-version rows in the snapshot, matching the documented grain. The `relate serve --mcp` example was not run (it starts a server) and is carried over from existing documentation and its existing test.

## Verification suite

| Command | Exit | Total |
|---|---|---|
| `npm run build` | 0 | built (rolldown "module level directive" warning only) |
| `npm test` | 0 | 22 files, **377 tests passed** (372 + 5 new README tests) |
| `npm run test:e2e` | 0 | **92 passed**, includes the C-01..C-12 clean-clone spec (33.5 s) |
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |

## Store hash

| Moment | SHA-256 |
|---|---|
| Before S7-02 work | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| After every step above (clean-clone, queries, browser, tests) | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| Documented in README and `data/STORE.md` | same |

## Other recheck items

| Item | Result |
|---|---|
| No tracked `web/dist/` | PASS (0 tracked files; still git-ignored) |
| README commands stale or broken | PASS for everything runnable. The documented `git clone` of the public repository was **not** run, see item 1 below. |
| Product and version counts | PASS. 92, 95, 35, 56, 1, 57 match store queries and API output. |
| Unsupported claims | PASS by review: capacity, inventory, availability, lead time, ownership, upstream supply and clinical substitutability are stated as not established; the Fenwal–Baxter link is described as a declaration path plus a registration, not ownership. Not an independent fact-check of the prose. |
| No-key Guided flow | PASS (clean-clone and browser, network-isolated) |
| S7-01 files and tests intact | PASS. The three S7-01 documents are untouched; `passWithNoTests` still removed; 372 earlier unit tests still pass. |

## Remaining limitations and manual steps

1. **The public repository does not have these changes yet.** `git clone https://github.com/girishdigge/fault-line.git` returns commit `bff7544`, whose README lacks the build step, so the 404-UI problem remains for anyone who clones before you commit and push. Action for you: commit and push (not done here), then re-run `bash scripts/clean-clone-test.sh https://github.com/girishdigge/fault-line.git` against the public URL (planned for S7-07).
2. The clean-clone test ran in `--worktree` mode (uncommitted working tree), as instructed. It is not a test of the public repository.
3. Node 22.12 (the stated minimum) was not exercised; all runs used v26.13.1.
4. The README says the Relate CLI is a separate install but gives no install link, because none is documented in the repository. The Node alternative needs no CLI. Add the official install pointer if you have one.
5. `docs/submission/ai-tools-disclosure.md` still contains the `[confirm]` items (which models wrote the code, other assistants, asset license review). They need your confirmation. The README links to the disclosure and states AI-assisted development in general terms.
6. The README claim that the 13-question benchmark was SQL 13/13, Relate 13/13, full-SPL 6/13, text search 2/13 comes from the Stage 7 backlog. The research notes behind it are outside this repository, so a judge cannot re-run it from the repo.
7. I did not verify that G4's UI shows effective dates next to publication dates; the README states only that the store keeps them separate and that G4 rows show publication dates.
8. `npm run test:e2e` needs Playwright's Chromium and, for the clean-clone spec, the npm registry or a warm cache. Documented in the README.
9. Uncommitted work remains: `.gitignore`, `README.md`, `scripts/clean-clone-test.sh`, `tests/e2e/clean-clone.spec.ts`, `tests/repo/docs.test.ts`, `vitest.config.ts` and `docs/submission/*`.

No unresolved blockers for S7-02 beyond item 1, which needs your commit and push.
