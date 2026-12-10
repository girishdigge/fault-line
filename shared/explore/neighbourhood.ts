// Neighbourhood contracts (NX-D§2), the group-signature grammar (NX-D§3) and the first-ring allocation (NX-D§6.3). Pure; shared by server and web.
import { ENTITY_LABELS, RELATIONSHIP_TYPES, type EntityLabel, type ExploreEdge, type ExploreNode, type RelationshipType } from "./core.js";
import type { Provenance } from "./provenance.js";
/** The closed set of 10 declaration operations in the store. */
export const OPERATIONS = ["manufacture", "analysis", "pack", "label", "sterilize", "api manufacture", "relabel", "repack", "human drug compounding outsourcing facility", "distribute"] as const;
export type Operation = (typeof OPERATIONS)[number];
export type Facet =
  | { kind: "operation"; value: Operation }
  | { kind: "operation+labeler"; operation: Operation; labeler: string | null }
  | { kind: "current"; value: boolean };
export interface GroupSignature { type: RelationshipType; direction: "in" | "out"; neighbour: EntityLabel; facet: Facet | null }
export interface SummaryBucket { signature: GroupSignature; sigKey: string; title: string; count: number }
export interface FirstRing { inline: { bucket: string; nodes: ExploreNode[]; edges: ExploreEdge[] }[]; groups: SummaryBucket[]; deferred: SummaryBucket[]; slotsUsed: number }
export interface NeighbourhoodSummary { center: ExploreNode; totalRelationships: number; buckets: SummaryBucket[]; bucketsTruncated: boolean; firstRing: FirstRing; provenance: Provenance }
export interface GroupPage { group: string; nodes: ExploreNode[]; edges: ExploreEdge[]; total: number; offset: number; returned: number; truncated: boolean; provenance: Provenance }

/** Limits (NX-D§3, NX-D§6.3). */
export const NEIGHBOURHOOD_LIMITS = { buckets: 40, firstRingSlots: 24, inlineMax: 8, groupPageMax: 50 } as const;

// ---- Signature grammar: t=<TYPE>;d=<in|out>;l=<Label>[;op=<slug>][;lab=<nKey|none>][;cur=<0|1>] ----
const slugOf = (op: Operation): string => op.replace(/ /g, "-");
const OP_BY_SLUG = new Map<string, Operation>(OPERATIONS.map((o) => [slugOf(o), o]));
const NKEY = /^n\d{1,9}$/;
/** The facet kind a (type, direction, neighbour) triple supports, or null when the triple has no facet. */
export function facetKindFor(type: RelationshipType, direction: "in" | "out", neighbour: EntityLabel): Facet["kind"] | null {
  if (type === "AT" && direction === "in" && neighbour === "Declaration") return "operation+labeler";
  if (((type === "DECLARES" && direction === "out") || (type === "FOR" && direction === "in")) && neighbour === "Declaration") return "operation";
  if (type === "LABELED_BY" && direction === "in" && neighbour === "LabelVersion") return "current";
  return null;
}
/** Canonical signature string. Fields appear in the grammar's fixed order. */
export function signatureKey(s: GroupSignature): string {
  const parts = [`t=${s.type}`, `d=${s.direction}`, `l=${s.neighbour}`];
  const f = s.facet;
  if (f?.kind === "operation") parts.push(`op=${slugOf(f.value)}`);
  else if (f?.kind === "operation+labeler") parts.push(`op=${slugOf(f.operation)}`, `lab=${f.labeler ?? "none"}`);
  else if (f?.kind === "current") parts.push(`cur=${f.value ? 1 : 0}`);
  return parts.join(";");
}
export type ParsedSignature = { ok: true; signature: GroupSignature } | { ok: false; message: string };
/**
 * Strict parse. Enum tokens only, fixed field order, no repeats, no unknown keys, and the facet must fit the triple.
 * Never throws; the route maps `ok: false` to 400.
 */
