// Drawn groups and their presentation connectors (DS-R7.4). Pure: no React, so tests can import it.
// A connector is derived from a group on every render. It is never stored in GraphModel.edges, never an ExploreEdge,
// never sent to an API and never part of a path result or an export.
import type { RelationshipType } from "../../../../shared/explore.js";
import type { SummaryBucket } from "../../../../shared/explore/neighbourhood.js";
import { isMixedGroup, type GroupRecord } from "../state/model.js";
import { NODE_H, NODE_W, type Pos } from "../layout.js";
/** Prefix of every connector edge id, so an id cannot equal a stored relationship key (`r<id>`). */
export const CONNECTOR_PREFIX = "connector:";
export const connectorId = (groupKey: string): string => `${CONNECTOR_PREFIX}${groupKey}`;
export interface GroupItem {
  key: string; parent: string; bucket: SummaryBucket; loaded: number; position: Pos;
  /**
   * `type` and `direction` are null for the mixed remainder of an expansion: the route returns every type and both directions in one page order,
   * so no single type or direction describes it and the count is the aggregate `totalMatching`.
   */
  connector: { id: string; source: string; target: string; type: RelationshipType | null; direction: "in" | "out" | null; count: number };
}
/**
 * `in`: the stored relationships run neighbour → parent, so the connector runs group → parent.
 * `out`: they run parent → neighbour, so the connector runs parent → group.
 */
export const connectorEnds = (direction: "in" | "out", parent: string, group: string): { source: string; target: string } =>
  direction === "in" ? { source: group, target: parent } : { source: parent, target: group };
/** Where a group with no stored position is drawn: beside its parent, so it is never stacked on the origin. */
const fallbackPosition = (parent: Pos | undefined): Pos => ({ x: (parent?.x ?? 0) + NODE_W + 80, y: (parent?.y ?? 0) + NODE_H + 40 });
/**
 * One item per group that `drawn` accepts and whose parent is in `visibleParents`. Deferred buckets are not in `groups`, so they never appear.
 * Order follows the group key, so ids and output are deterministic.
 */
export function groupItems(input: {
  groups: ReadonlyMap<string, GroupRecord>; positions: ReadonlyMap<string, Pos>;
  drawn: (g: GroupRecord) => boolean; visibleParents: ReadonlySet<string>;
}): GroupItem[] {
  const out: GroupItem[] = [];
  for (const [key, g] of [...input.groups].sort(([a], [b]) => a.localeCompare(b))) {
    if (!input.drawn(g) || !input.visibleParents.has(g.parent)) continue;
    const s = g.bucket.signature, mixed = isMixedGroup(g);
    out.push({
      key, parent: g.parent, bucket: g.bucket, loaded: g.loaded,
      position: input.positions.get(key) ?? fallbackPosition(input.positions.get(g.parent)),
      connector: { id: connectorId(key), ...connectorEnds(mixed ? "out" : s.direction, g.parent, key), type: mixed ? null : s.type, direction: mixed ? null : s.direction, count: g.bucket.count },
    });
  }
  return out;
}
