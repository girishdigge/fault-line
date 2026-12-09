// Pure graph view model (requirements 10.1-10.4; design §9). Input is the /api/investigations/:id/graph payload, which
// holds only registry elements. Nothing here creates an element: an edge is drawn only when both of its stored
// endpoints are drawn nodes, and it always runs from startElementId to endElementId.
export interface GraphNode {
  kind: "node";
  elementId: string;
  labels: string[];
  properties: Record<string, unknown>;
}
export interface GraphEdge {
  kind: "relationship";
  elementId: string;
  type: string;
  startElementId: string;
  endElementId: string;
  properties: Record<string, unknown>;
}
export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Element ids per evidence row: lab, LABELED_BY, lv, DECLARES, d, AT, site, REGISTERED_BY, reg. */
  paths: (string | null)[][];
}
export type NodeRole = "labeler" | "LabelVersion" | "Declaration" | "Establishment" | "registrant" | "other";
/** Left-to-right layers: Organization ← LabelVersion → Declaration → Establishment → Organization. */
export const COLUMN: Record<NodeRole, number> = { labeler: 0, LabelVersion: 1, Declaration: 2, Establishment: 3, registrant: 4, other: 5 };
export const NODE_W = 160;
export const NODE_H = 52;
export const COL_STEP = 250;
export const ROW_STEP = 84;
/** Index of the site in a path; later entries are the REGISTERED_BY segment. */
const SITE_INDEX = 6;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
function isNode(v: unknown): v is GraphNode {
  return isRec(v) && v["kind"] === "node" && typeof v["elementId"] === "string" && Array.isArray(v["labels"]) && isRec(v["properties"]);
}
function isEdge(v: unknown): v is GraphEdge {
  return (
    isRec(v) && v["kind"] === "relationship" && typeof v["elementId"] === "string" && typeof v["type"] === "string" &&
    typeof v["startElementId"] === "string" && typeof v["endElementId"] === "string" && isRec(v["properties"])
  );
}
/** Validates the payload shape and keeps only edges whose two endpoints are nodes in the same payload. */
export function readGraph(payload: { nodes: unknown[]; edges: unknown[]; paths?: unknown }): GraphData {
  const nodes: GraphNode[] = [];
  const seen = new Set<string>();
  for (const n of payload.nodes) {
    if (!isNode(n) || seen.has(n.elementId)) continue;
    seen.add(n.elementId);
    nodes.push(n);
  }
  const edges: GraphEdge[] = [];
  for (const e of payload.edges) {
    if (!isEdge(e) || seen.has(e.elementId) || !seen.has(e.startElementId) || !seen.has(e.endElementId)) continue;
    seen.add(e.elementId);
    edges.push(e);
  }
  const paths = Array.isArray(payload.paths)
    ? payload.paths.filter(Array.isArray).map((p: unknown[]) => p.map((x) => (typeof x === "string" && seen.has(x) ? x : null)))
    : [];
  return { nodes, edges, paths };
}
export function roleOf(n: GraphNode, edges: readonly GraphEdge[]): NodeRole {
  const label = n.labels[0];
  if (label === "Organization") {
    if (edges.some((e) => e.type === "LABELED_BY" && e.endElementId === n.elementId)) return "labeler";
    return "registrant";
  }
  return label === "LabelVersion" || label === "Declaration" || label === "Establishment" ? label : "other";
}
const str = (v: unknown): string | null => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);
export function nodeLabel(n: GraphNode, role: NodeRole): string {
  const p = n.properties;
  switch (role) {
    case "labeler":
    case "registrant":
      return str(p["name"]) ?? `DUNS ${str(p["duns_s"]) ?? "?"}`;
    case "LabelVersion":
      return `${(str(p["setid"]) ?? "?").slice(0, 8)}… v${str(p["version"]) ?? "?"}`;
    case "Declaration":
      return `Declaration · ${str(p["operation"]) ?? "?"}`;
    case "Establishment":
      return `${str(p["decrs_name"]) ?? str(p["declared_name"]) ?? "Establishment"} · DUNS ${str(p["duns_s"]) ?? "?"}`;
    default:
      return n.labels.join(":");
  }
}
export const ROLE_TITLE: Record<NodeRole, string> = {
  labeler: "Labeler",
  LabelVersion: "Label version",
  Declaration: "Declaration",
  Establishment: "Establishment",
  registrant: "Current registrant",
  other: "Node",
};
export interface LaidOutNode {
  node: GraphNode;
  role: NodeRole;
  label: string;
  x: number;
  y: number;
}
export interface LaidOutEdge {
  edge: GraphEdge;
  sourceHandle: "r-s" | "l-s";
  targetHandle: "l-t" | "r-t";
}
/** Layered layout. Nodes keep path order inside a column, so each label version lines up with its declaration. */
export function layout(g: GraphData): { nodes: LaidOutNode[]; edges: LaidOutEdge[] } {
  const order = new Map<string, number>();
  g.paths.forEach((p, i) => p.forEach((id) => id !== null && !order.has(id) && order.set(id, i)));
  const byCol = new Map<number, LaidOutNode[]>();
  for (const n of g.nodes) {
    const role = roleOf(n, g.edges);
    const col = COLUMN[role];
    const list = byCol.get(col) ?? [];
    list.push({ node: n, role, label: nodeLabel(n, role), x: col * COL_STEP, y: 0 });
    byCol.set(col, list);
  }
  const nodes: LaidOutNode[] = [];
  for (const list of byCol.values()) {
    list.sort((a, b) => (order.get(a.node.elementId) ?? Infinity) - (order.get(b.node.elementId) ?? Infinity));
    list.forEach((n, i) => {
      n.y = (i - (list.length - 1) / 2) * ROW_STEP - NODE_H / 2;
      nodes.push(n);
    });
  }
  const col = new Map(nodes.map((n) => [n.node.elementId, COLUMN[n.role]]));
  const edges = g.edges.map((e): LaidOutEdge => {
    // Direction-aware handles: leave the start node on the side that faces the end node.
    const forward = (col.get(e.startElementId) ?? 0) <= (col.get(e.endElementId) ?? 0);
    return { edge: e, sourceHandle: forward ? "r-s" : "l-s", targetHandle: forward ? "l-t" : "r-t" };
  });
  return { nodes, edges };
}
/**
 * Elements lit by a selection. Selecting an element lights every evidence path that contains it. Within the
 * REGISTERED_BY segment (site's current registrant), only that segment lights, so a registrant never lights
 * label-version paths it is not part of. An element outside every path lights alone. null means nothing selected.
 */
