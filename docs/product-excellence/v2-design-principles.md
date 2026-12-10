# Fault Line V2: design principles

These principles decide trade-offs that the specs do not settle. When two principles conflict, the earlier one wins.

1. **Evidence over impression.** Everything on screen comes from the packaged store through a fixed query, or is labelled as a presentation aid. Presentation aids are groups, connectors, bars and layout. Nothing is decorative data.
2. **Stored facts and computed results are different kinds of evidence.** A stored node or relationship is a **Direct graph fact**. A path, count, ranking or version comparison is computed from stored facts, and is a **Derived graph result**. The subtypes are path, aggregate and comparison. A derived result is never called a direct fact, even when every element in it is stored. Shortage and Event records are **External-source facts**. Analyst text is Interpretation, Unknown or Data limitation. There are six categories, and only six.
3. **Say where the evidence ends.** State the following in place, with counts:
   - partial graphs;
   - deferred groups;
   - truncated lists;
   - missing properties;
   - history that is not stored;
   - absent paths;
   - registration that is not in DECRS or is unresolved.
   
   "Not found" never means "does not exist".
4. **Every result states its time basis.** Each result says which label versions it covers: all stored, current, the North Cove as-of snapshot, or a named version pair. Registration is always the current DECRS 2026-12-04 basis, and is stated separately.
5. **One meaning, one sentence.** Fixed statements are defined once and referenced by name. They are never paraphrased. Banned words are enforced by a test whose allowlist matches exact strings only.
6. **Direction is data.** Edges are drawn and described in their stored direction. Paths say whether each step was walked forward or backward.
7. **Counts carry their grain.** Every number states what it counts and its scope: product NDCs, label-version rows, declarations, labelers. Counts are never fused into a score. Group and connector counts are never evidence counts.
8. **Readable or not drawn.** No graph text below 9 px on screen. When too much is visible, group, focus, defer or reduce the level of detail. Never shrink text.
9. **Small, stable, predictable.** Neighbourhoods are bounded, with a first ring of at most 24 elements. Layouts are deterministic. Budget is reserved before anything is added, and existing nodes never move. Selection never triggers layout.
10. **Every step is reversible.** Back and Forward cover graph actions, filters and layouts. Switching views keeps state.
11. **Keyboard and colour-independent by default.** Icons, labels and stroke patterns carry meaning. Every action has a keyboard path, and the List view is an alternative to the canvas.
12. **Quiet, dark and precise.** One theme across Guided and V2. Graphite surfaces, one teal accent for active evidence, amber for caution, and red only for errors. Motion is short and purposeful, and disabled under reduced motion.
13. **The browser never holds the database.** Traversal runs server-side. Contracts are GET-only and typed. The client never sends Cypher. Loopback by default.
14. **Measure before choosing, and add nothing without approval.** Library, budget and layout decisions cite measurements and are re-measured at each gate. No dependency is added without explicit owner approval.
