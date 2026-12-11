// Client graph model and pure actions (NX-D§6.1). Every action is (model, payload) -> model | Refusal.
// A Refusal leaves the model object untouched (reference-equal). Records reconcile by key; paging is per group key.
import type { EntityLabel, ExpandResponse, ExploreEdge, ExploreNode, PathResponse, Provenance, RelationshipType } from "../../../../shared/explore.js";
import type { GroupPage, NeighbourhoodSummary, SummaryBucket } from "../../../../shared/explore/neighbourhood.js";
import { computeLayout, placeNewAround, type LayoutMode, type Pos } from "../layout.js";
import { check, groupDrawn, isRefusal, type Refusal } from "./budget.js";
export type Origin = "search" | "preset" | "deeplink" | "concentration" | "temporal" | "guided";
export interface GroupRecord { parent: string; bucket: SummaryBucket; /** unique members seen */ loaded: number; /** server rows consumed (next offset to request) */ nextOffset: number; members: ReadonlySet<string> }
export interface GraphModel {
  nodes: ReadonlyMap<string, { node: ExploreNode; firstSeen: Provenance }>;
  edges: ReadonlyMap<string, { edge: ExploreEdge; firstSeen: Provenance }>;
  groups: ReadonlyMap<string, GroupRecord>;
  /** Buckets listed off-canvas, not drawn, not counted. */
  deferred: ReadonlyMap<string, readonly SummaryBucket[]>;
  positions: ReadonlyMap<string, Pos>;
  hidden: ReadonlySet<string>;
  focus: string | null;
  layout: LayoutMode;
  filters: { types: ReadonlySet<EntityLabel>; rels: ReadonlySet<RelationshipType> };
  path: PathResponse | null;
  origin: Origin | null;
}
export type ActionResult = GraphModel | Refusal;
export const groupKey = (parent: string, sigKey: string): string => `${parent}|${sigKey}`;
/** Bridge key of the vNext `expand` route: one pseudo-group per expanded node, replaced by real groups in NX-T4. */
export const EXPAND_SIG = "expand";
/** True for the bridge group, whose bucket type and direction are placeholders (see addExpansion). */
export const isMixedGroup = (g: { bucket: { sigKey: string } }): boolean => g.bucket.sigKey === EXPAND_SIG;
export const emptyModel = (layout: LayoutMode = "radial"): GraphModel => ({
  nodes: new Map(), edges: new Map(), groups: new Map(), deferred: new Map(), positions: new Map(), hidden: new Set(), focus: null, layout,
  filters: { types: new Set(), rels: new Set() }, path: null, origin: null,
});
const guard = (m: GraphModel, next: GraphModel): ActionResult => check(m, next) ?? next;
/** Nodes and edges in a payload that the model does not hold yet, deduplicated within the payload. */
function fresh(m: GraphModel, nodes: readonly ExploreNode[], edges: readonly ExploreEdge[]): { nodes: ExploreNode[]; edges: ExploreEdge[] } {
  const ns = new Map<string, ExploreNode>(), es = new Map<string, ExploreEdge>();
  for (const n of nodes) if (!m.nodes.has(n.key) && !ns.has(n.key)) ns.set(n.key, n);
  for (const e of edges) if (!m.edges.has(e.key) && !es.has(e.key)) es.set(e.key, e);
  return { nodes: [...ns.values()], edges: [...es.values()] };
}
/** Copy-on-write: the original map is returned when nothing is added, so unchanged records are shared. */
function absorb(m: GraphModel, f: { nodes: ExploreNode[]; edges: ExploreEdge[] }, firstSeen: Provenance): Pick<GraphModel, "nodes" | "edges"> {
  let nodes = m.nodes, edges = m.edges;
  if (f.nodes.length > 0) { const c = new Map(m.nodes); for (const node of f.nodes) c.set(node.key, { node, firstSeen }); nodes = c; }
  if (f.edges.length > 0) { const c = new Map(m.edges); for (const edge of f.edges) c.set(edge.key, { edge, firstSeen }); edges = c; }
  return { nodes, edges };
}
const pseudo = (key: string, label: EntityLabel, title: string): ExploreNode => ({ key, label, title, subtitle: "", properties: {} });
const place = (positions: ReadonlyMap<string, Pos>, parent: string, nodes: ExploreNode[]): ReadonlyMap<string, Pos> =>
  nodes.length === 0 ? positions : placeNewAround(new Map(positions), parent, nodes);
