// Value conversion for Relate results (design §3).
// bigint -> number when |v| <= 2^53, else string. Nodes and relationships are captured as plain objects.
const MAX_EXACT = 2n ** 53n;

export interface GraphNodeValue {
  kind: "node";
  elementId: string;
  labels: string[];
  properties: Record<string, unknown>;
}
export interface GraphRelationshipValue {
  kind: "relationship";
  elementId: string;
  type: string;
  startElementId: string;
  endElementId: string;
  properties: Record<string, unknown>;
}

export function convertBigint(v: bigint): number | string {
  return v <= MAX_EXACT && v >= -MAX_EXACT ? Number(v) : v.toString();
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function convertProps(props: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (isObject(props)) for (const [k, v] of Object.entries(props)) out[k] = convertValue(v);
  return out;
}

export function convertValue(v: unknown): unknown {
  if (typeof v === "bigint") return convertBigint(v);
  if (Array.isArray(v)) return v.map(convertValue);
  if (!isObject(v)) return v;
  const o = v as Record<string, unknown>;
  if (o["kind"] === "node" && typeof o["elementId"] === "string") {
    return {
      kind: "node",
      elementId: o["elementId"],
      labels: [...(o["labels"] as string[])],
      properties: convertProps(o["properties"]),
    } satisfies GraphNodeValue;
  }
  if (o["kind"] === "relationship" && typeof o["elementId"] === "string") {
    return {
      kind: "relationship",
      elementId: o["elementId"],
      type: o["type"] as string,
      startElementId: o["startElementId"] as string,
      endElementId: o["endElementId"] as string,
      properties: convertProps(o["properties"]),
    } satisfies GraphRelationshipValue;
  }
  const proto: unknown = Object.getPrototypeOf(o);
  if (proto !== Object.prototype && proto !== null) {
    // Temporal, point and vector classes: keep their fields, tagged with the class name.
    return { kind: o.constructor.name, ...(convertProps(o) as object) };
  }
  return convertProps(o);
}

export function convertRow(row: Record<string, unknown>): Record<string, unknown> {
  return convertProps(row);
}
