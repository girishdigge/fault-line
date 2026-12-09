// Explorer queries (bounded, fixed templates). No raw Cypher, no free-form relationship types, hard result caps.
import { z } from "zod";
import { PATH_RELATIONSHIP_TYPES, RELATIONSHIP_TYPES, type ConcentrationResponse, type DegreeEntry, type ExpandResponse, type ExploreEdge, type ExploreNode, type PathResponse, type QueryMeta, type RelationshipType, type SearchHit, type SearchResponse, type SiteDetailResponse, type TemporalDocumentRow, type TemporalResponse, type TemporalVersion } from "../../shared/explore.js";
import type { Params, Row } from "../relate/store.js";
import { runTemplate } from "../relate/store.js";
import type { ExploreTemplateId } from "./templates.js";
import { nodeKey, toEdge, toNode } from "./serialize.js";
export type Exec = (id: string, params: Params, signal: AbortSignal) => Promise<Row[]>;
export const LIMITS = { searchPerType: 8, expandMax: 50, expandDefault: 25, concentrationMax: 50, siteLabelersMax: 50, temporalDocsMax: 50, pathMaxHops: 6 } as const;
export class ExploreError extends Error {
  constructor(readonly status: 400 | 404, readonly code: string, message: string) { super(message); }
}
export const NodeId = z.string().regex(/^n\d{1,9}$/, "node key must look like n123");
const idNum = (key: string): number => Number(NodeId.parse(key).slice(1));
const int = (min: number, max: number, dflt: number) => z.coerce.number().int().min(min).max(max).default(dflt);
const RelList = z.string().transform((s) => (s === "" ? [] : s.split(","))).pipe(z.array(z.enum(RELATIONSHIP_TYPES)).max(RELATIONSHIP_TYPES.length));
export const SearchQuery = z.strictObject({ q: z.string().trim().min(2).max(80) });
export const ExpandQuery = z.strictObject({ id: NodeId, rels: RelList.default([]), dir: z.enum(["any", "out", "in"]).default("any"), offset: int(0, 100000, 0), limit: int(1, LIMITS.expandMax, LIMITS.expandDefault) });
export const PathQuery = z.strictObject({ from: NodeId, to: NodeId });
export const ConcQuery = z.strictObject({ offset: int(0, 10000, 0), limit: int(1, LIMITS.concentrationMax, 20) });
export const SiteQuery = z.strictObject({ id: NodeId, limit: int(1, LIMITS.siteLabelersMax, 25) });
export const TemporalQuery = z.strictObject({ setid: z.string().regex(/^[0-9a-f-]{36}$/i) });
export const TemporalListQuery = z.strictObject({ offset: int(0, 10000, 0), limit: int(1, LIMITS.temporalDocsMax, 25) });
const store = "data/faultline.rl (read-only)" as const;
export function createExploreService(exec: Exec = runTemplate) {
  async function run(id: ExploreTemplateId, params: Params, signal: AbortSignal): Promise<{ rows: Row[]; meta: QueryMeta }> {
    const t0 = performance.now();
    const rows = await exec(id, params, signal);
    return { rows, meta: { template: id, ms: Math.round(performance.now() - t0), store } };
  }
  async function node(key: string, signal: AbortSignal): Promise<ExploreNode> {
    const { rows } = await run("ex_node", { id: idNum(key) }, signal);
    if (!rows[0]) throw new ExploreError(404, "NOT_FOUND", `no entity ${key}`);
    return toNode(rows[0]["n"]);
  }
  const degreeOf = async (key: string, signal: AbortSignal): Promise<DegreeEntry[]> =>
    (await run("ex_degree", { id: idNum(key) }, signal)).rows.map((r) => ({ type: r["t"] as RelationshipType, direction: r["out"] ? "out" : "in", count: Number(r["c"]) }));
  return {
    node,
    async search(q: string, signal: AbortSignal): Promise<SearchResponse> {
      const t0 = performance.now();
      const lim = LIMITS.searchPerType;
      const p: Params = { q, ql: q.toLowerCase(), lim: lim + 1 };
      const hits: SearchHit[] = [];
      let truncated = false;
      for (const id of ["ex_search_establishment", "ex_search_organization", "ex_search_product", "ex_search_document", "ex_search_labelversion"] as const) {
        const { rows } = await run(id, p, signal);
        if (rows.length > lim) truncated = true;
        for (const r of rows.slice(0, lim)) hits.push({ node: toNode(r["n"]), matchedOn: String(r["matched"]) });
      }
      return { query: q, hits, truncated, limitPerType: lim, meta: { template: "ex_search_*", ms: Math.round(performance.now() - t0), store } };
    },
    async expand(a: z.infer<typeof ExpandQuery>, signal: AbortSignal): Promise<ExpandResponse> {
      const center = await node(a.id, signal);
      const base = { id: idNum(a.id), rels: a.rels, dir: a.dir };
      const [{ rows, meta }, count, degree] = await Promise.all([run("ex_expand", { ...base, skip: a.offset, lim: a.limit }, signal), run("ex_expand_count", base, signal), degreeOf(a.id, signal)]);
      const nodes = new Map<string, ExploreNode>();
      const edges: ExploreEdge[] = [];
      for (const r of rows) {
        const m = toNode(r["m"]);
        nodes.set(m.key, m);
        edges.push(toEdge(r["r"]));
      }
      const totalMatching = Number(count.rows[0]?.["c"] ?? 0);
      return { center, nodes: [...nodes.values()], edges, degree, totalMatching, offset: a.offset, returned: edges.length, truncated: a.offset + edges.length < totalMatching, meta };
    },
    async path(a: z.infer<typeof PathQuery>, signal: AbortSignal): Promise<PathResponse> {
      if (a.from === a.to) throw new ExploreError(400, "SAME_ENTITY", "choose two different entities");
      const [from, to] = [await node(a.from, signal), await node(a.to, signal)];
      const { rows, meta } = await run("ex_path", { from: idNum(a.from), to: idNum(a.to) }, signal);
      const base = { from, to, maxHops: LIMITS.pathMaxHops, allowedTypes: PATH_RELATIONSHIP_TYPES, meta };
      const row = rows[0];
      if (!row) return { ...base, found: false, nodes: [], edges: [], note: `No path of at most ${LIMITS.pathMaxHops} stored relationships over the evidence relationship types. This does not show that the entities are unrelated: absence of a stored path is not evidence of absence.` };
      return { ...base, found: true, nodes: (row["ns"] as unknown[]).map(toNode), edges: (row["rs"] as unknown[]).map(toEdge), note: "One shortest path. Relationships were traversed in either direction, and each edge is shown in its stored direction. Other paths of equal length may exist." };
    },
    async concentration(a: z.infer<typeof ConcQuery>, signal: AbortSignal): Promise<ConcentrationResponse> {
      const [total, ranked] = await Promise.all([run("ex_conc_total", {}, signal), run("ex_conc_rank", { skip: a.offset, lim: a.limit }, signal)]);
      const totalEstablishments = Number(total.rows[0]?.["c"] ?? 0);
      return {
        snapshot: "current",
        grains: {
          labelers: "distinct labeler organizations on current label versions that declare the site as a manufacture location",
          labelVersionRows: "distinct current label versions (one row per set ID version)",
          declarations: "distinct manufacture declarations at the site",
          productNdcs: "distinct product NDCs linked to those declarations (not product-version rows)",
        },
        rows: ranked.rows.map((r) => ({ establishment: toNode(r["e"]), labelers: Number(r["labelers"]), labelVersionRows: Number(r["lvs"]), declarations: Number(r["decls"]), productNdcs: Number(r["ndcs"]), currentRegistrant: (r["registrant"] as string | null) ?? null })),
        totalEstablishments, offset: a.offset, truncated: a.offset + ranked.rows.length < totalEstablishments,
        caveats: [
          "Counts describe declarations in the packaged snapshot, not production, capacity or inventory.",
          "A site declared by many labelers is declared-site concentration. It is not a risk score and does not show dependency or supply independence.",
          "REGISTERED_BY is current registration, not ownership.",
        ],
        meta: ranked.meta,
      };
    },
    async site(a: z.infer<typeof SiteQuery>, signal: AbortSignal): Promise<SiteDetailResponse> {
      const establishment = await node(a.id, signal);
      if (establishment.label !== "Establishment") throw new ExploreError(400, "NOT_AN_ESTABLISHMENT", "entity is not an establishment");
      const { rows, meta } = await run("ex_site_labelers", { id: idNum(a.id), lim: a.limit + 1 }, signal);
      const labelers = rows.slice(0, a.limit).filter((r) => r["o"]).map((r) => ({ labeler: toNode(r["o"]), labelVersionRows: Number(r["lvs"]), productNdcs: Number(r["ndcs"]) }));
      return { establishment, labelers, totalLabelers: labelers.length, truncated: rows.length > a.limit, caveats: ["Labelers are listed from current label versions that declare this site as a manufacture location."], meta };
    },
    async temporalDocuments(a: z.infer<typeof TemporalListQuery>, signal: AbortSignal): Promise<{ documents: TemporalDocumentRow[]; offset: number; meta: QueryMeta }> {
      const { rows, meta } = await run("ex_temporal_docs", { skip: a.offset, lim: a.limit }, signal);
      return { offset: a.offset, meta, documents: rows.map((r) => ({ key: nodeKey(Number(r["docId"])), setid: String(r["setid"]), versions: Number(r["n"]), labeler: (r["labeler"] as string | null) ?? null, product: (r["product"] as string | null) ?? null })) };
    },
    async temporal(a: z.infer<typeof TemporalQuery>, signal: AbortSignal): Promise<TemporalResponse> {
      const { rows, meta } = await run("ex_temporal_versions", { setid: a.setid.toLowerCase() }, signal);
      if (rows.length === 0) throw new ExploreError(404, "NOT_FOUND", "no label document with that set ID");
      const byLv = new Map<number, TemporalVersion>();
      for (const r of rows) {
        const lvId = Number(r["lvId"]);
        let v = byLv.get(lvId);
        if (!v) {
          v = { key: nodeKey(lvId), version: Number(r["version"]), published: (r["published"] as string | null) ?? null, effective: (r["effective"] as string | null) ?? null, isCurrent: r["isCurrent"] === true, labeler: (r["labeler"] as string | null) ?? null, sites: [] };
          byLv.set(lvId, v);
        }
        if (r["eid"] !== null && r["eid"] !== undefined) v.sites.push({ key: nodeKey(Number(r["eid"])), name: String(r["ename"] ?? "unnamed"), duns: String(r["eduns"] ?? ""), productNdcs: Number(r["ndcs"]) });
      }
      const versions = [...byLv.values()].sort((x, y) => x.version - y.version);
      const first = new Set((versions[0]?.sites ?? []).map((s) => s.duns));
      const last = new Set((versions[versions.length - 1]?.sites ?? []).map((s) => s.duns));
      const changes = versions.length < 2
        ? { appearedInLater: [], absentFromLater: [], unchanged: [] }
        : { appearedInLater: [...last].filter((d) => !first.has(d)), absentFromLater: [...first].filter((d) => !last.has(d)), unchanged: [...first].filter((d) => last.has(d)) };
      return {
        setid: a.setid.toLowerCase(), documentKey: nodeKey(Number(rows[0]?.["docId"])), versions, changes,
        caveats: [
          "Publication and effective dates are separate source fields. Neither is a production date.",
          "A site absent from a later version means that version does not declare it. The data does not say why, and it does not show that production stopped.",
          "Only the stored versions are compared; intermediate versions may exist outside the packaged snapshot.",
        ],
        meta,
      };
    },
  };
}
export type ExploreService = ReturnType<typeof createExploreService>;