export function open(root: ExploreNode, firstSeen: Provenance, layout: LayoutMode, origin: Origin | null = null): GraphModel {
  return { ...emptyModel(layout), nodes: new Map([[root.key, { node: root, firstSeen }]]), positions: new Map([[root.key, { x: 0, y: 0 }]]), focus: root.key, origin };
}
/** First ring of a neighbourhood: inline nodes and edges, drawn groups and deferred buckets. */
export function addSummary(m: GraphModel, s: NeighbourhoodSummary): ActionResult {
  const inlineNodes = s.firstRing.inline.flatMap((i) => i.nodes), inlineEdges = s.firstRing.inline.flatMap((i) => i.edges);
  const f = fresh(m, [s.center, ...inlineNodes], inlineEdges);
  const base = absorb(m, f, s.provenance);
  const groups = new Map(m.groups);
  const groupNodes: ExploreNode[] = [];
  for (const b of s.firstRing.groups) {
    const key = groupKey(s.center.key, b.sigKey);
    if (groups.has(key)) continue;
    groups.set(key, { parent: s.center.key, bucket: b, loaded: 0, nextOffset: 0, members: new Set() });
    groupNodes.push(pseudo(key, b.signature.neighbour, b.title));
  }
  const deferred = new Map(m.deferred);
  deferred.set(s.center.key, [...s.firstRing.deferred]);
  // One batch: members and groups share rings, so a group is never stacked on a member.
  const placed = place(m.positions, s.center.key, [...f.nodes.filter((n) => n.key !== s.center.key), ...groupNodes]);
  const positions = m.positions.has(s.center.key) ? placed : new Map(placed).set(s.center.key, { x: 0, y: 0 });
  return guard(m, { ...m, ...base, groups, deferred, positions, focus: m.focus ?? s.center.key });
}
/** A deferred bucket becomes one drawn group (1 node, 1 connector). */
export function addDeferredGroup(m: GraphModel, parent: string, sigKey: string): ActionResult {
  const list = m.deferred.get(parent) ?? [];
  const bucket = list.find((b) => b.sigKey === sigKey);
  if (!bucket) return m;
  const key = groupKey(parent, sigKey);
  const groups = new Map(m.groups);
  if (!groups.has(key)) groups.set(key, { parent, bucket, loaded: 0, nextOffset: 0, members: new Set() });
  const deferred = new Map(m.deferred).set(parent, list.filter((b) => b.sigKey !== sigKey));
  const positions = place(m.positions, parent, [pseudo(key, bucket.signature.neighbour, bucket.title)]);
  return guard(m, { ...m, groups, deferred, positions });
}
/** One page of group members. A page for a group the model no longer holds (collapsed, undone) is ignored. */
export function addGroupPage(m: GraphModel, page: GroupPage): ActionResult {
  const g = m.groups.get(page.group);
  if (!g) return m;
  const f = fresh(m, page.nodes, page.edges);
  const base = absorb(m, f, page.provenance);
  const members = new Set(g.members);
  for (const n of page.nodes) members.add(n.key);
  const groups = new Map(m.groups).set(page.group, { ...g, members, loaded: members.size, nextOffset: Math.max(g.nextOffset, page.offset + page.returned) });
  const next: GraphModel = { ...m, ...base, groups, positions: place(m.positions, m.positions.has(page.group) ? page.group : g.parent, f.nodes) };
  return guard(m, next);
}
/**
 * Bridge for the vNext `expand` route until NX-T4: reconciles by key and pages per (node, "expand") group key.
 * The route is called with dir=any and returns every matching type and direction (service.ts `expand`, templates ex_expand), so the one group
 * here is the mixed remainder of the expansion. Its bucket type and direction are placeholders: `isMixedGroup` marks it, and nothing may present them as stored facts.
 */
