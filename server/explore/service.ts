// Explorer queries (bounded, fixed templates). No raw Cypher, no free-form relationship types, hard result caps.
// Every response carries the shared Provenance DTO (V2-D§6); the registration basis comes from registrationBasisFor() only.
import { z } from "zod";
import { PATH_RELATIONSHIP_TYPES, RELATIONSHIP_TYPES, SEARCHABLE_LABELS, type ConcentrationResponse, type DegreeEntry, type ExpandResponse, type ExploreEdge, type ExploreIssue, type ExploreNode, type NodeResponse, type PathResponse, type QueryMeta, type RelationshipType, type SearchResponse, type SiteDetailResponse, type TemporalDocumentsResponse, type TemporalResponse, type TemporalVersion } from "../../shared/explore.js";
import type { Params, Row } from "../relate/store.js";
import { runTemplate, storeInfo } from "../relate/store.js";
import type { ExploreTemplateId } from "./templates.js";
import { QueryRecorder, returnedRegistrationContent } from "./provenance.js";
import { nodeKey, toEdge, toNode } from "./serialize.js";
import { detectIdentifier, planSearch, searchEntities } from "./search.js";
import { NEIGHBOURHOOD_LIMITS, parseSignature, signatureKey, type GroupPage, type NeighbourhoodSummary } from "../../shared/explore/neighbourhood.js";
import { firstRing, groupPage, summarise } from "./neighbourhood.js";
import { EXPLORE_NOTES, fillStatement } from "../../shared/explore/statements.js";
import { SEMANTICS_NOTES } from "../../shared/semantics.js";
export type Exec = (id: string, params: Params, signal: AbortSignal) => Promise<Row[]>;
export const LIMITS = { searchPerType: 8, expandMax: 50, expandDefault: 25, concentrationMax: 50, siteLabelersMax: 50, temporalDocsMax: 50, pathMaxHops: 6 } as const;
/** A request the store answered but that cannot be served: 400 (INVALID_REQUEST, SAME_ENTITY) or 404 (NOT_FOUND). */
export class ExploreError extends Error {
  constructor(readonly status: 400 | 404, readonly code: "INVALID_REQUEST" | "NOT_FOUND" | "SAME_ENTITY", message: string, readonly issues?: ExploreIssue[]) { super(message); }
}
export const NodeId = z.string().regex(/^n\d{1,9}$/, "node key must look like n123");
const idNum = (key: string): number => Number(NodeId.parse(key).slice(1));
/** Decimal digits only (no sign, exponent, hex, blanks or fractions), then range-checked. */
const int = (min: number, max: number, dflt: number) =>
  z.string().regex(/^\d{1,9}$/, "must be a non-negative integer").transform(Number).pipe(z.number().int().min(min).max(max)).default(dflt);
