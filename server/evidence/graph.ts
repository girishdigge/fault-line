// Evidence graph from registry elements (requirements 10.1, 10.2; design §9).
// The five model tools return scalar columns, so after a run the server makes one deterministic, server-only query per
// (site, labeler) pair already present in inspect_product_declaration rows. It is a fixed parameterized template, never
// offered to the model and never reachable from the browser; its rows join the registry as a recorded call.
// The graph is then built only from registry node and relationship values: nothing from a finding, no inferred edge.
import type { GraphNodeValue, GraphRelationshipValue } from "../relate/values.js";
import type { Params, Row } from "../relate/store.js";
import type { Registry } from "./registry.js";
export const EVIDENCE_PATHS_TOOL = "evidence_paths";
/** Stored directions: LV-LABELED_BY->Org, LV-DECLARES->Declaration, Declaration-AT->Establishment, Establishment-REGISTERED_BY->Org. */
export const GRAPH_TEMPLATES = {
  [EVIDENCE_PATHS_TOOL]:
    "MATCH (lab:Organization {duns_s:$lab})<-[lb:LABELED_BY]-(lv:LabelVersion)-[dc:DECLARES]->(d:Declaration {operation:'manufacture'})-[at:AT]->(site:Establishment {duns_s:$site}) WHERE ($snap='asof_2024_09_25' AND lv.nc_asof) OR ($snap='current' AND lv.is_current) OPTIONAL MATCH (site)-[rb:REGISTERED_BY]->(reg:Organization) RETURN lab, lb, lv, dc, d, at, site, rb, reg ORDER BY lv.setid, lv.version LIMIT 25",
} as const;
/** Column order of one evidence row; also the order of a highlight path. */
export const PATH_FIELDS = ["lab", "lb", "lv", "dc", "d", "at", "site", "rb", "reg"] as const;
/** Index of the site in a path: elements after it are the REGISTERED_BY segment. */
export const SITE_INDEX = 6;
/** Bounds the number of path queries (and so the graph size) per investigation. */
export const MAX_PATH_QUERIES = 4;
const SNAPSHOTS = new Set(["asof_2024_09_25", "current"]);
const DUNS = /^\d{9}$/;
export type PathExecutor = (templateId: string, params: Params, signal: AbortSignal) => Promise<Row[]>;
export interface PathQuery {
  site: string;
  lab: string;
  snap: string;
}
/** Distinct (site, labeler, snapshot) triples taken from successful inspect_product_declaration calls, in call order. */
export function evidencePathQueries(reg: Registry): PathQuery[] {
  const out: PathQuery[] = [];
  const seen = new Set<string>();
  for (const call of reg.callsOf("inspect_product_declaration")) {
    const site = call.args["site_duns"];
    const snap = call.args["snapshot"];
    if (typeof site !== "string" || !DUNS.test(site) || typeof snap !== "string" || !SNAPSHOTS.has(snap)) continue;
    const labs = typeof call.args["labeler_duns"] === "string" ? [call.args["labeler_duns"]] : call.rows.map((r) => r["labeler_duns"]);
    for (const lab of labs) {
      if (typeof lab !== "string" || !DUNS.test(lab)) continue;
      const key = `${site}|${lab}|${snap}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ site, lab, snap });
    }
  }
  return out.slice(0, MAX_PATH_QUERIES);
}
/** Runs the evidence-path template for each query and records the rows. Returns the call indexes added. */
export async function addEvidencePaths(reg: Registry, exec: PathExecutor, signal: AbortSignal): Promise<number[]> {
  const added: number[] = [];
  for (const q of evidencePathQueries(reg)) {
    signal.throwIfAborted();
    const params: Params = { site: q.site, lab: q.lab, snap: q.snap };
    const rows = await exec(EVIDENCE_PATHS_TOOL, params, signal);
    added.push(reg.addDeterministic(EVIDENCE_PATHS_TOOL, { site_duns: q.site, labeler_duns: q.lab, snapshot: q.snap }, rows));
  }
  return added;
}
export interface GraphPayloadBody {
  nodes: GraphNodeValue[];
  edges: GraphRelationshipValue[];
  /** Element ids of each evidence row in PATH_FIELDS order (null where the OPTIONAL MATCH found nothing). */
  paths: (string | null)[][];
}
/**
 * Nodes are every registry node value. Edges are registry relationship values whose start and end nodes are both
 * drawn; nothing else can become an edge. Paths come from evidence_paths rows and reference only drawn elements.
 */
export function buildGraph(reg: Registry): GraphPayloadBody {
  const nodes = reg.elements.filter((e): e is GraphNodeValue => e.kind === "node");
  const ids = new Set(nodes.map((n) => n.elementId));
  const edges = reg.elements.filter((e): e is GraphRelationshipValue => e.kind === "relationship" && ids.has(e.startElementId) && ids.has(e.endElementId));
  for (const e of edges) ids.add(e.elementId);
  const paths: (string | null)[][] = [];
  for (const call of reg.calls) {
    if (!call.ok || call.tool !== EVIDENCE_PATHS_TOOL) continue;
    for (const row of call.rows) {
      const p = PATH_FIELDS.map((f) => {
        const v = row[f] as { elementId?: unknown } | null | undefined;
        return typeof v?.elementId === "string" && ids.has(v.elementId) ? v.elementId : null;
      });
      if (p.some((x) => x !== null)) paths.push(p);
    }
  }
  return { nodes, edges, paths };
}
