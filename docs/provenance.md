# Provenance

## Store

`data/faultline.rl` is a byte copy of the verified Stage 5B candidate with migration 001 applied. SHA-256 `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c`, 2,969,600 bytes, 47,283 nodes, 83,085 relationships. See `data/STORE.md`.

The server refuses to start if the hash or the graph fingerprint differs. Check it with `node scripts/verify-store.mjs`. The store is only ever opened read-only, so tests and the smoke test leave the hash unchanged.

## Decision records

Decisions live in the repository's research notes under `research/`: ADR-001 to ADR-013 (Stage 6 baseline), ADR-014 (Luna human override), ADR-015 (production contract and budgets).

## Model fixtures

`tests/fixtures/openai/luna-planb-{R1,B07,C10,C11}.json` replay the four recorded Plan B outputs (run `20261207T081536Z-a7bfca`). Reasoning items are removed and no key or auth material is present. Cache usage categories are synthesized as 0, because the original run recorded only input and output tokens.

## Data sources

Declared label data and registrations are public regulatory data. The graph records what those sources declare as of the dated snapshots in the store, and nothing else.
