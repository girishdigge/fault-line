# Fault Line: Devpost submission draft

Status: draft for the owner. Nothing has been submitted. Items marked **[OWNER CONFIRM]** are facts I cannot establish and must be filled in or confirmed by the owner. Do not publish a claim that is not supported by `docs/submission/*` evidence or by something the owner verifies.

## Title and tagline

**Fault Line**
*See the factory behind the label.*

## Short description (about 280 characters)

Fault Line is a local workbench that connects medicine products, labelers, regulatory label versions and physical manufacturing sites in an embedded Relate graph, so an analyst can see which labelers declare the same factory and inspect the evidence behind each connection.

## Problem

A medicine label names a labeler. It does not make the physical manufacturing network obvious. Two companies' products can declare the same manufacturing site, so a disruption at that site reaches both, but that fact is spread across thousands of separate regulatory label documents, each with several versions. For a supply-assurance or supply-chain resilience analyst, finding it by hand means reading labels one at a time.

## Intended user

Pharmaceutical supply-assurance and supply-chain resilience analysts (hospital pharmacy, health-system supply chain, regulators and policy analysts could also use it). **[OWNER CONFIRM]** No independent reviewer has tried the product yet; see "Validation status" below.

## Solution

Fault Line turns declared manufacturing evidence into a connected graph and lets the analyst follow it:

- **G1, the factory behind someone else's label.** Starting from the North Cove establishment in Marion, North Carolina (its current DECRS registrant is Baxter Healthcare Corporation), it finds the other labeler whose label versions declare that same site: **Fenwal, Inc.** The graph shows 4 evidence paths, 11 nodes and 13 edges, each in its stored direction, with every element inspectable.
- **G2, declared exposure.** 92 finished-product NDCs declare North Cove as a manufacturing site at the 2024-09-25 snapshot: 35 declare no other site, 56 declare another site, 1 is mixed across label versions.
- **G3, site-exclusion scenario.** The same population as a declared-network scenario, with the six things the data cannot say shown as `UNKNOWN`.
- **G4, what changed since the snapshot.** 42 label sets that declared the site at the snapshot are compared with their current versions; 5 no longer declare it. The data does not show why.

The investigations are fixed query sequences. They need no API key and use no language model.

## How Relate is used

Relate is the engine and the evidence store, not a layer behind a UI.

- **Embedded, persistent, single file.** Fault Line runs Relate 1.5.0 through the `@relate/relate` Node package inside the server process. The graph is one committed file, `data/faultline.rl` (SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, 2,969,600 bytes, 47,283 nodes, 83,085 relationships). The server opens it read-only and refuses to start if the hash or graph fingerprint differs. This mode needs no database server, so a judge can clone, build, run and inspect the exact graph used.
- **Relationships are the answer.** The Fenwal discovery is one traversal over stored relationships. A label version points to its labeler and, separately, to its declaration; the declaration points to the establishment, which points to its current registrant:

  `(LabelVersion)-[:LABELED_BY]->(Organization)`, `(LabelVersion)-[:DECLARES]->(Declaration)`, `(Declaration)-[:AT]->(Establishment)`, `(Establishment)-[:REGISTERED_BY]->(Organization)`, plus `(Declaration)-[:FOR]->(Product)` for products, `(Event)-[:AFFECTED]->(Establishment)`, and `HAS_VERSION` / `NEXT_VERSION` for label history. The graph has Organization 868, Establishment 554, SPLDocument 2,901, LabelVersion 3,101, Product 7,216, Package 19,077, Ingredient 1,573, Declaration 11,911, Event 3 and Shortage 79 nodes.
- **Time-aware.** The snapshot flag on label versions selects the version in force on 2024-09-25. G4 compares those with the current ones.
- **Inspectable.** The UI draws only the elements a Relate query returned, with arrows in the stored direction. Selecting a node or arrow shows its stored properties. A judge can reproduce the headline relationships with read-only Cypher against the packaged file, with the Relate CLI (`relate --database data/faultline.rl --read-only …`) or from Node. The README contains three tested queries.
- **Honest comparison.** In an earlier internal benchmark of 13 questions (notes are outside the repository), SQL scored 13/13 and Relate 13/13, full-SPL retrieval 6/13 and plain label text search 2/13. We do not claim Relate is more accurate than SQL. Its value here is connected context: one traversal returns the path and its evidence, which an analyst can see and challenge.

## Technical architecture

| Layer | Detail |
|---|---|
| Store | Relate 1.5.0, embedded, single persistent file opened read-only |
| Server | Node.js 22.12+, TypeScript, Hono API with Server-Sent Events, fixed read-only Cypher templates (no raw Cypher from users), 5 s statement timeout, binds `127.0.0.1` |
| Evidence | A registry of every tool call. The counts, rows and graph elements the app displays are built from the returned Relate rows, each tied to a call, row and field. Explanatory notes, the six limitations and the graph legend are fixed application text, not query results. |
| Web | React 19 and Vite, `@xyflow/react` for the graph |
| Tests | 377 unit tests, 109 Playwright tests including a clean-clone test that runs `npm ci`, `npm run build`, `npm start`, checks the page, its assets, the store hash and G1 to G4 |
| Optional | An AI analyst mode (see "AI tools") and a read-only MCP attachment to the store |

## Try it

```sh
git clone https://github.com/girishdigge/fault-line.git
cd fault-line
npm ci
npm run build
npm start
```

Open `http://127.0.0.1:5174`. Requires Node.js 22.12 or later. No API key is needed. Choose G1, then G2 to G4. Details: README.

