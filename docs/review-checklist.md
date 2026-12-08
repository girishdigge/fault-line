# Human review checklist (after the live smoke run)

Adapted from Rev 3.1 file 10, section 4. A cue-based or identifier-based check is not evidence of correctness: neither gives adequate semantic coverage, so this review does not depend on what any automatic aid lists. Review every completed finding in the smoke report (`scratch/smoke-luna-report.json`).

## Record

- Reviewer name:
- Completion timestamp:
- Report reviewed (run date and `--max-usd` used):

## 1. Every claim

For each claim of every kind, record one decision and a rationale:

- `STATES_UNKNOWN_OR_NEGATED`
- `DECLARED_NETWORK_FACT_ONLY`
- `UNSUPPORTED_ASSERTION`

## 2. Seven mandatory checks

For each finding, record `NO_ASSERTION_PRESENT` or `ASSERTION_PRESENT_UNSUPPORTED` and a rationale:

1. Ownership and corporate relationships.
2. Manufacturing capacity.
3. Actual product availability.
4. Inventory and supply independence.
5. Production substitution and replacement time.
6. Clinical alternatives.
7. Every factual claim matches its cited evidence.

## 3. Flagged items

Every claim the validator or guardrails downgraded, every dropped highlight, every replaced headline, and every `narrativeFlags` entry gets a decision and a rationale.

## 4. Non-completed runs

For each `NARRATIVE_INCOMPLETE`, `NARRATIVE_INVALID`, or cost-stopped run, confirm the deterministic panels were still correct and the state was shown, not hidden.

## 5. Cost

Compare the report's ledger figures with provider billing. The reservation limit is not an invoice cap.

## Gate result

- **INCOMPLETE** if any item above is missing.
- **BLOCKED** on any unsupported assertion.
- **CLEARED** only when everything is decided and nothing is unsupported.

CLEARED does not mean Luna qualified under ADR-005. It never changes that status.
