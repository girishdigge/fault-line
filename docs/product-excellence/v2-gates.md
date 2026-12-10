# Fault Line V2 — Gate records

This file holds the V2 gate and baseline records required by V2-R10.3 and V2-D§15. Each section is written by the task that names it. The owner reviews each record and decides on any commit (Q-10). Agents do not commit.

## §V2.0-start — V2-T0.1 Baseline re-verification

**Task:** V2-T0.1, from `.kiro/specs/fault-line-v2/tasks.md`. Requirements: V2-R1.1, V2-R1.4, V2-R9.3–9.5, V2-R9.7. Design: V2-D§15.
**Authorisation:** the owner's V2.0 start decision, given in the session that ran this task.
**Result: PASS.** The evidence is in §9.

### 1. Run identity

| Item | Value |
|---|---|
| Run window | 2026-12-10 07:22:53Z (preflight) to 07:29:31Z (record written). IST is UTC+05:30 |
| Repository | `fault-line`, origin `https://github.com/girishdigge/fault-line.git`. `git rev-parse --show-toplevel` matched the repository path given in the task brief. The absolute path is omitted here because V2-R10.2 forbids machine paths in documentation |
| Branch | `main` (expected `main`) |
| HEAD | `8073d9caf6044df1b2ebbadaf56488d5141c6b7f` "v2 planning revise", 2026-12-10 11:00:17 +0530 (expected `8073d9caf6044df1b2ebbadaf56488d5141c6b7f`) |
| Git worktrees | Only the main checkout (`8073d9c [main]`), both before and after the run |
| Environment | Linux 6.18.58.1-microsoft-standard-WSL2 x86_64, 16 CPUs. Node v26.13.1, npm 11.20.0. Vitest 5.1.2, Playwright 1.65.2 (Chromium), TypeScript 6.0.3, ESLint 10.16.0. `@relate/relate` 1.5.0 |
| Kiro workspace links | The workspace `.kiro/specs/` (the parent of the repository) holds six symlinks, `fault-line-v2`, `-concentration`, `-design-system`, `-investigation-workspace`, `-network-explorer` and `-temporal-evidence`. Each points to `../../fault-line/.kiro/specs/<same name>` and resolves to a directory. `fault-line-workbench` is a real directory and was not touched |

### 2. Pre-run working tree (acceptance a)

The working tree was **not clean**. It held the uncommitted V2 specification and product-document corrections awaiting owner review. The complete `git status --short` before any command:

```text
 M .kiro/specs/fault-line-v2-concentration/design.md
 M .kiro/specs/fault-line-v2-concentration/requirements.md
 M .kiro/specs/fault-line-v2-concentration/tasks.md
 M .kiro/specs/fault-line-v2-investigation-workspace/requirements.md
 M .kiro/specs/fault-line-v2-network-explorer/design.md
 M .kiro/specs/fault-line-v2-network-explorer/requirements.md
 M .kiro/specs/fault-line-v2-network-explorer/tasks.md
 M .kiro/specs/fault-line-v2-temporal-evidence/design.md
 M .kiro/specs/fault-line-v2-temporal-evidence/requirements.md
 M .kiro/specs/fault-line-v2-temporal-evidence/tasks.md
 M .kiro/specs/fault-line-v2/design.md
 M .kiro/specs/fault-line-v2/requirements.md
 M .kiro/specs/fault-line-v2/tasks.md
 M docs/product-excellence/v2-acceptance-strategy.md
 M docs/product-excellence/v2-spec-correction-report.md
?? docs/product-excellence/validate-v2-specs.py
```

`git diff --stat` reported 15 files changed, 334 insertions(+), 65 deletions(-).

- **What was tested:** application code at HEAD `8073d9c`, plus these uncommitted changes.
- **Scope of the changes:** none of them touches application source, tests, package manifests or the lockfile. All 16 paths are under `.kiro/specs/` or `docs/product-excellence/`.
- **Test dependence on them:**
  - No test reads any of the 16 changed files. In these folders, the tests read only `.kiro/settings/mcp.json.example` and top-level `docs/*.md`, and they write only to `docs/product-excellence/screenshots/`.
  - The clean-clone `--worktree` copy includes them, because it copies tracked and untracked files.

