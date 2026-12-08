# Packaged store: `data/faultline.rl`

| Field | Value |
| --- | --- |
| source | `research/stage6-revision-2-planning-closeout-2026-12-06/_data/faultline-candidate.rl` |
| source_sha256 | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| packaged_sha256 | `cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c` |
| size_bytes | 2,969,600 |
| Relate version | 1.5.0 (`@relate/relate` 1.5.0) |
| nodes | 47,283 |
| relationships | 83,085 |
| migration | 001 (`data/migrations/001-event-dates.cypher`) |

The packaged file is a byte-for-byte copy of the verified candidate (no rebuild, no Git LFS).
The candidate is the canonical Stage 5B store (SHA-256 `cc4693b2ba537bcf0103040053a401099cf83404a856914d0c7084c71cf50410`) plus migration 001, applied on a scratch copy and cloned to a clean `.rl`.
A rebuild is not byte-identical, so the verified file is copied instead.

## Contents

Node labels: Declaration 11,911; Establishment 554; Event 3; Ingredient 1,573; LabelVersion 3,101; Organization 868; Package 19,077; Product 7,216; SPLDocument 2,901; Shortage 79.

Relationship types: AFFECTED 3; AT 11,911; CONTAINS 11,901; DECLARES 11,911; FOR 11,585; FOR_PACKAGE 79; HAS_PACKAGE 21,065; HAS_VERSION 3,101; LABELED_BY 3,093; LISTS 7,828; NEXT_VERSION 200; REGISTERED_BY 408.

## Migration 001

Additive. Sets sourced date context on the event `E-HELENE-2024` (`impact_period`, `closure_announced`, `snapshot_cutoff`, `snapshot_rule`, `date_note` and related source fields). It changes no existing property, node or relationship. The Cypher is in `data/migrations/001-event-dates.cypher`; it is documentation, and the store already contains its effect. Never run it against the packaged store.

## Verification

```
node scripts/verify-store.mjs
```

Computes the SHA-256, compares it with the expected hash, opens the store read-only, and prints the hash and node/relationship counts. Exits non-zero on any mismatch. The store is always opened read-only and its hash must not change.
