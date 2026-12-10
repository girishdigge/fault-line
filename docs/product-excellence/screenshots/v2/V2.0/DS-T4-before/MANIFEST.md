# DS-T4 before-theme screenshots (G1-G4)

- Baseline commit: `cbcb794` (App shell, view tabs and responsive panels), the commit before DS-T4 (`9f1f36c`, Guided view re-theme)
- Capture date: 2026-12-10
- Viewport: 1440x900 (Desktop Chrome, Playwright chromium)
- Method: `git archive cbcb794` extracted into a temporary directory outside the repository; the repository's `node_modules` was symlinked in read-only. `tests/ui/guided-theme.spec.ts` from HEAD was copied in unchanged except that the screenshot output path was pointed at a temporary directory, and the dev-server port was changed to 5199 in the snapshot's `playwright.config.ts`. Command: `DS_T4_PHASE=before npx playwright test tests/ui/guided-theme.spec.ts -g screenshot` (4 passed). No application source from DS-T4 was copied. The main working tree was not touched.
- Fixtures: mocked API from `tests/ui/mock-api.ts` (no network, no model call); run stream `resolve_establishment` then done.

| Image | State | SHA-256 |
|---|---|---|
| G1-before-1440x900.png | G1: graph fixture `tests/fixtures/graph-g1.json` (11 nodes, 13 edges, 4 evidence paths) shown in the Guided view | 734a7540f38d4ea140855e0632ff531ba82bec866d431df3a8ad27fecb757e7f |
| G2-before-1440x900.png | G2: guided investigation G2 (North Cove declared exposure), graphless run state | 16c4ddfade236f8e9815a5cba11f14284b28861747a65a2725a1d9b406e10c60 |
| G3-before-1440x900.png | G3: guided investigation G3 (site-exclusion scenario), graphless run state | bc6b8f6db5e39289a20d6e02d7b93d6d8497cd920aad86f040a7ac5d8ffb0bb6 |
| G4-before-1440x900.png | G4: guided investigation G4 (what changed since the snapshot), graphless run state | fb8918c30cb12deaa02b1aa26152f8b5e7bab98914791810c19ba66f14f26353 |
