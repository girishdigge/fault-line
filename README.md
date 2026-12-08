# Fault Line

*See the factory behind the label.*

Fault Line connects medicine products, labelers, regulatory label versions and physical manufacturing establishments. It shows shared-site concentration and lets an analyst inspect the evidence behind a potential manufacturing dependency. It is a local workbench over a committed, read-only embedded Relate store (`data/faultline.rl`, 47,283 nodes, 83,085 relationships).

It reports what labels and registrations **declare**. It does not know capacity, inventory, availability, ownership or clinical substitutability, and it says so. See [docs/limitations.md](docs/limitations.md).

## Requirements

- Node.js 22.12 or later.
- No OpenAI key is needed for Guided mode, for `npm test`, or for the offline replays.

## Quick start

```sh
npm ci
npm start        # serves the workbench on 127.0.0.1:5174
npm test         # Vitest, offline, no key, no network
npm run lint
npm run typecheck
npm run test:e2e # Playwright, offline replays
```

Copy `.env.example` to `.env` (git-ignored) and set `OPENAI_API_KEY` only if you want AI mode. Never commit `.env`.

## Modes

- **Guided** (G1 to G4): fixed query sequences, no model, no key.
- **AI analyst**: a bounded loop with `gpt-6-luna` (OpenAI Responses API) that calls five read-only graph tools and submits a structured finding. The server validates every citation and identifier against the tool results and only ever downgrades a claim to UNKNOWN. A truncated or invalid narrative ends in a visible state (`NARRATIVE_INCOMPLETE`, `NARRATIVE_INVALID`) and the deterministic panels are still shown.

## Model decision (ADR-014)

AI mode uses `gpt-6-luna` only, with no fallback and no model switching. This is a **human override (ADR-014)**. **Luna did not qualify under ADR-005**: in the Plan B evaluation it scored 0/4 in Phase A (one structural failure, three truncated outputs), and no model qualified. The project owner selected it anyway. That is a product decision, not a benchmark result, and Luna must not be described as "qualified". The recorded failures are handled by product architecture (completeness gate, validator, guardrails) and tests, not by re-scoring. Details: [docs/limitations.md](docs/limitations.md).

## Cost control

Each investigation has a **spend reservation ceiling** (default $0.12, `FAULTLINE_MAX_USD_PER_INVESTIGATION`). Before every dispatch the app reserves the worst-case price of that request and refuses to dispatch if the total would exceed the ceiling. The conservative bound for 8 attempts is $0.104704.

**The ceiling is an application-level reservation limit. It is not an invoice cap.** It does not limit what the provider bills, and it cannot see requests whose outcome is unknown. Check provider billing separately.

## Live smoke test (needs separate authorization)

`scripts/smoke-luna.mjs` runs R1, B07, C10 and C11 once each through the production loop and writes a JSON report (narrative state, validator outcome per claim, ledger figures, per-request usage; never the key). It makes real, billable requests, so it refuses to start unless:

- `--confirm-live` is given;
- `--max-usd` is given (no default; proposed `0.50`, which needs separate user authorization) and is at least `0.418816` (4 x $0.104704, the bound for four investigations);
- `OPENAI_API_KEY` is set.

The four runs share one ledger, and no dispatch is made that would exceed `--max-usd`.

```sh
OPENAI_API_KEY=... node --import ./scripts/register-ts.mjs scripts/smoke-luna.mjs --confirm-live --max-usd 0.50
```

Review each finding afterwards with [docs/review-checklist.md](docs/review-checklist.md). Tests exercise the script only with recorded fixtures and an injected `fetch`.

## Optional: read-only MCP access to the store

The same store can be opened by an MCP-capable agent, read-only:

```sh
relate serve --mcp stdio --read-only --database data/faultline.rl
```

Copy `.kiro/settings/mcp.json.example` to `.kiro/settings/mcp.json` (git-ignored) to register it. This is separate from the workbench and is not needed to run it.

## Repository layout

| Path | Contents |
|---|---|
| `shared/` | Zod schemas and TypeScript types shared by server and web |
| `server/` | Hono API, read-only Relate store access, tools, agent loop, validators |
| `web/` | React 19 + Vite 8 workbench UI |
| `scripts/` | Store verification, TypeScript loader, live smoke test |
| `docs/` | Architecture, evidence model, provenance, limitations, review checklist |
| `tests/` | Vitest suites (`*.test.ts`) and Playwright specs (`*.spec.ts`) |

## Documentation

- [Architecture](docs/architecture.md)
- [Evidence model](docs/evidence-model.md)
- [Provenance](docs/provenance.md)
- [Limitations](docs/limitations.md)
- [Review checklist](docs/review-checklist.md)

## License

Apache-2.0. See `LICENSE`.