export function litElements(g: GraphData, selected: string | null): Set<string> | null {
  if (selected === null) return null;
  const lit = new Set<string>([selected]);
  for (const p of g.paths) {
    const i = p.indexOf(selected);
    if (i < 0) continue;
    for (const id of i <= SITE_INDEX ? p : p.slice(SITE_INDEX)) if (id !== null) lit.add(id);
  }
  return lit;
}
/** Dates come from the store as `{kind: "CypherDate", year, month, day}`; shown as YYYY-MM-DD. */
export function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "unknown";
  if (isRec(v) && typeof v["year"] === "number" && typeof v["month"] === "number" && typeof v["day"] === "number") {
    return `${String(v["year"]).padStart(4, "0")}-${String(v["month"]).padStart(2, "0")}-${String(v["day"]).padStart(2, "0")}`;
  }
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
/** Properties never shown in the inspector: `stored_date` must not read as a disruption date (requirement 9.5). */
export const HIDDEN_PROPERTIES = new Set(["stored_date"]);

/** Plain-language reading of each stored relationship type, in stored direction. Fixed wording; never model-authored. */
export const EDGE_EXPLANATION: Record<string, string> = {
  LABELED_BY: "label version → labeler (the company named on the label)",
  DECLARES: "label version → manufacturing declaration",
  AT: "declaration → physical establishment (the site)",
  REGISTERED_BY: "establishment → current registrant (current registration, not ownership)",
};
export interface EdgeTypeSummary {
  type: string;
  count: number;
  explanation: string | null;
}
/** One row per relationship type actually present in the graph payload, with its count. Nothing is listed that was not returned. */
export function edgeTypeSummary(g: GraphData): EdgeTypeSummary[] {
  const counts = new Map<string, number>();
  for (const e of g.edges) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  return [...counts.entries()].map(([type, count]) => ({ type, count, explanation: EDGE_EXPLANATION[type] ?? null }));
}