**Paid services.** The default path uses none. Only the optional AI analyst mode calls a paid service: it uses OpenAI (model `gpt-6-luna`) and reads `OPENAI_API_KEY` from the server's process environment. To try it, run `cp .env.example .env`, put your key in `.env`, and start with `node --env-file=.env --import ./scripts/register-ts.mjs server/index.ts` (`npm start` alone does not read `.env`). It is not needed for any demonstration step and has not been validated live (see below). The header's "AI available" means only that a key was detected, not that the provider accepted it.

## Evidence and results

- G1: Fenwal, Inc. (DUNS 794519020), 4 label versions, 3 products (`0942-0641`, `0942-9504`, `0942-9505`), connected to North Cove (DUNS 059140764) by declared manufacturing evidence. The site's current registrant is Baxter Healthcare Corporation (DUNS 005083209).
- G2 and G3: 92 products, 35 / 56 / 1; 57 with at least one other declared site; 95 product-version rows.
- G4: 42 compared, 5 no longer declare North Cove in their current version.
- Reproducibility: the clean-clone test C-01 to C-12 passes on the working tree. Re-run it against the public repository after you push, and edit this line to match the result.
- Provenance: the displayed counts, rows and graph elements come from Relate query results. The closure, snapshot and source facts are properties stored in the graph that were sourced from outside (Baxter, AHA, CDC); Relate stores them but does not verify them.
- Dates: closure announced 2024-09-29; label snapshot 2024-09-25; publication and effective dates are kept separate.

## Limitations and honest disclosures

- Fault Line reports what labels and registrations **declare** (evidence level L1) and shows concentration and public signals (L2). It does **not** establish actual operational supply resilience (L3).
- It does not establish ownership, capacity, inventory, upstream or raw-material supply, replacement lead time, production substitution or clinical substitutability. These show as `UNKNOWN` in the app.
- "Another declared site" means a label declares it. It does not mean that site could take over production.
- The Fenwal connection is a declaration on a label. It is not an ownership, contract or commercial relationship with Baxter. The registrant is a current registration, not an owner.
- Shortage records in the store are dated public signals, not causal evidence; most predate the closure.
- Single user, loopback only, one investigation at a time. A prototype, not a production service.
- Graph text is small at standard laptop sizes; the zoom control and the wider pane help.

## Validation status

Independent reviewer validation is **pending**. The protocol, task sheet and feedback form are prepared (`docs/submission/stage7-reviewer-*.md`), but no external person has used the product. No reviewer feedback exists, and none should be quoted. **[OWNER CONFIRM]** If sessions are run before submission, summarise them here from the actual records; otherwise keep this paragraph.

## AI tools used (disclosure)

Draft; the owner must confirm each item.

- **ChatGPT (OpenAI GPT-6), owner-stated.** Used for product and technical planning, architecture discussion, review of implementation transcripts and decisions, drafting Kiro prompts, and preparing the demo script and submission documents. It did not run commands in the owner's environment or edit the repository directly.
- **Kiro (IDE and workflow agents).** Carried out the implementation work in the repository: research, code, tests, reviews and audits. **[OWNER CONFIRM]** which model(s) Kiro used for the development sessions (do not assume the Stage 5C model applied throughout). **[OWNER CONFIRM]** the approximate share of application code and tests written by AI agents. **[OWNER CONFIRM]** that no other AI assistant was used.
- **Historical Stage 5C experiment (not a feature).** Before the application, a Kiro agent answered 12 blind questions over a read-only Relate MCP connection to an earlier research store: 10 correct, 2 appropriate abstentions, 0 incorrect, all with one model and harness. It informed the design. It is not part of the submitted application and is not a live test of it.
- **Current application.** Guided mode G1 to G4 is deterministic. No language model produces any number, path or citation in it.
- **Optional AI analyst mode.** The code contains a bounded loop with `gpt-6-luna` (OpenAI Responses API) over five read-only tools, with a validator that only downgrades claims. It is tested offline with recorded fixtures and an injected network function. **It has not been validated against the live provider, and "AI available" shows only that a key was detected. It is not used in the demo.** The recorded fixtures used in tests are not live model testing.
- **Model choice (ADR-014).** `gpt-6-luna` did not qualify under the project's own evaluation (ADR-005): in Plan B it scored 0/4 in Phase A. The owner chose it anyway as a human override. That is a product decision, not a benchmark result.
- **Third-party.** Public regulatory data (label declarations and establishment registrations); libraries listed in `package.json`. **[OWNER CONFIRM]** licence review of any bundled font, icon or asset.

## Data sources and method

Public regulatory label declarations and establishment registrations (DailyMed SPL labels and the FDA DECRS registrations referenced in the store), with a label snapshot rule "highest version published on or before 2024-09-25". Closure facts come from the Baxter announcement of 2024-09-29 as reported by the AHA, and CDC HAN 00518, as recorded in the store's event. See `docs/provenance.md`, `docs/evidence-model.md` and `docs/limitations.md`. **[OWNER CONFIRM]** the exact public source names and URLs you want to cite.

## Team and contribution

| Field | Entry |
|---|---|
| Team name | **[OWNER CONFIRM]** |
| Members (1 to 4) | **[OWNER CONFIRM]** |
| Who built what | **[OWNER CONFIRM]** |
| Contest-window statement | Repository created and first commit 2026-12-06, after the 2026-11-11 start. **[OWNER CONFIRM]** that no earlier project code was reused; the research that preceded it (from 2026-12-01) should be described as such. |
| Contact and licence | Apache-2.0 repository; **[OWNER CONFIRM]** contact |

## Links

| Item | Value |
|---|---|
| Repository | https://github.com/girishdigge/fault-line (public, Apache-2.0, topics `relate`, `relate-neo4j-hackathon`) |
| Demo video (≤ 2:00) | **[OWNER: not yet recorded]** |
| Working demo link | Not applicable (local workbench) |