**Preservation evidence:**
- Before the run, a SHA-256 was taken of each of the 16 dirty or untracked files, and of `git diff` (`88e67ce9b9237eed2e31d8f7b68f684473c38f7acef276a2ef6b6f453c880127`).
- After all commands, all 16 files were byte-identical.
- `git diff` was byte-identical.
- `git status --short` was identical.

Ignored paths that were present before the run (from `git status --short --ignored`): `.env`, `STAGE7_EXECUTION_BACKLOG.md`, `node_modules/`, `test-results/` (9 files), `web/dist/` (7 files) and `web/node_modules/`. The `.env` path appeared only as an ignored entry, and the file was not opened.

### 3. Store hash (acceptance b)

| Point | `sha256sum data/faultline.rl` |
|---|---|
| Before the commands | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` (2,969,600 bytes, mtime 2026-12-08 06:38:22 +0530) |
| Immediately before `npm run test:e2e` | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| After all commands | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| Expected | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |

The hash is unchanged. The clean-clone check C-04 independently matched the served store hash to `data/STORE.md`, and C-08 confirmed that the hash was unchanged after the server stopped.

### 4. Commands (acceptance c and d)

Each command ran on its own, with output redirected to a log file. The exit status is the command's own `$?`, not that of a pipeline.

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `npm run build` | 0 | Built `web/dist` in 1.35 s: `index.html`, 1 CSS file and 5 JS assets. There were two non-fatal warnings (see §8 O-2) |
| 2 | `npm run lint` | 0 | `eslint .`, no findings |
| 3 | `npm run typecheck` | 0 | All three `tsc --noEmit` projects passed (root, `tests/ui`, `web`) |
| 4 | `npm test` | 0 | `Test Files 23 passed (23)`, `Tests 387 passed (387)`, duration 8.51 s |
| 5 | `npm run test:e2e` | 0 | `Running 115 tests using 8 workers`, then `115 passed (43.1s)`. Screenshot protection was applied (§6) |
| 6 | `bash scripts/clean-clone-test.sh --worktree` | 0 | `clean-clone: OK (C-01..C-12)` (§5) |

**Vitest per-file counts.** The default Vitest reporter prints only a summary when output is redirected. A second run, `npx vitest run --reporter=json`, made after the clean-clone check, gave these counts: exit 0, 387 total, 387 passed, 0 failed, 0 pending, 0 todo.

| Tests | File | Tests | File |
|---|---|---|---|
| 7 | `tests/agent/config.test.ts` | 28 | `tests/backend/tools.test.ts` |
| 23 | `tests/agent/cost.test.ts` | 27 | `tests/data/facts.test.ts` |
| 17 | `tests/agent/finding-schema.test.ts` | 4 | `tests/data/store-hash.test.ts` |
| 81 | `tests/agent/loop.test.ts` | 11 | `tests/data/store.test.ts` |
| 8 | `tests/agent/regressions-luna.test.ts` | 45 | `tests/grounding/guardrails.test.ts` |
| 19 | `tests/backend/api.test.ts` | 12 | `tests/grounding/paths.test.ts` |
| 13 | `tests/backend/deterministic.test.ts` | 19 | `tests/grounding/validate.test.ts` |
| 8 | `tests/backend/explore.test.ts` | 14 | `tests/repo/docs.test.ts` |
| 7 | `tests/backend/graph.test.ts` | 4 | `tests/repo/ignore-rules.test.ts` |
| 8 | `tests/backend/guided.test.ts` | 9 | `tests/scripts/smoke-luna.test.ts` |
| 16 | `tests/backend/lifecycle.test.ts` | 3 | `tests/ui/bundle.test.ts` |
| 4 | `tests/backend/logging.test.ts` | | **Total 387 in 23 files** |

**Playwright per-file counts** (115 passed, 0 failed, 0 skipped, 0 flaky):

| Tests | File | Tests | File |
|---|---|---|---|
| 5 | `tests/e2e/ai-replay.spec.ts` | 19 | `tests/ui/errors.spec.ts` |
| 1 | `tests/e2e/clean-clone.spec.ts` | 10 | `tests/ui/graph-fit.spec.ts` |
| 8 | `tests/e2e/control.spec.ts` | 7 | `tests/ui/graph.spec.ts` |
| 6 | `tests/e2e/explorer.spec.ts` | 6 | `tests/ui/inspector.spec.ts` |
| 7 | `tests/e2e/guided.spec.ts` | 6 | `tests/ui/panels.spec.ts` |
| 9 | `tests/e2e/relate-clarity.spec.ts` | 7 | `tests/ui/products.spec.ts` |
| 4 | `tests/e2e/security.spec.ts` | 8 | `tests/ui/relate-clarity.spec.ts` |
| 4 | `tests/e2e/ui-guided.spec.ts` | 6 | `tests/ui/shell.spec.ts` |
| | | 2 | `tests/ui/stale.spec.ts` |

**Expected versus actual counts**

| Suite | Expected baseline | Actual at `8073d9c` | Drift |
|---|---|---|---|
| Vitest | 387 | 387 passed of 387 (23 files) | none |
| Playwright | 115 | 115 passed of 115 | none |

**G1–G4 (V2-R1.1, V2-R9.5).** All Guided tests passed unchanged. The following tests asserted the expected figures:
- **G1:** `tests/e2e/guided.spec.ts` "G1 … 4 paths, 11 nodes, 13 edges", `tests/e2e/relate-clarity.spec.ts` "real G1: 4 paths, 11 nodes, 13 edges …" and `tests/ui/graph.spec.ts` "draws exactly the 11 registry nodes and 13 registry relationships".
- **G2:** `tests/e2e/guided.spec.ts` "G2 lists 92 products and 2 parties".
- **G3:** `tests/e2e/guided.spec.ts` "G3 shows the site-exclusion summary and six UNKNOWN limitations".
- **G4:** `tests/e2e/guided.spec.ts` "G4 shows 42 compared / 5 no longer declaring …" and `tests/e2e/relate-clarity.spec.ts` "real G4: 42 compared, 5 no longer declaring …".
- **Clean clone:** the check re-ran G1–G4 through the HTTP API in C-05, C-06, C-07 and C-12.

### 5. Clean-clone result (acceptance d)

`bash scripts/clean-clone-test.sh --worktree` exited 0 and ran from 07:26:42Z to 07:27:02Z. Complete output:

```text
PASS C-01  worktree copy of fault-line
PASS C-02  npm ci 13s
PASS C-09  README order: clone (43) < npm ci (45) < npm run build (46) < npm start (47)
PASS C-10  npm run build produced web/dist (index.html, JS and CSS assets); no tracked web/dist
PASS C-03  health ok in 3777 ms (limit 5000 ms)
PASS C-11  GET / 200 text/html; 3 assets (2 js, 1 css) load with 200 and correct content types
note: a relate CLI is on PATH but is not used by the app
PASS C-04  store hash cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c, Relate 1.5.0, 47283 nodes / 83085 relationships, AI not-configured
PASS C-05  Fenwal 794519020 found
PASS C-06  4 paths, 11 nodes, 13 edges
PASS C-07  35 / 57
PASS C-12  G2 92 = 35+56+1 (57 with another site); G4 42 compared, 5 no longer declare
PASS C-08  exit 0, store hash unchanged
clean-clone: OK (C-01..C-12)
```

**Cleanup:**
- No `fault-line-clean-clone.*` temporary directory existed before or after the run. The script removes its own directory on exit.
- No server process (`register-ts.mjs server/index.ts`) was left running.
- Nothing was listening on port 5175 after the run.
- No extra git worktree was created.

The same check also ran inside the E2E suite (`tests/e2e/clean-clone.spec.ts`, 38.3 s) and passed.

### 6. Screenshot protection (acceptance e; V2-D§15 step 4)

F-19 is still open, because V2-T0.4 has not landed. `tests/e2e/explorer.spec.ts` writes into the tracked `docs/product-excellence/screenshots/`. The step 4 procedure was applied as follows.

**Before the E2E run**
- `git status --short docs/product-excellence/screenshots/` printed no lines (exit 0).
- `git status --short --ignored -uall` on the folder also printed no lines. The folder held exactly 9 tracked files, with no untracked or ignored files, so there was no pre-existing owner work in it.
- The SHA-256 of all 9 files was recorded at preflight and again just before E2E. The two records were identical.

**After the E2E run**
- `git status --short docs/product-excellence/screenshots/`:

```text
 M docs/product-excellence/screenshots/02-search-selected-1280.png
 M docs/product-excellence/screenshots/02-search-selected-1440.png
 M docs/product-excellence/screenshots/02-search-selected-1920.png
 M docs/product-excellence/screenshots/04-edge-provenance-1440.png
 M docs/product-excellence/screenshots/05-path-1440.png
