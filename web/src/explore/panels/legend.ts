// Legend model (DS-R7.5): built only from the visible graph. Stored relationship types and presentation connectors are separate lists.
import { ENTITY_LABELS, RELATIONSHIP_TYPES, type EntityLabel, type ExploreEdge, type ExploreNode, type RelationshipType } from "../../../../shared/explore.js";
import { edgeCategory, type EdgeCategory } from "../visual.js";
/** `type` is null for the mixed remainder of an expansion: stored relationships of all types and both directions. */
export interface ConnectorInput { type: RelationshipType | null; count: number }
export interface LegendModel {
  nodeTypes: { label: EntityLabel; count: number }[];
  /** Stored relationship types present among the visible edges. */
  stored: { type: RelationshipType; category: EdgeCategory; count: number }[];
  /**
   * Presentation connectors, never counted as stored relationships. Typed connectors come first in relationship order, the mixed entry (type null) last.
   * `connectors` is how many connectors the row stands for; `count` is the sum of their counts. A mixed count is `totalMatching`: it includes relationships already drawn,
   * and two expanded nodes can share a relationship, so a mixed sum is only meaningful for one connector.
   */
  connectors: { type: RelationshipType | null; count: number; connectors: number }[];
}
export function buildLegend(input: { nodes: readonly ExploreNode[]; edges: readonly ExploreEdge[]; connectors?: readonly ConnectorInput[] }): LegendModel {
  const nc = new Map<EntityLabel, number>(), ec = new Map<RelationshipType, number>(), cc = new Map<RelationshipType | null, { count: number; connectors: number }>();
  for (const n of input.nodes) nc.set(n.label, (nc.get(n.label) ?? 0) + 1);
  for (const e of input.edges) ec.set(e.type, (ec.get(e.type) ?? 0) + 1);
  for (const c of input.connectors ?? []) { const p = cc.get(c.type); cc.set(c.type, { count: (p?.count ?? 0) + c.count, connectors: (p?.connectors ?? 0) + 1 }); }
  return {
    nodeTypes: ENTITY_LABELS.filter((l) => nc.has(l)).map((label) => ({ label, count: nc.get(label) ?? 0 })),
    stored: RELATIONSHIP_TYPES.filter((t) => ec.has(t)).map((type) => ({ type, category: edgeCategory(type), count: ec.get(type) ?? 0 })),
    connectors: [
      ...RELATIONSHIP_TYPES.filter((t) => cc.has(t)).map((type) => ({ type, ...cc.get(type)! })),
      ...(cc.has(null) ? [{ type: null, ...cc.get(null)! }] : []),
    ],
  };
}
