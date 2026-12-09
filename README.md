# Fault Line

*See the factory behind the label.*

Fault Line is a local workbench that connects medicine products, the companies whose names are on their labels, regulatory label versions and the physical establishments where the labels say the product is made. It shows which sites many products depend on, and it lets an analyst open the evidence behind each connection.

Everything it shows comes from a committed, read-only, embedded Relate graph store (`data/faultline.rl`, 47,283 nodes, 83,085 relationships). The primary experience, four Guided investigations (G1 to G4), runs from that store with **no API key and no language model**.

Fault Line reports what labels and registrations **declare**. It does not know capacity, inventory, availability, ownership or clinical substitutability, and it says so on screen. See [Sources, method and limits](#sources-method-and-limits).

## The problem and the user

A medicine label names a labeler. It does not make the physical manufacturing network obvious. Two products from different labelers can be made at the same site, and a site disruption then reaches both. The public regulatory labels do declare manufacturing establishments, but the declarations sit inside thousands of separate documents, in several versions each.

The intended user is a pharmaceutical supply-assurance or supply-chain resilience analyst who asks: *which products, under which labelers, declare this site, and what else do those products declare?* Fault Line answers that question and shows its evidence. It does not decide what a disruption means for patients or supply.

## What Relate contributes

Fault Line uses Relate **1.5.0** through the `@relate/relate` Node package, **embedded in the server process**. There is no database server, network service or credential to set up.

- **Persistent single-file store.** The whole graph is one committed file, `data/faultline.rl`. The server opens it **read-only**. A judge gets the exact graph the author used, can check it with a SHA-256 hash, and cannot change it by using the app.
- **Why this mode.** Embedded and single-file means `npm ci`, `npm run build`, `npm start` is the whole installation. The same file can also be opened with the Relate CLI for independent inspection.
- **The relationships do the work.** The connection between a label and a factory is a path, and the app draws that path from the stored edges:

```text
(Event)-[:AFFECTED]->(Establishment)<-[:AT]-(Declaration)<-[:DECLARES]-(LabelVersion)-[:LABELED_BY]->(Organization)
                              |                      |
                              +-[:REGISTERED_BY]->(Organization)       (Declaration)-[:FOR]->(Product)
(SPLDocument)-[:HAS_VERSION]->(LabelVersion)-[:NEXT_VERSION]->(LabelVersion)
```

  An *event* affects an *establishment* (a physical site). *Declarations* are made at that site and are made by *label versions* (a dated version of a regulatory label). Each label version is published by a *labeler* and each declaration is *for* a *product*. The site also has a separate current *registrant*. Traversing these edges is what reveals that a product with one company's name on the label is declared as made at a site that another company's labels also declare.
- **Inspectable paths.** In the UI, G1 draws the connected paths. Selecting a node or edge opens its stored properties and the query call, row and field it came from. No graph element is invented by the app or by a model. Edge arrows follow the stored start and end node.
- **Not a correctness claim.** On the project's 13-question benchmark, SQL and Relate each scored 13/13, full-SPL retrieval scored 6/13, and plain label text search scored 2/13. Relate is not claimed to be more accurate than SQL. Its advantage here is connected context: one traversal gives the path and its evidence, which a judge can run and read.

The 13-question benchmark is recorded in the project's research notes, which are not part of this repository.

## Judge quickstart

Requirements: **Node.js 22.12 or later** and npm. No API key. No `.env`. No network access to any model provider.

```sh
git clone https://github.com/girishdigge/fault-line.git
cd fault-line
npm ci
npm run build
npm start
```

Then open <http://127.0.0.1:5174>. The build step is required: it generates the web UI (`web/dist/`, not committed), and without it the server answers the API but returns `404` for the page.

Stop the server with `Ctrl+C`. It exits cleanly and leaves the store unchanged. To use another port, set `FAULTLINE_PORT` (for example `FAULTLINE_PORT=5180 npm start`).

Try it:

1. Open the app and choose **G1**. The graph shows Fenwal's label versions connected through declarations to the North Cove establishment (see below), and the Finding pane lists the three Fenwal products.
2. Choose **G2** for the product counts, **G3** for the site-exclusion scenario, **G4** for the label-version comparison.
3. Select a graph node or edge to see its stored properties and where it came from.

Run the checks (all offline, no key):

```sh
npm test
npm run lint
npm run typecheck
npm run test:e2e
```

`npm run test:e2e` drives Chromium. On a machine that has never run Playwright, install the browser once first with `npx playwright install chromium`. The end-to-end suite includes a clean-clone check that copies the working tree, runs `npm ci` and `npm run build`, starts the server, and checks the page, its assets, the store hash and G1 to G4. It needs the npm registry or a warm npm cache. `scripts/clean-clone-test.sh [--worktree] [SOURCE]` runs the same checks from the command line.

## The four Guided investigations

Guided mode runs fixed query sequences against the store. It calls no model and needs no key. Each result carries the store rows (call, row and field) its numbers come from.

| Id | Question | What you learn | What it does not establish |
|---|---|---|---|
| **G1** | The factory behind someone else's label | Which labelers declare the North Cove site. Baxter Healthcare Corporation (DUNS 005083209) has 38 label versions and Fenwal, Inc. (DUNS 794519020) has 4. The graph shows 4 paths, 11 nodes and 13 edges from labeler to site, with a legend that explains each relationship type. The page also lists the three Fenwal NDCs with their label versions, publication dates and effective dates. | That Fenwal and Baxter are related by ownership, contract or commerce. The path is a declaration on a label, nothing more. |
| **G2** | North Cove declared exposure, as of the 2024-09-25 snapshot | 92 finished-product NDCs declare the site. 35 declare no other site, 56 declare another site, and 1 is mixed across versions. | That the other site could take over, or that any product was short. |
| **G3** | Site-exclusion scenario | If North Cove were removed from the declared network, which products would have no other declared manufacturing site. The same counts as G2, with six fixed `UNKNOWN` rows for what the data cannot say. | Actual production loss, substitution, or lead time. It is a scenario over declarations. |
| **G4** | What changed since the snapshot | Of 42 label sets declaring the site at the snapshot, 5 no longer declare it in their current version. Rows give both versions and their publication dates. | Why a declaration changed. The panel says the data does not show why. |

G2 to G4 produce counts and tables rather than a graph. The graph pane then says that this result has no graph and shows no nodes.

## Data and findings

Source period: the North Cove establishment (DUNS `059140764`, FEI `0001025114`) in Marion, North Carolina, around Hurricane Helene. Baxter announced the closure on **2024-09-29**, in late September 2024. That is the disruption announcement date, not a measured disruption date. The label snapshot used is **2024-09-25**.

**The Fenwal discovery.** Fenwal, Inc. labels three products (NDCs `0942-0641`, `0942-9504`, `0942-9505`) whose labels declare North Cove as a manufacturing site, across 4 label versions in the snapshot. The site's current registrant is Baxter Healthcare Corporation (DUNS 005083209). The evidence path in G1 is:

```text
Fenwal, Inc.  <-LABELED_BY-  LabelVersion  -DECLARES->  Declaration  -AT->  North Cove establishment  -REGISTERED_BY->  Baxter Healthcare Corporation
```

Three roles stay separate throughout. The **labeler** is the company named on the label. The **establishment** is the physical site. The **current registrant** is who the regulator's establishment registration names today. A registration is not ownership, and Fault Line does not infer a Fenwal–Baxter relationship from it.

**Counts and their grain.** These numbers are all correct and measure different things:

| Number | What it counts |
|---|---|
| 92 | Distinct finished-product NDCs declared at North Cove in the snapshot (product grain) |
| 95 | Product-version rows: one row per label version and product. Some products appear on more than one label version, so there are more rows than products. |
| 35 `NO_OTHER_DECLARED_SITE` | Products whose every snapshot label version declares no other manufacturing site |
| 56 `OTHER_DECLARED_SITE` | Products whose every snapshot label version declares at least one other site |
| 1 `MIXED_ACROSS_VERSIONS` | One product (NDC `0338-0047`) where some label versions declare another site and some do not |
| 57 | Products with at least one other declared site: 56 plus the mixed product. It does not mean that 57 products have another declared site in every version. |

35 + 56 + 1 = 92 at product grain. The version-grain view reports 38 rows with no other declared site, covering 36 distinct products: the 35 plus the mixed product. Do not compare a version-grain number with a product-grain number.

Shortage records in the store are public signals, not causal evidence, and most linked records predate the closure. API-only products are not part of the 92 finished-product count.

## The packaged store and independent inspection

| Item | Value |
|---|---|
| File | `data/faultline.rl` |
| SHA-256 | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| Size | 2,969,600 bytes |
| Relate | 1.5.0 (`@relate/relate` 1.5.0) |
| Nodes / relationships | 47,283 / 83,085 |

The server refuses to start if the hash or graph fingerprint differs. Details and the migration record are in [data/STORE.md](data/STORE.md). The store is distinct from the project's earlier research store. Verify it yourself:

```sh
sha256sum data/faultline.rl
node scripts/verify-store.mjs
```

`sha256sum` should print the hash above (macOS: `shasum -a 256`). `verify-store.mjs` checks the hash, opens the file read-only, and checks both counts. `GET /api/health` reports the same hash, counts and Relate version from the running app.

### Read-only queries

You can query the store without the app. The three queries below were each run against this exact file. With the Relate CLI installed (v1.5.0, a separate install from this repository), pass `--read-only`:

**1. Who declares North Cove as a manufacturing site in the snapshot?** Expected: Baxter Healthcare Corporation 38 label versions, Fenwal, Inc. 4.

```sh
relate --database data/faultline.rl --read-only --markdown query "
MATCH (e:Establishment {duns_s:'059140764'})<-[:AT]-(d:Declaration {operation:'manufacture'})
      <-[:DECLARES]-(lv:LabelVersion {nc_asof:true})-[:LABELED_BY]->(o:Organization)
RETURN o.name AS labeler, o.duns_s AS labeler_duns,
       count(DISTINCT lv) AS label_versions, count(DISTINCT d) AS declarations
ORDER BY label_versions DESC"
```

**2. The Fenwal evidence path, with dates.** Expected: four rows for NDCs `0942-0641`, `0942-9504`, `0942-9505`, all at site `059140764`, current registrant Baxter Healthcare Corporation. `published` and `effective` are separate fields.

```sh
relate --database data/faultline.rl --read-only --markdown query "
MATCH (o:Organization {duns_s:'794519020'})<-[:LABELED_BY]-(lv:LabelVersion {nc_asof:true})
      -[:DECLARES]->(d:Declaration {operation:'manufacture'})-[:AT]->(e:Establishment {duns_s:'059140764'}),
      (d)-[:FOR]->(p:Product), (e)-[:REGISTERED_BY]->(r:Organization)
RETURN o.name AS labeler, p.ndc_s AS ndc, lv.setid AS setid, lv.version AS version,
       toString(lv.published) AS published, toString(lv.effective) AS effective,
       e.duns_s AS site_duns, r.name AS current_registrant
ORDER BY ndc, setid"
```

**3. Product-grain breakdown.** Expected: `MIXED_ACROSS_VERSIONS` 1, `NO_OTHER_DECLARED_SITE` 35, `OTHER_DECLARED_SITE` 56.

```sh
relate --database data/faultline.rl --read-only --markdown query "
MATCH (nc:Establishment {duns_s:'059140764'})<-[:AT]-(dx:Declaration {operation:'manufacture'})
      <-[:DECLARES]-(lv:LabelVersion {nc_asof:true})
MATCH (dx)-[:FOR]->(p:Product)
OPTIONAL MATCH (lv)-[:DECLARES]->(dy:Declaration {operation:'manufacture'})-[:FOR]->(p),
               (dy)-[:AT]->(alt:Establishment) WHERE alt <> nc
WITH p, lv, count(DISTINCT alt) AS other_sites
WITH p, collect(other_sites) AS per
WITH p, CASE WHEN all(x IN per WHERE x = 0) THEN 'NO_OTHER_DECLARED_SITE'
             WHEN all(x IN per WHERE x > 0) THEN 'OTHER_DECLARED_SITE'
             ELSE 'MIXED_ACROSS_VERSIONS' END AS state
RETURN state, count(p) AS products ORDER BY state"
```

**No CLI?** After `npm ci` the same engine is available through Node. This prints query 1 (expected: the same two labelers, 38 and 4):

```sh
node -e 'const { Database } = require("@relate/relate"); const c = Database.open("data/faultline.rl", { readOnly: true }).connect(); c.queryAsync(process.argv[1]).then((r) => console.table(r.rows));' "MATCH (e:Establishment {duns_s:'059140764'})<-[:AT]-(d:Declaration {operation:'manufacture'})<-[:DECLARES]-(lv:LabelVersion {nc_asof:true})-[:LABELED_BY]->(o:Organization) RETURN o.name AS labeler, count(DISTINCT lv) AS label_versions ORDER BY label_versions DESC"
```

Always open the store read-only. Opening it for writing can change the file and break the hash check.

An MCP-capable agent can also attach to the store read-only. This is optional, separate from the workbench, and not needed to run it:

```sh
relate serve --mcp stdio --read-only --database data/faultline.rl
```

Copy `.kiro/settings/mcp.json.example` to `.kiro/settings/mcp.json` (git-ignored) to register it.

## Sources, method and limits

- **Source.** Public regulatory-label declarations and establishment registrations. The graph records what those sources declare as of dated snapshots, and nothing else. See [Provenance](docs/provenance.md).
- **Snapshot rule.** The label version in force is the highest version with a publication date on or before the cutoff, **2024-09-25**. The cutoff is stored on the event (`snapshot_cutoff`).
- **Publication versus effective date.** A label version has a publication date and a separate effective date. Fault Line keeps them separate. The event's own `date` field (2024-09-26) is a reference date, not a disruption date; use the closure announcement (2024-09-29).
- **Product grain versus version grain.** Product counts count distinct NDCs. Version-grain counts count label-version and product rows. They are never mixed.
- **Evidence levels.** L1, a declared manufacturing network, is established from label declarations. L2, manufacturing concentration and public signals, is partly established. L3, actual operational supply resilience, is **not** established. See [Evidence model](docs/evidence-model.md).
- **What the data cannot say.** Another declared site means a label declares it. It does not show that site can take over production. Fault Line does not establish capacity, inventory, actual availability, replacement lead time, ownership or ownership independence, upstream or raw-material supply independence, or clinical substitutability. These always show as `UNKNOWN`. See [Limitations](docs/limitations.md).

## AI status and disclosure

**Guided mode is the primary experience and needs no model.** Nothing in G1 to G4 is written by a language model, and no step of the quickstart needs a key.

- **AI-assisted development.** Fault Line was built with substantial help from AI coding agents in Kiro, and the owner also used ChatGPT (OpenAI GPT-6) for planning, architecture discussion, review of implementation transcripts, drafting Kiro prompts and preparing the demo script and submission documents. ChatGPT did not run commands in the development environment or edit the repository directly. Details, and the points the owner still has to confirm, are in [docs/submission/ai-tools-disclosure.md](docs/submission/ai-tools-disclosure.md).
- **Historical evidence, not a feature.** In an earlier research experiment (Stage 5C), a Kiro agent running Claude Opus 5.5 answered 12 blind questions over a read-only Relate MCP connection to the earlier research store: 10 correct, 2 appropriate abstentions, 0 incorrect. That experiment predates this application, used a different store, and is not part of the app.
- **Optional AI analyst mode.** The code also contains an AI analyst mode: a bounded loop with `gpt-6-luna` (OpenAI Responses API) that calls five read-only graph tools and submits a structured finding. It needs an OpenAI API key that you supply. To try it (not needed for any Guided step): run `cp .env.example .env`, put your key after `OPENAI_API_KEY=` in `.env` (git-ignored; never commit it), and start with `node --env-file=.env --import ./scripts/register-ts.mjs server/index.ts`. `npm start` alone does not read `.env`; the server reads `OPENAI_API_KEY` only from its process environment. The header shows `AI available` when a key is detected in the environment. That does not prove the key is valid or that the provider accepted it, and no live provider call has been made for this project's submission. It is covered by offline tests with recorded fixtures. **It has not been validated live and is not used in the Guided demonstration.** Live validation is deferred.
- **Model decision (ADR-014).** AI mode uses `gpt-6-luna` only, with no fallback and no model switching. This is a **human override (ADR-014)**. **Luna did not qualify under ADR-005**: in the Plan B evaluation it scored 0/4 in Phase A (one structural failure, three truncated outputs), and no model qualified. The project owner selected it anyway. That is a product decision, not a benchmark result, and Luna must not be described as "qualified". Details: [docs/limitations.md](docs/limitations.md).
- **Cost control.** Each AI investigation has a **spend reservation ceiling** (default $0.12, `FAULTLINE_MAX_USD_PER_INVESTIGATION`). Before every dispatch the app reserves the worst-case price of that request and refuses to dispatch if the total would exceed the ceiling. The conservative bound for 8 attempts is $0.104704. **The ceiling is an application-level reservation limit. It is not an invoice cap.** It does not limit what the provider bills, and it cannot see requests whose outcome is unknown. Check provider billing separately.
- **Live smoke test (needs separate authorization).** `scripts/smoke-luna.mjs` runs four recorded questions once each through the production loop. It makes real, billable requests, so it refuses to start unless `--confirm-live` and `--max-usd` (at least `0.418816`, which is 4 x $0.104704) are given and `OPENAI_API_KEY` is set. It is not part of testing or of the quickstart.

## Repository layout

| Path | Contents |
|---|---|
| `shared/` | Zod schemas and TypeScript types shared by server and web |
| `server/` | Hono API, read-only Relate store access, tools, agent loop, validators |
| `web/` | React 19 + Vite 8 workbench UI |
| `data/` | The packaged store and its record ([STORE.md](data/STORE.md)) |
| `scripts/` | Store verification, TypeScript loader, clean-clone test, live smoke test |
| `docs/` | Architecture, evidence model, provenance, limitations, review checklist |
| `tests/` | Vitest suites (`*.test.ts`) and Playwright specs (`*.spec.ts`) |

## Documentation

- [Architecture](docs/architecture.md)
- [Evidence model](docs/evidence-model.md)
- [Provenance](docs/provenance.md)
- [Limitations](docs/limitations.md)
- [Review checklist](docs/review-checklist.md)
- [AI-assisted development disclosure](docs/submission/ai-tools-disclosure.md)

## License

Apache-2.0. See `LICENSE`.
