// Pure graph-state transitions for the explorer. Everything here is deterministic and unit-testable.
import type { ExpandResponse, ExploreEdge, ExploreNode, PathResponse } from "../../../shared/explore";
import { computeLayout, placeNewAround, type LayoutMode, type Pos } from "./layout";
export interface GraphState {
  nodes: Record<string, ExploreNode>;
  edges: Record<string, ExploreEdge>;
  /** Per expanded node: relationship rows loaded so far and rows available on the server for the filter used. */
  loaded: Record<string, { loaded: number; total: number }>;
  positions: Map<string, Pos>;
  focus: string | null;
  layout: LayoutMode;
  path: PathResponse | null;
}
export const emptyGraph = (layout: LayoutMode = "radial"): GraphState => ({ nodes: {}, edges: {}, loaded: {}, positions: new Map(), focus: null, layout, path: null });
export function openEntity(root: ExploreNode, layout: LayoutMode): GraphState {
  return { ...emptyGraph(layout), nodes: { [root.key]: root }, positions: new Map([[root.key, { x: 0, y: 0 }]]), focus: root.key };
}
export function mergeExpansion(g: GraphState, r: ExpandResponse): GraphState {
  const nodes = { ...g.nodes, [r.center.key]: g.nodes[r.center.key] ?? r.center };
  const fresh: ExploreNode[] = [];
  for (const n of r.nodes) if (!nodes[n.key]) { nodes[n.key] = n; fresh.push(n); }
  const edges = { ...g.edges };
  for (const e of r.edges) edges[e.key] = e;
  const prev = g.loaded[r.center.key] ?? { loaded: 0, total: 0 };
  return { ...g, nodes, edges, loaded: { ...g.loaded, [r.center.key]: { loaded: prev.loaded + r.returned, total: r.totalMatching } }, positions: placeNewAround(g.positions, r.center.key, fresh) };
}
export function mergePath(g: GraphState, p: PathResponse): GraphState {
  if (!p.found) return { ...g, path: p };
  const nodes = { ...g.nodes };
  const fresh: ExploreNode[] = [];
  for (const n of p.nodes) if (!nodes[n.key]) { nodes[n.key] = n; fresh.push(n); }
  const edges = { ...g.edges };
  for (const e of p.edges) edges[e.key] = e;
  // Place new path nodes next to the nearest already-placed path neighbour so the path stays near its anchors.
  let positions = new Map(g.positions);
  for (const n of p.nodes) {
    if (positions.has(n.key)) continue;
    const idx = p.nodes.findIndex((x) => x.key === n.key);
    const anchor = [...p.nodes.slice(0, idx).reverse(), ...p.nodes.slice(idx + 1)].find((x) => positions.has(x.key));
    positions = placeNewAround(positions, anchor?.key ?? g.focus ?? n.key, [n]);
  }
  return { ...g, nodes, edges, positions, path: p };
}
export function relayout(g: GraphState, mode: LayoutMode, focus: string | null): GraphState {
  const f = focus ?? g.focus ?? Object.keys(g.nodes)[0] ?? "";
  return { ...g, layout: mode, focus: f, positions: computeLayout(mode, Object.values(g.nodes), Object.values(g.edges), f) };
}
/** Removes leaves attached only to `key` and resets its paging. Nodes with other visible connections stay. */
export function collapse(g: GraphState, key: string): GraphState {
  const touching = (k: string) => Object.values(g.edges).filter((e) => e.source === k || e.target === k);
  const drop = new Set<string>();
  for (const e of touching(key)) {
    const other = e.source === key ? e.target : e.source;
    if (other !== key && touching(other).every((x) => x.source === key || x.target === key) && !g.path?.nodes.some((n) => n.key === other)) drop.add(other);
  }
  const nodes = Object.fromEntries(Object.entries(g.nodes).filter(([k]) => !drop.has(k)));
  const edges = Object.fromEntries(Object.entries(g.edges).filter(([, e]) => !drop.has(e.source) && !drop.has(e.target)));
  const loaded = Object.fromEntries(Object.entries(g.loaded).filter(([k]) => !drop.has(k) && k !== key));
  const positions = new Map([...g.positions].filter(([k]) => !drop.has(k)));
  return { ...g, nodes, edges, loaded, positions };
}
export function hide(g: GraphState, key: string): GraphState {
  const nodes = Object.fromEntries(Object.entries(g.nodes).filter(([k]) => k !== key));
  const edges = Object.fromEntries(Object.entries(g.edges).filter(([, e]) => e.source !== key && e.target !== key));
  const loaded = Object.fromEntries(Object.entries(g.loaded).filter(([k]) => k !== key));
  return { ...g, nodes, edges, loaded, positions: new Map([...g.positions].filter(([k]) => k !== key)), focus: g.focus === key ? (Object.keys(nodes)[0] ?? null) : g.focus };
}
export const moreFor = (g: GraphState): Map<string, number> => new Map(Object.entries(g.loaded).map(([k, v]) => [k, Math.max(0, v.total - v.loaded)]));
