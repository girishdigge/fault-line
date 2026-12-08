# Fault Line

*See the factory behind the label.*

Fault Line connects medicine products, labelers, regulatory label versions and physical manufacturing establishments, revealing shared-site concentration and helping analysts inspect the evidence behind potential manufacturing dependency exposure.

> Status: early development. This README is a skeleton; full documentation arrives with the later tasks.

## Requirements

- Node.js 22.12 or later (Vite 8 and ESLint 10 need at least 22.12/22.13 on the 22 line).
- No OpenAI key is needed for Guided mode or for the test suite.

## Repository layout

| Path | Contents |
|---|---|
| `shared/` | Zod schemas and TypeScript types shared by server and web |
| `server/` | Hono API, read-only Relate store access, tools, agent loop |
| `web/` | React 19 + Vite 8 workbench UI |
| `tests/` | Vitest suites (`*.test.ts`) and Playwright specs (`*.spec.ts`) |

## Scripts

```sh
npm ci            # install pinned dependencies
npm test          # Vitest, offline, no key
npm run test:e2e  # Playwright
npm run lint      # ESLint (flat config: eslint.config.js)
npm run typecheck # TypeScript, no emit
```

## Configuration

Copy `.env.example` to `.env` (git-ignored) and set `OPENAI_API_KEY` only if you want AI mode. Never commit `.env`.

## License

Apache-2.0. See `LICENSE`.
