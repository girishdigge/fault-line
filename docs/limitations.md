# Limitations

## Model status (ADR-014)

AI mode uses `gpt-6-luna` through a **human override (ADR-014)**. **Luna did not qualify under ADR-005.** In the Plan B run it scored 0/4 in Phase A: R1 failed on structure, and B07, C10 and C11 were truncated at 1,500 output tokens. No model qualified. The project owner chose Luna regardless. This is a product decision, not a benchmark result, and Luna is not "qualified".

Luna has not been run against the production response contract yet. Its first live run needs separate authorization and a spend limit, and its output needs human review (`docs/review-checklist.md`).

## What the data cannot say

The graph holds declared labels, registrations and dated reports. It does not establish ownership or corporate relationships, manufacturing capacity, actual availability, inventory, upstream supply, replacement time, or clinical alternatives. These always appear as UNKNOWN.

"Another declared manufacturing establishment" means a label declares it. It does not mean that site can take over production.

## Narrative risks

- A narrative can end `NARRATIVE_INCOMPLETE` or `NARRATIVE_INVALID`. The deterministic panels are still shown.
- The validator checks citations, identifiers and numbers. It does not check meaning. A claim can pass it and still be wrong or over-stated, so a human reviews live findings.

## Cost

The per-investigation ceiling and the smoke test's `--max-usd` are **application-level spend reservation limits, not invoice caps**. They refuse dispatch inside this application. They do not cap provider billing, and a request that times out may still be billed. The bound for 8 attempts is $0.104704. For four investigations it is 4 x $0.104704 = $0.418816.

## Scope

Loopback-only, single user, one active investigation at a time. Not a production service.
