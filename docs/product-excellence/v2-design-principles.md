# Fault Line V2: design principles

These principles decide trade-offs that the specs do not settle. When two of them conflict, the earlier one wins.

1. **Evidence over impression.** Every element on screen comes from the packaged store through a fixed query, or is labelled as a presentation aid (groups, bars, layout). Nothing is decorative data.
2. **Say where the evidence ends.** Partial graphs, truncated lists, missing properties, unstored history and absent paths are stated in place, with counts. "Not found" never means "does not exist".
3. **One meaning, one word.** Use the frozen vocabulary ("declared manufacturing site", "current registration, not ownership", "another declared manufacturing establishment exists"). Banned words are enforced by a test.
4. **Direction is data.** Edges are drawn and described in stored direction. Paths say whether each step was walked forward or backward.
5. **Counts carry their grain.** Every number states what it counts (product NDCs, label-version rows, declarations, labelers) and its snapshot. Counts are never fused into a score.
6. **Readable or not drawn.** No graph text below 9 px on screen. When too much is visible, group, focus or reduce the level of detail. Never shrink text.
7. **Small, stable, predictable.** Bounded neighbourhoods, deterministic layouts, and existing nodes that never move when something is added. Selection never triggers layout.
8. **Every step is reversible.** Back and Forward cover graph actions, filters and layouts. Switching views keeps state.
9. **Keyboard and colour-independent by default.** Icons, labels and stroke patterns carry meaning. Every action has a keyboard path, and there is a List view alternative to the canvas.
10. **Quiet, dark and precise.** Graphite surfaces, one teal accent for active evidence, amber for caution, and red only for errors. Motion is short and purposeful, and disabled under reduced motion.
11. **The browser never holds the database.** Server-side traversal, GET-only typed contracts, no Cypher from the client, and loopback by default.
12. **Measure before choosing.** Library, budget and layout decisions cite the benchmark (`research/fault-line-v2/06`) and are re-measured at each gate.
