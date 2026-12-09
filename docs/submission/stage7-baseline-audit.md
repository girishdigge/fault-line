# Stage 7 / S7-00 Baseline and Scope Audit

Audit date: 2026-12-09 (IST). Audit-only. No source, config, docs, store, research evidence, Git history, GitHub setting or Devpost entry was changed. This file is the only file written.

Evidence location: raw logs and captures are in `/tmp/s7audit/` (outside the repo, not persisted): `unit.log`, `e2e.log`, `lint.log`, `tc.log`, `build.log`, `health.json`, `guided.json`, `G1..G4.sse`, `G1..G4.panels.json`, `G1..G4.graph.json`, `server.log`.

Environment note: `OPENAI_API_KEY` was unset for every command (`env -u OPENAI_API_KEY`). `.env` contents were never read. Only its presence and size were listed (`ls -la .env`, 179 bytes, git-ignored).

## Summary

| # | Check | Result |
|---|---|---|
| 1 | Git state | PASS with note (working tree dirty: `.gitignore`) |
| 2 | Node and scripts | PASS |
| 3 | `npm test` | PASS (22 files, 372 tests) |
| 4 | `npm run test:e2e` | PASS (92 tests) |
| 5 | `npm run lint` | PASS |
| 6 | `npm run typecheck` | PASS |
| 6b | Build (`npm run build`) | PASS (run in a scratch copy) |
| 7 | App health and store fingerprint | PASS |
| 8 | G1, G2, G3, G4 on the real store | PASS |
| 9 | No-key operation, no provider calls | PASS (network-isolated run); see caveat |
| 10 | README, store instructions, judge reproducibility | **FAIL** (blocker B1) |
| 11 | Public repo, Apache-2.0, topics | PASS (verified live) |
| 12 | Secret hygiene and scratch artifacts | PASS with notes |

Blockers and findings are in the last section. The two that matter before submission are B1 (README quick start gives a 404 UI on a fresh clone) and the stale backlog statement about GitHub topics (resolved, not a blocker).

## 1. Git state: PASS with note

Commands and results:

| Command | Exit | Result |
|---|---|---|
| `git rev-parse HEAD` | 0 | `bff7544a3d45992628f56c36abb7b7cc3f6634de` |
| `git branch -vv` | 0 | `* main bff7544 [origin/main] Polish graph fitting and UI acceptance` |
| `git log --oneline -3` | 0 | `bff7544` Polish graph fitting and UI acceptance; `62afd18` test cleanup; `fc28c42` Live smoke-test script and repository documentation |
| `git status --short` | 0 | ` M .gitignore` |
| `git diff` | 0 | One added line: `STAGE7_EXECUTION_BACKLOG.md` appended to `.gitignore` (no trailing newline) |
| `git remote -v` | 0 | `origin https://github.com/girishdigge/fault-line.git` |
| `git rev-parse origin/main` | 0 | `bff7544a…` (same as HEAD; 0 ahead, 0 behind the local tracking ref) |
| GitHub API `branches/main` (read-only) | 0 | `commit.sha` = `bff7544a3d45992628f56c36abb7b7cc3f6634de` (remote matches local HEAD) |

Notes against the backlog:
- UI milestone commit `bff7544` is HEAD. PASS.
- Backlog said the branch was two commits ahead of `origin/main`. Now it is level with origin and with the live GitHub `main`. The commits are already pushed.
- Backlog said the working tree was clean. It is not: `.gitignore` has an uncommitted one-line change that ignores the backlog file. Not touched by this audit. The change lacks a trailing newline.
- Untracked-and-ignored: `.env`, `STAGE7_EXECUTION_BACKLOG.md`, `node_modules/`, `web/node_modules/`, `web/dist/`, `test-results/`.

## 2. Node and package scripts: PASS

- `node -v` → `v26.13.1` (exit 0). `package.json` requires `>=22.12.0`. Satisfied, but the audit ran on a much newer major than the stated minimum. Node 22 was not tested here.
- Scripts: `dev`, `build` (workspaces), `start` (`node --import ./scripts/register-ts.mjs server/index.ts`), `test` (`vitest run`), `test:e2e` (`playwright test`), `lint` (`eslint .`), `typecheck` (three `tsc --noEmit` projects).
- License field: `Apache-2.0`.

## 3. Unit tests: PASS

- Command: `env -u OPENAI_API_KEY npm test`
- Exit: 0
- Result: `Test Files 22 passed (22)`, `Tests 372 passed (372)`, 9.99 s.
- Matches the Stage 6 figure of 372 unit tests.
- Evidence: `/tmp/s7audit/unit.log`.

## 4. End-to-end tests: PASS