/** Comma-separated relationship types; validated against the enum, then de-duplicated and sorted (a filter set, so order is irrelevant). */
const RelList = z.string().transform((s) => (s === "" ? [] : s.split(","))).pipe(z.array(z.enum(RELATIONSHIP_TYPES)).max(RELATIONSHIP_TYPES.length)).transform((a) => [...new Set(a)].sort());
/** 2-80 printable characters (no control characters). */
const printable = (s: string): boolean => [...s].every((ch) => { const c = ch.codePointAt(0) ?? 0; return c >= 0x20 && c !== 0x7f && !(c >= 0x80 && c < 0xa0); });
/** Comma-separated searchable labels; validated against the enum, then de-duplicated and kept in catalogue order. */
const TypeList = z.string().transform((s) => (s === "" ? [] : s.split(","))).pipe(z.array(z.enum(SEARCHABLE_LABELS)).max(SEARCHABLE_LABELS.length)).transform((a) => SEARCHABLE_LABELS.filter((l) => a.includes(l)));
export const SearchQuery = z.strictObject({ q: z.string().trim().min(2).max(80).refine(printable, "must be printable characters"), types: TypeList.default([]) });
export const ExpandQuery = z.strictObject({ id: NodeId, rels: RelList.default([]), dir: z.enum(["any", "out", "in"]).default("any"), offset: int(0, 100000, 0), limit: int(1, LIMITS.expandMax, LIMITS.expandDefault) });
export const NeighbourhoodQuery = z.strictObject({ id: NodeId, rels: RelList.default([]) });
/** Group signature: strict grammar (NX-D§3); anything else is a 400. */
const Signature = z.string().max(160).transform((s, ctx) => {
  const p = parseSignature(s);
  if (!p.ok) { ctx.addIssue({ code: "custom", message: p.message }); return z.NEVER; }
  return { raw: s, signature: p.signature };
});
export const GroupQuery = z.strictObject({ id: NodeId, sig: Signature, offset: int(0, 100000, 0), limit: int(1, NEIGHBOURHOOD_LIMITS.groupPageMax, 25) });
export const PathQuery = z.strictObject({ from: NodeId, to: NodeId });
export const ConcQuery = z.strictObject({ offset: int(0, 10000, 0), limit: int(1, LIMITS.concentrationMax, 20) });
export const SiteQuery = z.strictObject({ id: NodeId, limit: int(1, LIMITS.siteLabelersMax, 25) });
export const TemporalQuery = z.strictObject({ setid: z.string().regex(/^[0-9a-f-]{36}$/i).transform((s) => s.toLowerCase()) });
export const TemporalListQuery = z.strictObject({ offset: int(0, 10000, 0), limit: int(1, LIMITS.temporalDocsMax, 25) });
/** Node route: the path key, and no query parameters at all. */
export const NodeQuery = z.strictObject({ path: z.strictObject({ id: NodeId }), query: z.strictObject({}) });
export const ROUTES = {
  search: "/api/explore/search",
  expand: "/api/explore/expand",
  neighbourhood: "/api/explore/neighbourhood",
  group: "/api/explore/group",
  path: "/api/explore/path",
  concentration: "/api/explore/concentration",
  site: "/api/explore/site",
  temporalDocuments: "/api/explore/temporal/documents",
  temporal: "/api/explore/temporal",
  node: "/api/explore/node/:id",
} as const;
/** Fixed grain definitions for every count a route returns (provenance.grains). */
const CONC_GRAINS = {
  labelers: "distinct labeler organizations on current label versions that declare the site as a manufacture location",
  labelVersionRows: "distinct current label versions (one row per set ID version)",
  declarations: "distinct manufacture declarations at the site",
  productNdcs: "distinct product NDCs linked to those declarations (not product-version rows)",
} as const;
const GRAINS = {
  search: { "groups[].hits[].preview.rows[].count": "stored relationships of this type and stored direction at the hit, to neighbours of this label, across all stored label versions" },
  expand: {
    "degree[].count": "stored relationships of this type and stored direction at the centre node, across all stored label versions",
    totalMatching: "stored relationships at the centre node that match the type and direction filters",
    returned: "relationships returned in this page",
  },
  neighbourhood: {
    "totalRelationships": "stored relationships at the centre node that match the relationship filter, across all stored label versions",
    "buckets[].count": "stored relationships of this type and stored direction at the centre node to neighbours of this label, narrowed by the bucket's facet, across all stored label versions",
  },
  group: {
    total: "stored relationships in this group (same grain as the summary bucket count)",
    returned: "relationships returned in this page",
  },
  concentration: {
    ...Object.fromEntries(Object.entries(CONC_GRAINS).map(([k, v]) => [`rows[].${k}`, v])),
    totalEstablishments: "distinct establishments declared as a manufacture location on at least one current label version",
  },
  site: {
    "labelers[].labelVersionRows": "distinct current label versions from this labeler that declare the site as a manufacture location",
    "labelers[].productNdcs": "distinct product NDCs linked to those manufacture declarations",
    totalLabelers: "distinct labeler organizations on current label versions that declare the site as a manufacture location (count template; not limited by the page)",
  },
  temporalDocuments: { "documents[].versions": "stored label versions of the document (set ID)" },
  temporal: { "versions[].sites[].productNdcs": "distinct product NDCs linked to the site's manufacture declarations in that label version" },
} as const;
const store = "data/faultline.rl (read-only)" as const;
interface Ctx { signal: AbortSignal; rec: QueryRecorder }
export function createExploreService(exec: Exec = runTemplate, storeSha256: () => string = () => storeInfo().sha256) {
  const ctxOf = (signal: AbortSignal): Ctx => ({ signal, rec: new QueryRecorder() });
  /** Runs one fixed template. Checks the signal before and after, so a disconnect stops the remaining queries of the request. */
  async function run(ctx: Ctx, id: ExploreTemplateId, params: Params): Promise<{ rows: Row[]; meta: QueryMeta }> {
    ctx.signal.throwIfAborted();
    ctx.rec.begin();
    const t0 = performance.now();
    const rows = await exec(id, params, ctx.signal);
    ctx.signal.throwIfAborted();
    ctx.rec.done(id);
    return { rows, meta: { template: id, ms: Math.round(performance.now() - t0), store } };
  }
  async function fetchNode(ctx: Ctx, key: string): Promise<ExploreNode> {
    const { rows } = await run(ctx, "ex_node", { id: idNum(key) });
    if (!rows[0]) throw new ExploreError(404, "NOT_FOUND", `no entity ${key}`);
    return toNode(rows[0]["n"]);
  }
  const degreeOf = async (ctx: Ctx, key: string): Promise<DegreeEntry[]> =>
    (await run(ctx, "ex_degree", { id: idNum(key) })).rows.map((r) => ({ type: r["t"] as RelationshipType, direction: r["out"] ? "out" : "in", count: Number(r["c"]) }));
  return {
    async node(a: z.infer<typeof NodeQuery>["path"], signal: AbortSignal): Promise<NodeResponse> {
      const ctx = ctxOf(signal);
      const n = await fetchNode(ctx, a.id);
      // The vNext node route returns stored properties only: no relationship summary, no registrant.
      return { ...n, provenance: ctx.rec.provenance({ route: ROUTES.node, params: { ...a }, storeSha256: storeSha256(), versionScope: "NOT_APPLICABLE", content: returnedRegistrationContent({}), grains: {} }) };
    },
    async search(a: z.infer<typeof SearchQuery>, signal: AbortSignal): Promise<SearchResponse> {
      if (planSearch(detectIdentifier(a.q), a.types.length > 0 ? a.types : SEARCHABLE_LABELS).length === 0) throw new ExploreError(400, "INVALID_REQUEST", "the selected types do not apply to this identifier", [{ path: "types", message: "no selected type can match this identifier format" }]);
      const ctx = ctxOf(signal);
      const out = await searchEntities(a.q, a.types, async (id, params) => (await run(ctx, id, params)).rows, signal);
      // The registration basis comes only from preview rows that were returned: a failed preview contributes nothing, and its template is not recorded.
      const provenance = ctx.rec.provenance({ route: ROUTES.search, params: { ...a }, storeSha256: storeSha256(), versionScope: "ALL_STORED_VERSIONS", content: returnedRegistrationContent({ degree: out.returnedPreviewRows }), grains: GRAINS.search });
      return { query: a.q, detected: out.detected, groups: out.groups, provenance };
    },
    async expand(a: z.infer<typeof ExpandQuery>, signal: AbortSignal): Promise<ExpandResponse> {
      const ctx = ctxOf(signal);
      const center = await fetchNode(ctx, a.id);
      const base = { id: idNum(a.id), rels: a.rels, dir: a.dir };
      const { rows, meta } = await run(ctx, "ex_expand", { ...base, skip: a.offset, lim: a.limit });
      const count = await run(ctx, "ex_expand_count", base);
      const degree = await degreeOf(ctx, a.id);
      const nodes = new Map<string, ExploreNode>();
      const edges: ExploreEdge[] = [];
      for (const r of rows) {
        const m = toNode(r["m"]);
        nodes.set(m.key, m);
        edges.push(toEdge(r["r"]));
      }
      const totalMatching = Number(count.rows[0]?.["c"] ?? 0);
      // Both the returned edges and the returned degree summary rows count (NX-D§3 expand row).
      const provenance = ctx.rec.provenance({ route: ROUTES.expand, params: { ...a }, storeSha256: storeSha256(), versionScope: "ALL_STORED_VERSIONS", content: returnedRegistrationContent({ edges, degree }), grains: GRAINS.expand });
      return { center, nodes: [...nodes.values()], edges, degree, totalMatching, offset: a.offset, returned: edges.length, truncated: a.offset + edges.length < totalMatching, meta, provenance };
    },
    async neighbourhood(a: z.infer<typeof NeighbourhoodQuery>, signal: AbortSignal): Promise<NeighbourhoodSummary> {
      const ctx = ctxOf(signal);
      const center = await fetchNode(ctx, a.id);
      const runT = async (id: ExploreTemplateId, params: Params) => (await run(ctx, id, params)).rows;
      const id = idNum(a.id);
      const summary = await summarise(runT, id, a.rels);
      const ring = await firstRing(runT, id, summary.buckets);
      // Returned buckets and returned inline relationships decide the registration basis (NX-D§3).
      const content = returnedRegistrationContent({ edges: ring.inline.flatMap((i) => i.edges), degree: summary.buckets.map((b) => ({ type: b.signature.type })) });
      const provenance = ctx.rec.provenance({ route: ROUTES.neighbourhood, params: { id: a.id, rels: a.rels }, storeSha256: storeSha256(), versionScope: "ALL_STORED_VERSIONS", content, grains: GRAINS.neighbourhood });
      return { center, ...summary, firstRing: ring, provenance };
    },
    async group(a: z.infer<typeof GroupQuery>, signal: AbortSignal): Promise<GroupPage> {
      const ctx = ctxOf(signal);
      await fetchNode(ctx, a.id);
      const runT = async (id: ExploreTemplateId, params: Params) => (await run(ctx, id, params)).rows;
      const sig = a.sig.signature;
      const g = await groupPage(runT, idNum(a.id), sig, a.offset, a.limit);
      const key = signatureKey(sig);
      const provenance = ctx.rec.provenance({ route: ROUTES.group, params: { id: a.id, sig: key, offset: a.offset, limit: a.limit }, storeSha256: storeSha256(), versionScope: "ALL_STORED_VERSIONS", content: returnedRegistrationContent({ degree: [{ type: sig.type }] }), grains: GRAINS.group });
      return { group: key, nodes: g.nodes, edges: g.edges, total: g.total, offset: a.offset, returned: g.edges.length, truncated: a.offset + g.edges.length < g.total, provenance };
    },
    async path(a: z.infer<typeof PathQuery>, signal: AbortSignal): Promise<PathResponse> {
      if (a.from === a.to) throw new ExploreError(400, "SAME_ENTITY", "choose two different entities");
      const ctx = ctxOf(signal);
      const [from, to] = [await fetchNode(ctx, a.from), await fetchNode(ctx, a.to)];
      const { rows, meta } = await run(ctx, "ex_path", { from: idNum(a.from), to: idNum(a.to) });
      const row = rows[0];
      const edges = row ? (row["rs"] as unknown[]).map(toEdge) : [];
      const provenance = ctx.rec.provenance({ route: ROUTES.path, params: { ...a }, storeSha256: storeSha256(), versionScope: "ALL_STORED_VERSIONS", content: returnedRegistrationContent({ edges }), grains: {} });
      const base = { from, to, maxHops: LIMITS.pathMaxHops, allowedTypes: PATH_RELATIONSHIP_TYPES, meta, provenance };
      // FS-14. The hop limit and the traversed types are returned separately (maxHops, allowedTypes).
      if (!row) return { ...base, found: false, nodes: [], edges: [], note: EXPLORE_NOTES.noStoredPath };
      return { ...base, found: true, nodes: (row["ns"] as unknown[]).map(toNode), edges, note: "One shortest path. Relationships were traversed in either direction, and each edge is shown in its stored direction. Other paths of equal length may exist." };
    },
    async concentration(a: z.infer<typeof ConcQuery>, signal: AbortSignal): Promise<ConcentrationResponse> {
      const ctx = ctxOf(signal);
      const total = await run(ctx, "ex_conc_total", {});
      const ranked = await run(ctx, "ex_conc_rank", { skip: a.offset, lim: a.limit });
      const totalEstablishments = Number(total.rows[0]?.["c"] ?? 0);
      const rows = ranked.rows.map((r) => ({ establishment: toNode(r["e"]), labelers: Number(r["labelers"]), labelVersionRows: Number(r["lvs"]), declarations: Number(r["decls"]), productNdcs: Number(r["ndcs"]), currentRegistrant: (r["registrant"] as string | null) ?? null }));
      // Every returned row carries currentRegistrant, the organization reached through REGISTERED_BY (or null).
      const provenance = ctx.rec.provenance({ route: ROUTES.concentration, params: { ...a }, storeSha256: storeSha256(), versionScope: "CURRENT", content: returnedRegistrationContent({ registrantRows: rows.length }), grains: GRAINS.concentration });
      return {
        snapshot: "current",
        grains: { ...CONC_GRAINS },
        rows,
        totalEstablishments, offset: a.offset, truncated: a.offset + ranked.rows.length < totalEstablishments,
        // MC-R2.3: FS-11, FS-12 and FS-01 (rows carry the current registrant: status level, V2-R2.2).
        caveats: [EXPLORE_NOTES.concentrationCounts, EXPLORE_NOTES.concentrationNotScore, SEMANTICS_NOTES.registration],
        meta: ranked.meta,
        provenance,
      };
    },
    async site(a: z.infer<typeof SiteQuery>, signal: AbortSignal): Promise<SiteDetailResponse> {
      const ctx = ctxOf(signal);
      const establishment = await fetchNode(ctx, a.id);
      if (establishment.label !== "Establishment") throw new ExploreError(400, "INVALID_REQUEST", "entity is not an establishment", [{ path: "id", message: "entity is not an establishment" }]);
      const { rows, meta } = await run(ctx, "ex_site_labelers", { id: idNum(a.id), lim: a.limit + 1 });
      // F-03: the total comes from a count template over the same match, never from the capped list.
      const count = await run(ctx, "ex_site_labelers_count", { id: idNum(a.id) });
      const labelers = rows.slice(0, a.limit).filter((r) => r["o"]).map((r) => ({ labeler: toNode(r["o"]), labelVersionRows: Number(r["lvs"]), productNdcs: Number(r["ndcs"]) }));
      const totalLabelers = Number(count.rows[0]?.["c"] ?? 0);
      // Labelers are reached through LABELED_BY; no registrant is returned. Identity properties of the site do not count.
      const provenance = ctx.rec.provenance({ route: ROUTES.site, params: { ...a }, storeSha256: storeSha256(), versionScope: "CURRENT", content: returnedRegistrationContent({}), grains: GRAINS.site });
      return { establishment, labelers, totalLabelers, truncated: labelers.length < totalLabelers, caveats: ["Labelers are listed from current label versions that declare this site as a manufacture location."], meta, provenance };
    },
    async temporalDocuments(a: z.infer<typeof TemporalListQuery>, signal: AbortSignal): Promise<TemporalDocumentsResponse> {
      const ctx = ctxOf(signal);
      const { rows, meta } = await run(ctx, "ex_temporal_docs", { skip: a.offset, lim: a.limit });
      const provenance = ctx.rec.provenance({ route: ROUTES.temporalDocuments, params: { ...a }, storeSha256: storeSha256(), versionScope: "ALL_STORED_VERSIONS", content: returnedRegistrationContent({}), grains: GRAINS.temporalDocuments });
      return { offset: a.offset, meta, documents: rows.map((r) => ({ key: nodeKey(Number(r["docId"])), setid: String(r["setid"]), versions: Number(r["n"]), labeler: (r["labeler"] as string | null) ?? null, product: (r["product"] as string | null) ?? null })), provenance };
    },
    async temporal(a: z.infer<typeof TemporalQuery>, signal: AbortSignal): Promise<TemporalResponse> {
      const ctx = ctxOf(signal);
      const { rows, meta } = await run(ctx, "ex_temporal_versions", { setid: a.setid });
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
      const first = versions[0];
      const last = versions[versions.length - 1];
      const firstSites = new Set((first?.sites ?? []).map((s) => s.duns));
      const lastSites = new Set((last?.sites ?? []).map((s) => s.duns));
      const changes = versions.length < 2
        ? { appearedInLater: [], absentFromLater: [], unchanged: [] }
        : { appearedInLater: [...lastSites].filter((d) => !firstSites.has(d)), absentFromLater: [...firstSites].filter((d) => !lastSites.has(d)), unchanged: [...firstSites].filter((d) => lastSites.has(d)) };
      // The comparison is the first and the last stored version. A one-version document is not a pair (TE-D: NOT_APPLICABLE).
      const scope = versions.length >= 2 && first && last
        ? { versionScope: "EXPLICIT_VERSION_PAIR" as const, versionPair: { earlier: first.key, later: last.key } }
        : { versionScope: "NOT_APPLICABLE" as const };
      // Sites carry stored identity properties only (name, DUNS); no registrant is returned.
      const provenance = ctx.rec.provenance({ route: ROUTES.temporal, params: { ...a }, storeSha256: storeSha256(), ...scope, content: returnedRegistrationContent({}), grains: GRAINS.temporal });
      return {
        setid: a.setid, documentKey: nodeKey(Number(rows[0]?.["docId"])), versions, changes,
        // FS-10 (TE-R5.4) and FS-19 (TE-R2.1, filled with the number of stored versions). The date note is not a catalogue statement.
        caveats: [
          "Publication and effective dates are separate source fields. Neither is a production date.",
          EXPLORE_NOTES.temporalDeclarationAbsence,
          fillStatement(EXPLORE_NOTES.temporalCoverage, { n: versions.length }),
        ],
        meta,
        provenance,
      };
    },
  };
}
export type ExploreService = ReturnType<typeof createExploreService>;
