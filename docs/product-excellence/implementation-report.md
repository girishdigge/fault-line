# Implementation report (interim)
Status: Features 1 to 3 have a working first version on the real store. The research package, library benchmark and design docs are not written yet.
## Implemented
- Server: `server/explore/` with fixed read-only templates and Zod-validated GET routes under `/api/explore`: `search`, `expand` (paged, relationship and direction filters, max 50 per page), `path` (shortest, at most 6 hops, evidence relationship types only), `concentration`, `site`, `temporal/documents`, `temporal`, `node/:id`. No Cypher from the browser. Contracts in `shared/explore.ts`.
- Web: tabs for Guided (unchanged, default), Network explorer, Site concentration, Label versions. React Flow 13 retained for now. Deterministic layouts (radial, left-to-right, top-to-bottom, force), history/back, reset, type and relationship filters with a legend built from the edges in view, find-in-graph, focus mode, minimap, partial-graph banner, path tracing, inspector with stored properties ("not stored" vs "null"), stored edge direction, meaning and provenance.
- Tests: `tests/backend/explore.test.ts` (real store) and `tests/e2e/explorer.spec.ts` (real store behind the UI, writes screenshots to `docs/product-excellence/screenshots/`).
## Verified
vitest 387 passed; playwright 115 passed (includes existing G1-G4 UI specs and the clean-clone spec); eslint and typecheck clean; store SHA-256 unchanged (`cc2b8fb9…1d0c`).
## Data findings that shape the product
- Only 200 label documents have more than one stored version, and none has more than two. The temporal explorer therefore compares two versions per document.
- Hub establishments expand into dozens of declaration nodes. The 1440x900 expanded view of a 124-relationship site is dense and hard to read. Next design step: group declarations by labeler or operation instead of drawing each one.
## Not done
Research documents 00-12, graph-library comparison and benchmark (Cytoscape.js, Sigma.js), performance numbers, 1920 and 1280 screenshot review, keyboard-navigation tests, pagination tests in the UI, first-time-user walkthrough, Evidence Brief, `bash scripts/clean-clone-test.sh --worktree`.