- Command: `env -u OPENAI_API_KEY npm run test:e2e`
- Exit: 0
- Result: `92 passed (40.0s)`, chromium only. Matches the Stage 6 figure of 92.
- Includes real backend/store specs (`tests/e2e/guided.spec.ts`, `tests/e2e/ui-guided.spec.ts`: real G1 fit at 1280×800 and 1440×900, real G1 → G3 → G1 graphless notice), mocked-API UI specs (`tests/ui/*`), and `tests/e2e/clean-clone.spec.ts` (C-01..C-08, 36.3 s, runs `npm ci`).
- Side effect: Playwright rewrote the git-ignored `test-results/` (screenshots `g1-initial-*.png`, `real-g1-initial-*.png`). No tracked file changed.
- Evidence: `/tmp/s7audit/e2e.log`.

## 5. Lint: PASS

- Command: `env -u OPENAI_API_KEY npm run lint` (`eslint .`)
- Exit: 0. No output beyond the command banner.

## 6. Typecheck: PASS

- Command: `env -u OPENAI_API_KEY npm run typecheck`
- Exit: 0 (all three `tsc --noEmit` projects).

## 6b. Build: PASS

- Command: `npm run build`, run in a scratch copy of the tracked files at `/tmp/s7audit/copy` (to avoid rewriting the repo's `web/dist/`).
- Exit: 0. `vite build` succeeded, emitting `web/dist/{index.html,assets}`. A rolldown warning ("module level directive may not be preserved", `"use no memo"`) appears. It is not an error.
- The build output is required to see the UI (see B1).

## 7. App health and store fingerprint: PASS

Commands: `unshare -rn bash /tmp/s7audit/run.sh`, which starts `node --import ./scripts/register-ts.mjs server/index.ts` with `FAULTLINE_PORT=5199` and queries `GET /api/health`. Server exit on SIGTERM: 0.

| Item | Observed | Expected source | Match |
|---|---|---|---|
| `store.sha256` (health) | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` | `data/STORE.md` `packaged_sha256` | yes |
| `sha256sum data/faultline.rl`, before the run | same | same | yes |
| `sha256sum data/faultline.rl`, after the run | same | same | yes (unchanged) |
| Nodes / relationships | 47,283 / 83,085 | `data/STORE.md`, backlog | yes |
| Relate version | 1.5.0 | `data/STORE.md` | yes |
| Labels | Organization 868, Establishment 554, SPLDocument 2,901, LabelVersion 3,101, Product 7,216, Package 19,077, Ingredient 1,573, Declaration 11,911, Event 3, Shortage 79 | `data/STORE.md` | yes |
| Relationship types | REGISTERED_BY 408, HAS_VERSION 3,101, LABELED_BY 3,093, LISTS 7,828, DECLARES 11,911, NEXT_VERSION 200, HAS_PACKAGE 21,065, CONTAINS 11,901, FOR 11,585, AT 11,911, AFFECTED 3, FOR_PACKAGE 79 | `data/STORE.md` | yes |
| `ai` | `{"status":"not-configured","model":"gpt-6-luna"}` | no key | yes |

The packaged app store hash equals the backlog value. The separate Stage 5B research store hash (`cc4693b2…`) was not substituted. The test fixture comparison is covered by the passing `tests/` suites and the C-04 clean-clone check, both of which compare health, file and `STORE.md` hashes. `node scripts/verify-store.mjs` was not run separately.

## 8. G1 to G4 on the real packaged store: PASS

Method: `POST /api/investigations` with `{"mode":"guided","guidedId":"Gn"}`, then the SSE stream and `GET /api/investigations/:id/graph`. All four reached `COMPLETED` with exit 0 on the SSE read, using the real store with no key.

| Id | Observed | Stage 6 / backlog expectation | Result |
|---|---|---|---|
| G1 | Parties: Baxter Healthcare Corporation (DUNS 005083209, 38 label versions, 89 NDCs) and Fenwal, Inc. (DUNS 794519020, 4 label versions, 3 NDCs). Inspected NDCs include `0942-0641`, `0942-9504`. Subject: DUNS `059140764`, FEI `0001025114`, event `E-HELENE-2024`, closure announced `2024-09-29`, impact period "late September 2024". Graph: 4 paths, 11 nodes, 13 edges. | 4 paths / 11 nodes / 13 edges; Fenwal 4 versions; Baxter 38 | PASS |
| G2 | 92 product NDCs, 2 parties. Exclusion: total 92, noOther 35, other 56, mixed 1, withAlternative 57, registrant same 48 / different 9. Version rows: totalRows 95. Graph: 0 paths, 0 nodes, 0 edges (graphless state). | 92 / 95; 35 / 56 / 1 | PASS |
| G3 | Same exclusion summary as G2 (35 / 56 / 1; 57 with an alternative); 6 `UNKNOWN` limitation keys (ownership, capacity, inventory, upstream_supply, lead_time, clinical_alternative); graphless. | 35 / 57; six UNKNOWN limitations | PASS |
| G4 | 42 label sets compared; 5 no longer declare the site in the current version; note "the data does not show why"; graphless. Rows carry `asofPublished` and `currentPublished` dates. | 42 / 5; no cause claimed | PASS |

G1 edge directions come from the stored relationships: `LabelVersion -LABELED_BY-> Organization`, `LabelVersion -DECLARES-> Declaration`, `Declaration -AT-> Establishment`, `Establishment -REGISTERED_BY-> Organization`. 4 paths × (LABELED_BY + DECLARES + AT) + 1 REGISTERED_BY = 13 edges.

Observations for S7-04 (not failures):
- G2 version-grain aggregate says `noAlternativeDistinctProducts: 36` (version rows: 38) next to the product-grain `noOther: 35`. The panel carries both. The UI must keep them labelled by grain; this audit did not inspect the UI text.
- G4 rows carry publication dates only. This audit did not check whether the UI shows effective dates separately from publication dates.
- Graphless results for G2 to G4 are covered by the passing graph-fit specs.

## 9. No-key operation and provider calls: PASS with caveat

- The server ran inside a network namespace with only loopback (`unshare -rn`, `ip link set lo up`). A control request to `https://api.openai.com/` failed (`curl` exit 6, HTTP 000), so no provider call could have succeeded. All four guided runs still completed.
- Server log shows only `tool` steps against Relate (`resolve_establishment`, `discover_site_dependencies`, `inspect_product_declaration`, `analyze_site_exclusion`, `compare_label_versions`). No model request events.
- `grep -i openai` over the SSE captures and server log found no provider traffic (the only hits are the static model name field).
- E2E spec `guided.spec.ts` "each Guided run is labelled, fast, and uses no model" and "AI mode without a key ends NO_KEY" passed.
- Caveat: this proves no successful provider call and no model step in no-key Guided mode. It does not prove that the code never attempts a connection. A packet capture was not taken.
- The live smoke script `scripts/smoke-luna.mjs` was not run.

## 10. README, store instructions, judge reproducibility: FAIL

| Requirement | Result | Evidence |
|---|---|---|
| README states what Fault Line does and its limits | PASS | README intro and link to `docs/limitations.md` |
| Node version | PASS | "Node.js 22.12 or later" |
| Store path and counts | PASS (partial) | `data/faultline.rl`, 47,283 nodes, 83,085 relationships. The SHA-256 is in `data/STORE.md`, not the README. |
| Embedded mode, persistent single file, and why | FAIL | README says "committed, read-only embedded Relate store" but gives no Relate version and no rationale for the mode |
| Clean-clone install and start commands reach the UI | **FAIL (B1)** | README: `npm ci` then `npm start`. `web/dist/` is git-ignored and untracked, and the README has no `npm run build` step. In a copy of the tracked files with no `web/dist`, `npm start` serves `GET /api/health` → 200 and `GET /` → 404. A judge following the README sees no UI. |
| URL to open | PASS (partial) | `127.0.0.1:5174` appears as a comment on `npm start` only |
| How to run G1 to G4 and what each shows | FAIL | README only says "Guided (G1 to G4)". No per-investigation description. |
| Read-only Relate CLI queries against the packaged store | FAIL | Only `relate serve --mcp stdio --read-only --database data/faultline.rl` is documented. No Cypher examples. The `relate` CLI is not a dependency, so a judge needs it installed separately. |
| Data sources, dates, methodology, grain, attribution | NOT VERIFIED | Present in `docs/provenance.md`, `docs/evidence-model.md` and `docs/limitations.md`. Their content was not reviewed for S7-00. |
| AI tools used in development | FAIL | README does not state development AI use. It does state live AI is optional. |
| No stale model claims | FAIL | README foregrounds an "AI analyst" mode with `gpt-6-luna` and ADR-014. The backlog excludes live AI from the submission path. Needs an S7-02 decision, not an S7-00 change. |
| `docs/submission/` exists | FAIL | Did not exist before this report. |

The clean-clone spec (`tests/e2e/clean-clone.spec.ts`, 36.3 s, passed) checks `npm ci`, `npm start`, health, hash, and G1/G3 over the API only. It does not fetch `/`. That is why B1 is not caught by the 92-test E2E run.

## 11. Public repository, license, topics: PASS

Command: `curl -s https://api.github.com/repos/girishdigge/fault-line` (unauthenticated, read-only), exit 0.

| Field | Value |
|---|---|
| `private` / `visibility` | `false` / `public` |
| `license.spdx_id` | `Apache-2.0` |
| `topics` | `["relate","relate-neo4j-hackathon"]` |
| `default_branch` | `main` |
| `pushed_at` | `2026-12-08T18:16:16Z` |
| `main` head | `bff7544a3d45992628f56c36abb7b7cc3f6634de` (equals local HEAD) |

The backlog says topics were previously reported missing. They are present now, including the required `relate` and recommended `relate-neo4j-hackathon`. Local `LICENSE` is tracked. Its text was not diffed against the Apache-2.0 canonical text.

## 12. Secret hygiene and scratch artifacts: PASS with notes

| Check | Result |
|---|---|
| `.env` ignored | PASS. `git check-ignore -v .env .env.local` matches `.gitignore:2` and `:3`; `.env.example` is un-ignored. `git ls-files .env` is empty. |
| `.env.example` placeholder-only | PASS. The only assignment is `OPENAI_API_KEY=` with a placeholder value (checked with the value masked). |
| `data/faultline.rl` tracked | PASS (`git ls-files`). |
| Real-looking keys in tracked files | PASS. Pattern `sk-[A-Za-z0-9_-]{20,}` matches only 3 test files: `tests/agent/harness.ts:7`, `tests/scripts/smoke-luna.test.ts:27`, `tests/ui/bundle.test.ts:21`. Each is a value starting `sk-test…`, a test dummy. Values are not reproduced here. |
| Real-looking keys in Git history | PASS. A pickaxe search for added lines matching the same pattern returned 3 hits, consistent with those same three test files. Limited to this pattern; other key formats were not scanned. |
| Tracked scratch or test output | PASS. No tracked `scratch`, `tmp`, `*.log`, `playwright-report` or `test-results` paths. |
| `.only` in tests | PASS. None found in `tests/`. |
| `passWithNoTests` | **NOTE (F2).** `vitest.config.ts:9` sets `passWithNoTests: true`. The backlog prohibits pass-with-no-tests behavior. Vitest currently runs 22 files and 372 tests, so nothing is hidden today, but the flag would let an empty run pass. Not changed. |
| Untracked, ignored artifacts | `test-results/` (regenerated by E2E), `web/dist/`, `node_modules/`. All git-ignored. |
| Build output and test reports scanned for secrets | NOT VERIFIED. Only tracked files and history were scanned. `web/dist/` and `test-results/` were not scanned. S7-01 should do this. |

## Comparison with Stage 6 acceptance and the UI milestone

| Stage 6 / UI milestone claim | Now |
|---|---|
| HEAD `bff7544` "Polish graph fitting and UI acceptance" | Confirmed, and pushed |
| 372 unit tests | 372 passed |
| 92 Playwright tests | 92 passed |
| Lint and typecheck clean | Both exit 0 |
| Store hash `cc2b8fb9…1d0c`, Relate 1.5.0, 47,283 / 83,085 | Confirmed, unchanged after runs |
| G1 4/11/13; G2 92 and 35/56/1; G3 35/57 with UNKNOWN rows; G4 42/5 | Confirmed from the real store with no key |
| Graph fit at 1280×800 and 1440×900 without Fit View | Real-G1 specs passed; screenshots regenerated in `test-results/` (not visually reviewed here) |
| Working tree clean, two commits ahead | Differs: dirty `.gitignore`; level with origin |
| GitHub topics missing | Differs: both topics now present |

## Blockers and findings

| ID | Severity | Finding | Needed in |
|---|---|---|---|
| B1 | Blocker | README quick start (`npm ci`, `npm start`) yields `404` at `/` on a fresh clone because `web/dist/` is not committed and no build step is documented. API works. | S7-02 (add a build step, or commit/serve the build; decision for the user) |
| F1 | Medium | README lacks: Relate mode and rationale, store hash, G1 to G4 walkthrough, read-only Cypher examples, development AI disclosure. README still presents `gpt-6-luna` AI mode prominently, which conflicts with the no-live-AI posture. | S7-02, S7-03 |
| F2 | Low | `passWithNoTests: true` in `vitest.config.ts`. | Decision: remove in a reviewed change, or accept |
| F3 | Low | Uncommitted `.gitignore` change (adds the backlog file, no trailing newline). | User decision |
| F4 | Low | Clean-clone spec does not request `/`, so it cannot detect B1. | S7-07 |
| F5 | Info | Audit ran on Node v26.13.1. The README minimum (22.12) was not exercised. | S7-07 |
| F6 | Info | Build output and test reports not scanned for secrets. | S7-01 |
| F7 | Info | G2 shows 36 distinct products with no alternative at version grain versus 35 at product grain. The UI wording was not reviewed. | S7-04 |

No failed tests. No source, store, research package, `.env`, remote or GitHub setting was changed. `docs/submission/stage7-baseline-audit.md` is the only new file.

Stopped after S7-00.