export function addExpansion(m: GraphModel, r: ExpandResponse): ActionResult {
  const f = fresh(m, [r.center, ...r.nodes], r.edges);
  const base = absorb(m, f, r.provenance);
  const key = groupKey(r.center.key, EXPAND_SIG);
  const prev = m.groups.get(key);
  const members = new Set(prev?.members ?? []);
  for (const n of r.nodes) members.add(n.key);
  const bucket: SummaryBucket = prev?.bucket ?? { signature: { type: r.edges[0]?.type ?? "AT", direction: "out", neighbour: r.center.label, facet: null }, sigKey: EXPAND_SIG, title: "More relationships", count: r.totalMatching };
  const rec: GroupRecord = { parent: r.center.key, bucket: { ...bucket, count: r.totalMatching }, members, loaded: members.size, nextOffset: Math.max(prev?.nextOffset ?? 0, r.offset + r.returned) };
  const groups = new Map(m.groups).set(key, rec);
  // A newly drawn group is placed in the same batch as the new members, so the ring spacing keeps them apart. A positioned group never moves.
  const fresh0 = f.nodes.filter((n) => n.key !== r.center.key);
  const drawnNew = groupDrawn({ ...m, groups, hidden: m.hidden }, rec) && !m.positions.has(key);
  const positions = place(m.positions, r.center.key, drawnNew ? [...fresh0, pseudo(key, bucket.signature.neighbour, bucket.title)] : fresh0);
  return guard(m, { ...m, ...base, groups, positions: positions.has(r.center.key) ? positions : new Map(positions).set(r.center.key, { x: 0, y: 0 }) });
}
/** Next offset to request for the vNext expansion of `key`. */
export const expansionOffset = (m: GraphModel, key: string): number => m.groups.get(groupKey(key, EXPAND_SIG))?.nextOffset ?? 0;
/** Rows still on the server for each parent, over drawn groups. */
export function moreFor(m: GraphModel): Map<string, number> {
  const out = new Map<string, number>();
  for (const g of m.groups.values()) if (groupDrawn(m, g)) out.set(g.parent, (out.get(g.parent) ?? 0) + g.bucket.count - g.nextOffset);
  return out;
}
export function setPath(m: GraphModel, p: PathResponse | null): ActionResult {
  if (!p || !p.found) return { ...m, path: p };
  const f = fresh(m, p.nodes, p.edges);
  const base = absorb(m, f, p.provenance);
  // New path nodes sit next to the nearest already-placed path neighbour so the path stays near its anchors.
  let positions = new Map(m.positions);
  for (const n of p.nodes) {
    if (positions.has(n.key)) continue;
    const idx = p.nodes.findIndex((x) => x.key === n.key);
    const anchor = [...p.nodes.slice(0, idx).reverse(), ...p.nodes.slice(idx + 1)].find((x) => positions.has(x.key));
    positions = placeNewAround(positions, anchor?.key ?? m.focus ?? n.key, [n]);
  }
  return guard(m, { ...m, ...base, positions, path: p });
}
export function setFilters(m: GraphModel, filters: GraphModel["filters"]): GraphModel {
  return { ...m, filters };
}
const drawnNodes = (m: GraphModel): ExploreNode[] => [...m.nodes.values()].filter((r) => !m.hidden.has(r.node.key)).map((r) => r.node).sort((a, b) => a.key.localeCompare(b.key));
export function relayout(m: GraphModel, mode: LayoutMode, focus: string | null): GraphModel {
  const f = focus ?? m.focus ?? [...m.nodes.keys()][0] ?? "";
  const nodes = drawnNodes(m);
  const edges = [...m.edges.values()].map((r) => r.edge).filter((e) => !m.hidden.has(e.source) && !m.hidden.has(e.target)).sort((a, b) => a.key.localeCompare(b.key));
  for (const [key, g] of [...m.groups].sort(([a], [b]) => a.localeCompare(b))) {
    if (!groupDrawn(m, g)) continue;
    nodes.push(pseudo(key, g.bucket.signature.neighbour, g.bucket.title));
    edges.push({ key: `c:${key}`, type: g.bucket.signature.type, source: g.parent, target: key, meaning: "", properties: {} });
  }
  return { ...m, layout: mode, focus: f, positions: computeLayout(mode, nodes, edges, f) };
}
/** Removes leaves attached only to `key`, and the paging of `key` and of removed nodes. Nodes with other connections stay. */
export function collapse(m: GraphModel, key: string): GraphModel {
  const all = [...m.edges.values()].map((r) => r.edge);
  const touching = (k: string) => all.filter((e) => e.source === k || e.target === k);
  const onPath = new Set(m.path?.found ? m.path.nodes.map((n) => n.key) : []);
  const drop = new Set<string>();
  for (const e of touching(key)) {
    const other = e.source === key ? e.target : e.source;
    if (other !== key && touching(other).every((x) => x.source === key || x.target === key) && !onPath.has(other)) drop.add(other);
  }
  const keep = <V>(src: ReadonlyMap<string, V>, pred: (k: string, v: V) => boolean): ReadonlyMap<string, V> => new Map([...src].filter(([k, v]) => pred(k, v)));
  return {
    ...m,
    nodes: keep(m.nodes, (k) => !drop.has(k)),
    edges: keep(m.edges, (_, r) => !drop.has(r.edge.source) && !drop.has(r.edge.target)),
    groups: keep(m.groups, (_, g) => g.parent !== key && !drop.has(g.parent)),
    deferred: keep(m.deferred, (k) => k !== key && !drop.has(k)),
    positions: keep(m.positions, (k) => !drop.has(k) && !k.startsWith(`${key}|`)),
    hidden: new Set([...m.hidden].filter((k) => !drop.has(k))),
  };
}
export function hide(m: GraphModel, key: string): GraphModel {
  if (m.hidden.has(key) || !m.nodes.has(key)) return m;
  const hidden = new Set(m.hidden).add(key);
  return { ...m, hidden, focus: m.focus === key ? ([...m.nodes.keys()].find((k) => !hidden.has(k)) ?? null) : m.focus };
}
export function unhide(m: GraphModel, key: string): ActionResult {
  if (!m.hidden.has(key)) return m;
  const hidden = new Set(m.hidden);
  hidden.delete(key);
  return guard(m, { ...m, hidden });
}
export { isRefusal };