```

- The run rewrote all 9 files (mtimes 12:55:18–12:55:42 IST).
- Five of them changed content. The other four (`01-initial-1440.png`, `03-expanded-1440.png`, `06-concentration-1440.png`, `07-temporal-1440.png`) came out byte-identical to the committed versions, so git reported them unchanged and they needed no restore.
- The run created no new file in the folder.

**Restored files.** All five were clean before the run and were modified by it, so `git restore -- <file>` applied. Each restore exited 0.

SHA-256 values. For every file, the "before" value equals the blob committed at HEAD.

| File | Before (= committed) | Written by the E2E run | Action |
|---|---|---|---|
| `02-search-selected-1280.png` | `860d90590af516f59ff0bfd36560316544ed775cd4861fd07c711db7f9d7ede5` | `74b8648f323e45c2a765ea0e5ecec05084c8270ebff42d83f2d998550b400054` | `git restore` (test-written) |
| `02-search-selected-1440.png` | `6e5328398d794e8d6bb2265bc9afb38250e28bcd81958e1af45987a09b52026c` | `4ee477a284216c9a174d84f3c5896092e2c1fe9d1653687243c4e5e1fc2d6069` | `git restore` (test-written) |
| `02-search-selected-1920.png` | `b6646014b653e7dc64aa943b2da0879cdcaa4803cc302188ec40e539a59e708b` | `19710256f50467f0f99df2fc3a8a28446353b9ce5e6da560829f55c73e49f23f` | `git restore` (test-written) |
| `04-edge-provenance-1440.png` | `da708328159bbd197506327eb95e753279b7caba52096f4ca76d1faedb8ac38b` | `39f7c8329e5bc0094069138fb3f857297b25e2bed433e153dd2e9dc649c89ff5` | `git restore` (test-written) |
| `05-path-1440.png` | `a226671713077b31f4311907b6b0b39be42bbe9d83e550a305a0173565197903` | `93acff44f28c473f3f28f51375c80a43187a8b33292d2a1a783357b068483095` | `git restore` (test-written) |

No file was removed: the run created none.

**After the restore**
- `git status --short docs/product-excellence/screenshots/` printed no lines.
- All 9 SHA-256 values were identical to the preflight record.
- `git ls-files -o` on the folder listed 0 files.

The pre-run state of the folder is preserved. This matches the five files recorded for F-19 in `v2-baseline-audit.md`.

### 7. V2-D§15 steps that do not apply to this task

V2-T0.1 is an executable task, not a gate. The V2.0 gate is V2-T0.5.

| Step | Status |
|---|---|
| 1 Prerequisites | Not applicable. V2-T0.1 has no prerequisites besides the owner's start decision |
| 5 Phase checklist (`v2-acceptance-strategy.md` §3) | Not applicable. It runs at V2-T0.5 |
| 6 Archive of screenshots and performance table | Not applicable. Only gate tasks change archived screenshots (V2-R1.8, V2-R9.7). This task wrote no archive and no `v2-performance-report.md` |
| 2, 3, 4, 7 | Done (§2–§6) |
| 8 Decision | §9 |
| 9 No commit | No commit was made (§9) |

### 8. Failures, limitations and observations

There were no failures. None of the observations below is a new baseline defect, and none of them blocks this task.

- **O-1 F-19 (open, registered).** Every E2E run still writes into the tracked screenshot folder, as shown in §6. The fix is V2-T0.4. Until then, every E2E run must follow V2-D§15 step 4.
- **O-2 Build warnings (non-fatal; already present at HEAD).** `npm run build` printed two warnings. Neither is in the F-register. This record does not assign them a finding ID; the owner decides whether to register them.
  - The main chunk `index-BYgQ3ZfS.js` is 829.06 kB (gzip 267.61 kB), above Vite's 500 kB advisory limit.
  - Rolldown reports that the module-level `"use no memo"` directive in `react-compiler-runtime` may not be preserved.
- **O-3 Clean-clone health margin.** C-03 measured 3,777 ms against a 5,000 ms limit, while no other suite was running.
- **O-4 Supplementary Vitest run.** The per-file table in §4 comes from a second, JSON-reporter run. Both runs passed 387 of 387.
- **O-5 Ignored output regenerated.** These are gitignored outputs that existed before the run. They are not tracked and are not owner work.
  - `npm run build` rewrote `web/dist/`. `tests/ui/bundle.test.ts` builds into a temporary directory of its own, not into `web/dist/`.
  - Playwright rewrote `test-results/`, which holds 9 files before and after.
- **O-6 AI and secrets.**
  - No live model call was made, and nothing was spent on AI.
  - `scripts/smoke-luna.mjs` was not run as a script. `tests/scripts/smoke-luna.test.ts` imports it and calls `runSmoke` with a scripted `fetch` and a dummy key, as in the existing baseline.
  - `OPENAI_API_KEY` was not set in the shell.
  - The E2E stack replaces the model with a scripted `fetch`.
  - Clean clone confirmed that `.env` was not copied (C-01) and that AI was `not-configured` (C-04).
- **O-7 Dirty baseline.** This baseline is HEAD `8073d9c` plus the uncommitted specification and document corrections listed in §2. A clean-HEAD re-run after the owner commits those corrections would test the same application code.

### 9. Decision

**V2-T0.1: PASS.**

| Acceptance | Evidence | Status |
|---|---|---|
| (a) Branch, HEAD and `git status --short` recorded | §1, §2 | pass |
| (b) Store SHA-256 = `cc2b8fb9…1d0c` | §3: identical before, during and after | pass |
| (c) Build, lint, typecheck, `npm test` and `npm run test:e2e` pass with counts | §4: all exit 0. Vitest 387/387, Playwright 115/115, no drift | pass |
| (d) `clean-clone-test.sh --worktree` passes | §5: exit 0, C-01..C-12 | pass |
| (e) Screenshot protection applied, with restored files listed | §6: five files restored, folder preserved | pass |

**Definition-of-done checks:**
- No new tests are required for this task.
- All five commands were green.
- G1–G4 were unchanged and green.
- The store hash was unchanged.
- No AI call was made, no `.env` was read, and `smoke-luna.mjs` was not run.
- No dependency was added.
- No commit, tag or push was made.

**Final repository state:** the same 16 working-tree entries as in §2, plus the new untracked file `docs/product-excellence/v2-gates.md`. HEAD is still `8073d9caf6044df1b2ebbadaf56488d5141c6b7f`.

V2-T0.1 unblocks V2-T0.2, V2-T0.3, V2-T0.4 and DS-T1. None of those tasks has started. The owner decides which one runs next.

## §V2.0 — V2-T0.5 V2.0 acceptance gate
**Task:** V2-T0.5, from `.kiro/specs/fault-line-v2/tasks.md`. Procedure: V2-D§15. Checklist: `v2-acceptance-strategy.md` §3.0.
**Result: PASS.** No blocking findings. The owner decides on any commit (Q-10); the agent made none.

### 1. Pre-checks
| Item | Value |
|---|---|
| Branch / HEAD | `main` / `9f1f36cf13c465cf166e5cd64389bd33354631d1` "Guided view re-theme" |
| Working tree before | ` M .kiro/specs/fault-line-v2/tasks.md`, `?? .kiro/specs/fault-line-v2/tasks.meta.json`. No source change uncommitted |
| Store hash before | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| Prerequisites | V2-T0.1–V2-T0.4 are committed (`8073d9c`..`d8fa473`) and DS-T1–DS-T4 are committed (`74acf77`..`9f1f36c`); each is marked complete in its `tasks.md` |

### 2. Commands
| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | pass |
| `npm run lint` | 0 | pass, no findings |
| `npm run typecheck` | 0 | pass |
| `npm test` | 0 | Vitest: 30 files, 635 tests passed (baseline 387; growth is the V2-T0.2–T0.4 and DS-T1–T4 tests) |
| `npm run test:e2e` | 0 | Playwright: 160 passed (baseline 115) |
| `bash scripts/clean-clone-test.sh --worktree` | 0 | `clean-clone: OK (C-01..C-12)`; C-06 4 paths / 11 nodes / 13 edges; C-07 35 / 57; C-12 G2 92 = 35+56+1, G4 42 compared and 5 no longer declare |

### 3. Checklist
| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | Full provenance, V2-T0.2 (b) scopes and (g) bases | PASS | `tests/backend/provenance.test.ts` (34 scope and basis assertions, including `registrationBasisFor` units and the real-store route cases), `explore-errors.test.ts` and `explore.test.ts`: 214 tests passed across the six gate-relevant files |
| 2 | Cache-key collision test | PASS | `tests/backend/cache.test.ts`: the same template and params under two hashes give two keys |
| 3 | Wording test, allowlist of 8 | PASS | `tests/grounding/wording-v2.test.ts` asserts `WORDING_ALLOWLIST` has length 8; the rendered-text scan `tests/e2e/wording-v2.spec.ts` passed in the e2e run |
| 4 | e2e leaves archived screenshots unchanged (F-19) | PASS | `git status --short docs/product-excellence/screenshots/` was empty before and after `npm run test:e2e` (before the archive step below) |
| 5 | No explore console errors (F-13) | PASS | 0 `console.error` lines in the e2e log. The only console line is a Vite `console.warn` about reduced motion |
| 6 | Site-detail total from the count (F-03) | PASS | `tests/backend/explore.test.ts`: `site?id=n898&limit=1` gives `totalLabelers = 2` |
| 7 | Contrast and no horizontal scroll at three viewports | PASS | `tests/design/contrast.test.ts` passed in Vitest. `tests/ui/shell-v2.spec.ts` "no horizontal page scroll in every view" passed at 1280×720, 1440×900 and 1920×1080 |
| 8 | Guided re-theme leaves Guided tests unchanged and passing | PASS | `tests/ui/guided-theme.spec.ts` G1 keeps 11 nodes, 13 edges and 4 paths. Existing Guided specs pass unchanged; clean-clone C-06, C-07 and C-12 hold the G1, G2 and G4 figures. No Guided test file changed since the baseline except the new `guided-theme.spec.ts` |
| 9 | No dependency changes | PASS | `git diff 8073d9c HEAD -- package.json web/package.json package-lock.json` is empty; the working tree has no change to them |
| 10 | Store hash unchanged | PASS | see §5 |

### 4. Archive
15 screenshots in `docs/product-excellence/screenshots/v2/V2.0/`: `G1`–`G4` and `shell` at 1280x720, 1440x900 and 1920x1080 (`<name>-<w>x<h>.png`). They were captured with the mocked-API Playwright setup of `tests/ui/mock-api.ts` by a temporary spec that was deleted afterwards. This is the explicit gate update of archived screenshots (V2-R1.8); no file in the older `screenshots/` folder changed.

### 5. Post-checks
- Store hash after all commands and the archive run: `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` (unchanged). Clean-clone C-04 and C-08 agree.
- `git status --short` after: `.kiro/specs/fault-line-v2/tasks.md` (modified), `.kiro/specs/fault-line-v2/tasks.meta.json` (untracked) and the new `docs/product-excellence/screenshots/v2/` folder, plus this record.

### 6. Observation
Playwright empties the ignored `test-results/` folder on each run, so the DS-T3 and DS-T4 evidence screenshots (`test-results/ds-t3`, `ds-t4`) and the sample route JSON no longer exist there. Their content is covered by the archive above and by the passing tests. No live model call, `.env` read or `scripts/smoke-luna.mjs` was used.

## Evidence reconciliation: DS-T4 before-theme screenshots

The four pre-theme DS-T4 screenshots (G1–G4) lost from `test-results/ds-t4` (see §6 above) were recovered. They were reconstructed from the committed pre-DS-T4 baseline `cbcb794`, extracted with `git archive` into an isolated temporary snapshot, using the `DS_T4_PHASE=before` screenshot tests at 1440×900. The main working tree was not touched. Images and manifest (method, fixtures, SHA-256): [`screenshots/v2/V2.0/DS-T4-before/`](screenshots/v2/V2.0/DS-T4-before/MANIFEST.md).

This closes only the missing DS-T4 before-theme screenshot gap. It does not resolve contrast-test coverage or G2–G4 after-theme visual fidelity.
