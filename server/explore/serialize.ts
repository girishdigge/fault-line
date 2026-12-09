// Store values -> explorer DTOs. Nothing is invented: unknown shapes are rejected, dates become ISO strings.
import { ENTITY_LABELS, RELATIONSHIP_MEANING, RELATIONSHIP_TYPES, type EntityLabel, type ExploreEdge, type ExploreNode, type RelationshipType } from "../../shared/explore.js";
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
/** Date values arrive as {year, month, day} objects (optionally class-tagged). */
export function normaliseValue(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(normaliseValue);
  if (!isRec(v)) return v;
  const y = v["year"], m = v["month"], d = v["day"];
  if (typeof y === "number" && typeof m === "number" && typeof d === "number") return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, normaliseValue(x)]));
}
export const nodeKey = (id: number | string): string => `n${id}`;
export const edgeKey = (id: number | string): string => `r${id}`;
const idOf = (elementId: unknown): string => {
  const m = /(\d+)$/.exec(String(elementId));
  if (!m) throw new Error("unrecognised element id");
  return m[1] as string;
};
function titles(label: EntityLabel, p: Rec): { title: string; subtitle: string } {
  const duns = str(p["duns_s"]);
  switch (label) {
    case "Establishment": return { title: str(p["decrs_name"]) ?? str(p["declared_name"]) ?? `DUNS ${duns ?? "unknown"}`, subtitle: `DUNS ${duns ?? "n/a"}${str(p["fei"]) ? ` · FEI ${str(p["fei"])}` : ""}` };
    case "Organization": return { title: str(p["name"]) ?? `DUNS ${duns ?? "unknown"}`, subtitle: `DUNS ${duns ?? "n/a"}` };
    case "Product": return { title: str(p["name"]) ?? "Unnamed product", subtitle: `NDC ${str(p["ndc_s"]) ?? "n/a"}` };
    case "LabelVersion": return { title: `Label v${String(p["version"] ?? "?")}`, subtitle: `set ${(str(p["setid"]) ?? "n/a").slice(0, 8)}…` };
    case "SPLDocument": return { title: `Set ${(str(p["setid"]) ?? "n/a").slice(0, 8)}…`, subtitle: "SPL document" };
    case "Declaration": return { title: `${str(p["operation"]) ?? "declaration"} declaration`, subtitle: str(p["declared_name"]) ?? "declared name unavailable" };
    case "Package": return { title: `Package ${str(p["ndc_s"]) ?? "n/a"}`, subtitle: "package NDC" };
    case "Ingredient": return { title: str(p["name"]) ?? "Ingredient", subtitle: "ingredient" };
    case "Shortage": return { title: str(p["generic_name"]) ?? "Shortage record", subtitle: `posted ${String(normaliseValue(p["posted"]) ?? "n/a")}` };
    case "Event": return { title: str(p["name"]) ?? "Event", subtitle: str(p["eid_s"]) ?? "event" };
  }
}
export function toNode(value: unknown): ExploreNode {
  if (!isRec(value) || value["kind"] !== "node" || !isRec(value["properties"])) throw new Error("value is not a node");
  const label = (value["labels"] as string[])[0] as EntityLabel;
  if (!ENTITY_LABELS.includes(label)) throw new Error(`unexpected node label ${String(label)}`);
  const properties = normaliseValue(value["properties"]) as Rec;
  return { key: nodeKey(idOf(value["elementId"])), label, ...titles(label, properties), properties };
}
export function toEdge(value: unknown): ExploreEdge {
  if (!isRec(value) || value["kind"] !== "relationship") throw new Error("value is not a relationship");
  const type = value["type"] as RelationshipType;
  if (!RELATIONSHIP_TYPES.includes(type)) throw new Error(`unexpected relationship type ${String(type)}`);
  return {
    key: edgeKey(idOf(value["elementId"])), type, source: nodeKey(idOf(value["startElementId"])), target: nodeKey(idOf(value["endElementId"])),
    meaning: RELATIONSHIP_MEANING[type], properties: normaliseValue(value["properties"]) as Rec,
  };
}
