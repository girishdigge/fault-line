# Fault Line V2: product vision

**FAULT LINE V2: Pharmaceutical Manufacturing Network Intelligence.** *See the factory behind the label.*

Fault Line connects medicine products, labelers, regulatory label versions and physical manufacturing establishments, revealing shared-site concentration and helping analysts inspect the evidence behind potential manufacturing dependency exposure.

## Who it is for (hypotheses, not yet validated)
- Supply-assurance analysts (health systems, GPOs, manufacturers).
- Manufacturing-network researchers.
- Procurement and resilience analysts.

Profiles and jobs-to-be-done are in the research workspace (`research/fault-line-v2/02-user-workflow-research.md`). No interviews have been run yet.

## The experience
**Investigate → Discover → Explore → Verify → Compare → Assess → Communicate.**
1. **Investigate:** the analyst types an identifier or name (DUNS, FEI, NDC, set ID, labeler, product, establishment, event) or picks a named investigation (Guided G1–G4).
2. **Discover:** the graph opens on that entity with its neighbourhood **grouped**. For example, "165 manufacture declarations · Baxter Healthcare Corporation" and "5 manufacture declarations · Fenwal, Inc." appear instead of 876 identical cards.
3. **Explore:** groups are expanded page by page within a visible budget. Branches can be hidden and collapsed, filters and layouts changed, and Back and Forward move through every step.
4. **Verify:** any node or relationship can be inspected for its stored properties, stored direction, fixed meaning, caveats and the exact query that brought it into view. Paths between two entities are labelled by kind (manufacturing-declaration, declaration, labeling, registration, regulatory event, general connectivity).
5. **Compare:** two stored label versions can be compared, with published and effective dates kept apart. For North Cove, the as-of 2024-09-25 snapshot can be compared with current.
6. **Assess:** declared-site concentration is read in counts whose grain and snapshot are stated: ranked sites, a labeler × site matrix, shared sites between two labelers, and products declaring more than one site.
7. **Communicate:** evidence is collected into a local investigation and, once enabled, exported as a print-ready brief that separates direct facts, derived aggregates, external-source facts, interpretations, unknowns and data limitations.

## What Fault Line will not do
Predict shortages. Score risk. Claim production, capacity, inventory, ownership, independent supply or clinical substitutability. Present a partial graph as complete. Change the packaged store.

## Signature qualities
- **Graph-first, readable at the target viewports.** Grouping, level of detail and focus replace shrinking text.
- **Evidence you can follow.** Every count can be followed down to the declarations behind it, and every element to its query.
- **Explicit limits.** Unknowns and partial views are always visible.

Programme and acceptance: `.kiro/specs/fault-line-v2/` (workspace root), `v2-acceptance-strategy.md`, `v2-decision-log.md`.
