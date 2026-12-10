// Visual budget accounting (NX-D§6.2). Counts only what is drawn: not hidden, not deferred.
//   visualNodes = stored nodes + groups      (limit 250, warning at 150)
//   visualEdges = stored relationships + connectors (limit 500); one connector per drawn group.
import type { ExploreEdge, ExploreNode } from "../../../../shared/explore.js";
export const NODE_LIMIT = 250;
export const NODE_WARNING = 150;
export const EDGE_LIMIT = 500;
/** The part of the model the budget reads. GraphModel satisfies this structurally. */
export interface BudgetView {
  nodes: ReadonlyMap<string, { node: ExploreNode }>;
  edges: ReadonlyMap<string, { edge: ExploreEdge }>;
  groups: ReadonlyMap<string, GroupLike>;
  hidden: ReadonlySet<string>;
}
export interface GroupLike { parent: string; bucket: { count: number }; nextOffset: number }
export interface BudgetCounts {
  storedNodes: number;
  groups: number;
  storedEdges: number;
  connectors: number;
  visualNodes: number;
  visualEdges: number;
}
export interface Additions { nodes: number; edges: number }
export interface Refusal {
  kind: "refusal";
  budget: "nodes" | "edges";
  current: number;
  projected: number;
  limit: number;
  options: readonly string[];
}
export const isRefusal = (x: unknown): x is Refusal => typeof x === "object" && x !== null && (x as { kind?: unknown }).kind === "refusal";
/** A group is drawn while the server still has rows we have not paged through and its parent is visible. */
export const groupDrawn = (m: BudgetView, g: GroupLike): boolean => !m.hidden.has(g.parent) && g.nextOffset < g.bucket.count;
export function count(m: BudgetView): BudgetCounts {
  let storedNodes = 0, storedEdges = 0, groups = 0;
  for (const k of m.nodes.keys()) if (!m.hidden.has(k)) storedNodes++;
  for (const { edge } of m.edges.values()) if (!m.hidden.has(edge.source) && !m.hidden.has(edge.target)) storedEdges++;
  for (const g of m.groups.values()) if (groupDrawn(m, g)) groups++;
  return { storedNodes, groups, storedEdges, connectors: groups, visualNodes: storedNodes + groups, visualEdges: storedEdges + groups };
}
export const OPTIONS: readonly string[] = ["Hide or collapse part of the graph", "Narrow the relationship filter", "Reset the graph"];
/** Allowed only if both projected totals stay within their limits. Returns null when allowed. */
export function reserve(m: BudgetView, add: Additions): Refusal | null {
  const c = count(m);
  if (c.visualNodes + add.nodes > NODE_LIMIT) return { kind: "refusal", budget: "nodes", current: c.visualNodes, projected: c.visualNodes + add.nodes, limit: NODE_LIMIT, options: OPTIONS };
  if (c.visualEdges + add.edges > EDGE_LIMIT) return { kind: "refusal", budget: "edges", current: c.visualEdges, projected: c.visualEdges + add.edges, limit: EDGE_LIMIT, options: OPTIONS };
  return null;
}
/** Reserve what `next` would add on top of `current`. Returns null when the action is allowed. */
export function check(current: BudgetView, next: BudgetView): Refusal | null {
  const a = count(current), b = count(next);
  return reserve(current, { nodes: b.visualNodes - a.visualNodes, edges: b.visualEdges - a.visualEdges });
}
export const refusalMessage = (r: Refusal): string => `Not added: this would bring the drawn ${r.budget === "nodes" ? "node" : "relationship"} elements from ${r.current} to ${r.projected}, over the limit of ${r.limit}. ${r.options.join("; ")}.`;
