// Small synthetic builders for the client-state tests. Shapes follow shared/explore; no store is needed.
import type { ExpandResponse, ExploreEdge, ExploreNode, Provenance, RelationshipType } from "../../shared/explore.js";
import type { GroupPage, NeighbourhoodSummary, SummaryBucket } from "../../shared/explore/neighbourhood.js";
export const prov: Provenance = {
  route: "/api/explore/test", template: "t", params: {}, requestedAt: "2026-01-01T00:00:00.000Z", ms: 1, storeSha256: "0".repeat(64),
  versionScope: "ALL_STORED_VERSIONS", registrationBasis: "NOT_INCLUDED", grains: {},
};
export const node = (id: number, label: ExploreNode["label"] = "Declaration"): ExploreNode => ({ key: `n${id}`, label, title: `Node ${id}`, subtitle: "", properties: {} });
export const edge = (id: number, source: number, target: number, type: RelationshipType = "AT"): ExploreEdge => ({ key: `r${id}`, type, source: `n${source}`, target: `n${target}`, meaning: "", properties: {} });
export const bucket = (sig: string, count: number, type: RelationshipType = "AT"): SummaryBucket => ({ signature: { type, direction: "in", neighbour: "Declaration", facet: null }, sigKey: sig, title: sig, count });
export const summary = (center: ExploreNode, groups: SummaryBucket[], inline: { nodes: ExploreNode[]; edges: ExploreEdge[] } = { nodes: [], edges: [] }, deferred: SummaryBucket[] = []): NeighbourhoodSummary => ({
  center, totalRelationships: 0, buckets: [...groups, ...deferred], bucketsTruncated: false,
  firstRing: { inline: [{ bucket: "inline", ...inline }], groups, deferred, slotsUsed: groups.length + inline.nodes.length }, provenance: prov,
});
/** Members n(base+1..base+n), each joined to `parent` by one edge (edge id = base + i). */
export function members(parent: number, base: number, n: number): { nodes: ExploreNode[]; edges: ExploreEdge[] } {
  const ids = Array.from({ length: n }, (_, i) => base + i + 1);
  return { nodes: ids.map((i) => node(i)), edges: ids.map((i) => edge(i, i, parent)) };
}
export const page = (group: string, offset: number, total: number, m: { nodes: ExploreNode[]; edges: ExploreEdge[] }): GroupPage => ({ group, nodes: m.nodes, edges: m.edges, total, offset, returned: m.nodes.length, truncated: offset + m.nodes.length < total, provenance: prov });
export const expansion = (center: ExploreNode, m: { nodes: ExploreNode[]; edges: ExploreEdge[] }, offset: number, total: number): ExpandResponse => ({
  center, nodes: m.nodes, edges: m.edges, degree: [], totalMatching: total, offset, returned: m.edges.length, truncated: offset + m.edges.length < total,
  meta: { template: "ex_expand", ms: 1, store: "data/faultline.rl (read-only)" }, provenance: prov,
});
