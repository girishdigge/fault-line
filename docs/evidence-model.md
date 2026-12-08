# Evidence model

Every statement in a result is tied to a row the store returned in this investigation.

## Registry

Each tool call is recorded with its arguments, rows and any error. A citation names a call, a row and a field. The validator resolves it against the registry.

## FindingV2

The model submits `headline`, `summary`, `answer_scope`, `answerability`, `claims`, `highlights`, `fact_refs`, `limitations` and `caveats`. Each claim has a kind, an evidence status and citations.

## Validation (downgrade only)

- A citation that does not resolve fails the claim.
- Every identifier in a claim or headline (NDC, DUNS, FEI, set id, event id) must appear in a cited row or in the call's own query argument.
- Every number must be supported by a cited cell or a computed fact.
- A failing claim becomes UNKNOWN with reasons. A failing highlight is dropped. A failing headline is replaced by "Finding needs review".
- The validator never rewrites text, strengthens a claim or adds an edge.

## Guardrails

- Operational availability and substitution can only be UNKNOWN or NOT_ESTABLISHED.
- Ownership, capacity, inventory, upstream supply, lead time and clinical alternatives are fixed as UNKNOWN with the evidence that would be needed.
- Statuses the graph cannot support are refused. Text that asserts an unsupported dimension is downgraded, and a Fenwal-Baxter relationship claim is downgraded because the graph holds a current registration, not ownership.

## Evidence statuses

DECLARED (a label declares it), REGISTERED_CURRENTLY, EVENT_REPORTED and SHORTAGE_REPORTED (a dated public signal, not causation), and UNKNOWN.

## Graph

Edges drawn in the UI come from a deterministic evidence-path query on the relationship types `LABELED_BY`, `DECLARES`, `AT`, `FOR`, `REGISTERED_BY`, `AFFECTED` and `HAS_VERSION`. The model never supplies graph elements.
