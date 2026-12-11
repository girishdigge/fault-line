// Text content of node cards (DS-D§5.1). Pure: values come from the stored node, plus names of neighbours already loaded.
import type { EntityLabel, ExploreEdge, ExploreNode } from "../../../../../shared/explore.js";
import type { Facet, SummaryBucket } from "../../../../../shared/explore/neighbourhood.js";
export interface NodeContext {
  /** Declaration: the labeler and product names, when the loaded graph contains them. */
  labeler?: string | null; product?: string | null;
  /** Declaration: `setid8@v3` of its label version, when loaded. */
  labelRef?: string | null;
  /** SPLDocument: stored version count, when loaded. */
  versions?: number | null;
}
export interface CardText { typeLabel: string; title: string; subtitle: string }
export const TYPE_LABEL: Record<EntityLabel, string> = {
  Establishment: "ESTABLISHMENT", Organization: "ORGANIZATION", Product: "PRODUCT", LabelVersion: "LABEL VERSION", SPLDocument: "LABEL DOCUMENT",
  Declaration: "DECLARATION", Package: "PACKAGE", Ingredient: "INGREDIENT", Shortage: "SHORTAGE RECORD", Event: "EVENT",
};
export const PLURAL: Record<EntityLabel, string> = {
  Establishment: "establishments", Organization: "organizations", Product: "products", LabelVersion: "label versions", SPLDocument: "label documents",
  Declaration: "declarations", Package: "packages", Ingredient: "ingredients", Shortage: "shortage records", Event: "events",
};
const s = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const setid8 = (v: unknown): string | null => { const x = s(v); return x ? `${x.slice(0, 8)}…` : null; };
/** `current`, `earlier stored version`, or null when the stored flag is absent. */
export function labelVersionState(n: ExploreNode): "current" | "earlier stored version" | null {
  const c = n.properties["is_current"];
  return c === true ? "current" : c === false ? "earlier stored version" : null;
}
export function cardText(n: ExploreNode, ctx: NodeContext = {}): CardText {
  const typeLabel = TYPE_LABEL[n.label];
  const p = n.properties;
  switch (n.label) {
    case "LabelVersion": {
      const v = p["version"], pub = s(p["published"]);
      const title = v !== undefined && v !== null ? `v${String(v)}${pub ? ` · published ${pub}` : ""}` : n.title;
      const state = labelVersionState(n), id = setid8(p["setid"]);
      return { typeLabel, title, subtitle: [state, id ? `set ${id}` : null].filter((x) => x !== null).join(" · ") || n.subtitle };
    }
    case "SPLDocument":
      return { typeLabel, title: n.title, subtitle: ctx.versions != null ? `${ctx.versions} stored versions` : "" };
    case "Declaration": {
      // The establishment name (n.subtitle) is deliberately not repeated: the card's connection already shows it (DS-R5.3).
      const labeler = ctx.labeler ?? null, product = ctx.product ?? null;
      const known = labeler && product ? `${labeler} → ${product}` : labeler ? `${labeler} → product not loaded` : product ? `labeler not loaded → ${product}` : null;
      return { typeLabel, title: s(p["operation"]) ?? "declaration", subtitle: known ?? ctx.labelRef ?? "labeler and product not loaded" };
    }
    default:
      return { typeLabel, title: n.title, subtitle: n.subtitle };
  }
}
/** Neighbour names for Declaration and SPLDocument cards, read from the loaded edges only. Nothing is fetched or inferred. */
export function contexts(nodes: readonly ExploreNode[], edges: readonly ExploreEdge[]): Map<string, NodeContext> {
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const out = new Map<string, NodeContext>();
  const ctx = (k: string): NodeContext => { let c = out.get(k); if (!c) { c = {}; out.set(k, c); } return c; };
  const labelerOf = new Map<string, string>(); // LabelVersion key -> labeler name
  for (const e of edges) if (e.type === "LABELED_BY") { const o = byKey.get(e.target); if (o) labelerOf.set(e.source, o.title); }
  for (const e of edges) {
    const a = byKey.get(e.source), b = byKey.get(e.target);
    if (e.type === "FOR" && a?.label === "Declaration" && b) ctx(a.key).product = b.title;
    if (e.type === "DECLARES" && a?.label === "LabelVersion" && b?.label === "Declaration") {
      const c = ctx(b.key), l = labelerOf.get(a.key);
      if (l) c.labeler = l;
      const id = setid8(a.properties["setid"]), v = a.properties["version"];
      if (id) c.labelRef = `${id}@v${v === undefined ? "" : String(v)}`;
    }
  }
  // A document's version count is shown only when it is a stored property, never inferred from a partial load.
  for (const n of nodes) if (n.label === "SPLDocument") { const v = n.properties["versions"]; if (typeof v === "number") ctx(n.key).versions = v; }
  return out;
}
export function facetText(f: Facet | null): string {
  if (!f) return "all";
  if (f.kind === "operation") return f.value;
  if (f.kind === "operation+labeler") return f.labeler ? `${f.operation} · labeler ${f.labeler}` : `${f.operation} · no labeler`;
  return f.value ? "current" : "earlier stored versions";
}
export interface GroupText { typeLabel: "GROUP"; title: string; subtitle: string; loaded: string }
export function groupText(b: SummaryBucket, loaded: number): GroupText {
  const sig = b.signature;
  return {
    typeLabel: "GROUP", title: `${b.count} ${PLURAL[sig.neighbour]}`,
    subtitle: `${sig.type} ${sig.direction === "out" ? "→" : "←"} · ${facetText(sig.facet)}`,
    loaded: `loaded ${loaded} of ${b.count}`,
  };
}