export function parseSignature(input: string): ParsedSignature {
  const bad = (message: string): ParsedSignature => ({ ok: false, message });
  if (input.length === 0 || input.length > 160) return bad("signature has an invalid length");
  const kv = new Map<string, string>();
  const order: string[] = [];
  for (const part of input.split(";")) {
    const i = part.indexOf("=");
    if (i <= 0) return bad("signature tokens must look like key=value");
    const k = part.slice(0, i), v = part.slice(i + 1);
    if (kv.has(k)) return bad(`duplicate key ${k}`);
    kv.set(k, v);
    order.push(k);
  }
  const rank = ["t", "d", "l", "op", "lab", "cur"];
  for (const k of order) if (!rank.includes(k)) return bad(`unknown key ${k}`);
  if (order.some((k, i) => i > 0 && rank.indexOf(k) < rank.indexOf(order[i - 1] as string))) return bad("keys are out of order");
  const t = kv.get("t"), d = kv.get("d"), l = kv.get("l");
  if (t === undefined || !(RELATIONSHIP_TYPES as readonly string[]).includes(t)) return bad("t must be a relationship type");
  if (d !== "in" && d !== "out") return bad("d must be in or out");
  if (l === undefined || !(ENTITY_LABELS as readonly string[]).includes(l)) return bad("l must be an entity label");
  const type = t as RelationshipType, neighbour = l as EntityLabel;
  const op = kv.get("op"), lab = kv.get("lab"), cur = kv.get("cur");
  let facet: Facet | null = null;
  if (op !== undefined || lab !== undefined || cur !== undefined) {
    const kind = facetKindFor(type, d, neighbour);
    if (kind === null) return bad("this relationship group has no facet");
    if (kind === "current") {
      if (op !== undefined || lab !== undefined || cur === undefined || (cur !== "0" && cur !== "1")) return bad("cur must be 0 or 1");
      facet = { kind, value: cur === "1" };
    } else {
      if (cur !== undefined || op === undefined) return bad("op is required for this group");
      const operation = OP_BY_SLUG.get(op);
      if (!operation) return bad("op is not a stored operation");
      if (kind === "operation") {
        if (lab !== undefined) return bad("lab does not apply to this group");
        facet = { kind, value: operation };
      } else {
        if (lab === undefined || (lab !== "none" && !NKEY.test(lab))) return bad("lab must be an entity key or none");
        facet = { kind, operation, labeler: lab === "none" ? null : lab };
      }
    }
  }
  return { ok: true, signature: { type, direction: d, neighbour, facet } };
}

// ---- First-ring allocation (NX-D§6.3) ----
const TYPE_PRIORITY: Record<RelationshipType, number> = { REGISTERED_BY: 0, AFFECTED: 1, LABELED_BY: 2, HAS_VERSION: 3, NEXT_VERSION: 4, DECLARES: 5, AT: 6, FOR: 7, LISTS: 8, CONTAINS: 9, HAS_PACKAGE: 10, FOR_PACKAGE: 11 };
const operationOf = (s: GroupSignature): string | null => (s.facet?.kind === "operation" ? s.facet.value : s.facet?.kind === "operation+labeler" ? s.facet.operation : null);
const operationPriority = (s: GroupSignature): number => { const o = operationOf(s); return o === "manufacture" ? 0 : o === "api manufacture" ? 1 : 2; };
const cmpStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** Allocation order: (typePriority, operationPriority, -count, sigKey). */
export const compareBuckets = (a: SummaryBucket, b: SummaryBucket): number =>
  TYPE_PRIORITY[a.signature.type] - TYPE_PRIORITY[b.signature.type] || operationPriority(a.signature) - operationPriority(b.signature) || b.count - a.count || cmpStr(a.sigKey, b.sigKey);
export interface FirstRingAllocation { inline: SummaryBucket[]; groups: SummaryBucket[]; deferred: SummaryBucket[]; slotsUsed: number }
/** Pure. A bucket of at most 8 relationships that fits is drawn inline, otherwise as one group, otherwise it is deferred. */
export function allocateFirstRing(buckets: readonly SummaryBucket[], slots: number = NEIGHBOURHOOD_LIMITS.firstRingSlots): FirstRingAllocation {
  const out: FirstRingAllocation = { inline: [], groups: [], deferred: [], slotsUsed: 0 };
  let remaining = slots;
  for (const b of [...buckets].sort(compareBuckets)) {
    if (b.count <= NEIGHBOURHOOD_LIMITS.inlineMax && b.count <= remaining) { out.inline.push(b); remaining -= b.count; }
    else if (remaining >= 1) { out.groups.push(b); remaining -= 1; }
    else out.deferred.push(b);
  }
  out.slotsUsed = slots - remaining;
  return out;
}
