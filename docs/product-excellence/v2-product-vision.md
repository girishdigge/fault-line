# Fault Line V2: product vision

**FAULT LINE V2: Pharmaceutical Manufacturing Network Intelligence.** *See the factory behind the label.*

Fault Line connects medicine products, labelers, regulatory label versions and physical manufacturing establishments. It reveals shared-site concentration and helps analysts inspect the evidence behind potential manufacturing-dependency exposure.

## Who it is for: hypotheses, not validated
We assume three audiences. None of these profiles has been validated, and they remain hypotheses until practitioner sessions actually take place (Q-01):
- supply-assurance analysts at health systems, GPOs and manufacturers;
- manufacturing-network researchers;
- procurement and resilience analysts.

The profiles and jobs-to-be-done are in the workspace research archive (`research/fault-line-v2/02-user-workflow-research.md`). No interviews or user sessions have been run.

## What the data covers
| Aspect | Coverage |
|---|---|
| Store | One immutable packaged store, `data/faultline.rl`: 47,283 nodes and 83,085 relationships, built from a DailyMed SPL scan (Stage 5B scope, not every label) |
| Registration | Joined to DECRS as of 2026-12-04, by DUNS. 408 of 554 establishments have a current registration record; 146 are not in current DECRS |
| Label history | 2,901 label documents. 200 of them have two stored versions; none has more. DailyMed may hold versions that the store does not |
| As-of snapshot | The 2024-09-25 snapshot covers the North Cove scan scope only |
| Shortages and events | 79 shortage records and 3 dated event records |
| Not covered | Production, capacity, inventory, ownership and supply availability are not in the data at all |

## The experience
**Investigate → Discover → Explore → Verify → Compare → Assess → Communicate.**
1. **Investigate.** Type an identifier or a name (DUNS, FEI, NDC, set ID, labeler, product, establishment, event), or pick a named investigation (Guided G1–G4).
2. **Discover.** The graph opens on that entity with at most 24 neighbouring elements. Large sets are **grouped**: for example, "165 manufacture declarations · Baxter Healthcare Corporation" appears instead of 165 identical cards. Fenwal, Inc.'s 5 declarations are drawn individually.
3. **Explore.** Expand groups page by page within a visible budget. Hide and collapse branches, change filters and layouts, and step Back and Forward.
4. **Verify.** Inspect any node or relationship: its stored properties, stored direction, fixed meaning, fixed statements, version scope, and the exact query that brought it into view. A path between two entities is labelled by kind and treated as a derived result.
5. **Compare.** Compare two stored versions of a label, with published and effective dates kept apart. For North Cove, compare the as-of 2024-09-25 snapshot with current. Comparisons cover only what is stored.
6. **Assess.** Read declared-site concentration across current label versions, as counts with their grain stated. Views include ranked sites with named registrant states, a labeler × site matrix, shared sites between two labelers, products declaring more than one site, and CSV export.
7. **Communicate.** Collect evidence into a local investigation (V2.4). If the owner approves the brief (V2.5), export a print-ready report. The report separates direct facts, derived results (paths, aggregates, comparisons), external-source facts, interpretations, unknowns and data limitations.

## What Fault Line will not do
- Predict shortages.
- Score risk.
- Claim production, capacity, inventory, ownership, independent supply or clinical substitutability.
- Treat a missing registration as "no registrant".
- Present a partial graph or a two-version comparison as complete history.
- Change the packaged store.

## Signature qualities
- **Graph-first, readable at the target viewports.** Grouping, level of detail and focus replace shrinking text.
- **Evidence you can follow.** Every count leads to its declarations, and every element to its query and time basis.
- **Explicit limits.** Unknowns, partial views and coverage limits are always visible.

## Where the plan lives
- Repository-canonical specs: `.kiro/specs/fault-line-v2/` and its five child spec folders, all in this repository.
- `v2-acceptance-strategy.md`
- `v2-decision-log.md`
- `v2-spec-correction-report.md`
