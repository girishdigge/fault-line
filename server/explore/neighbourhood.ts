// NX-R3 neighbourhood summary, facets, first-ring assembly and group pages. No Cypher is built here; templates live in templates.ts.
import {
  ENTITY_LABELS, RELATIONSHIP_TYPES, type EntityLabel, type ExploreEdge, type ExploreNode, type RelationshipType,
} from "../../shared/explore/core.js";
import {
  NEIGHBOURHOOD_LIMITS, allocateFirstRing, compareBuckets, facetKindFor, signatureKey,
  type Facet, type FirstRing, type GroupSignature, type Operation, type SummaryBucket, OPERATIONS,
} from "../../shared/explore/neighbourhood.js";
import type { Params, Row } from "../relate/store.js";
import type { ExploreTemplateId } from "./templates.js";
import { nodeKey, toEdge, toNode } from "./serialize.js";

export type RunTemplate = (id: ExploreTemplateId, params: Params) => Promise<Row[]>;

const isLabel = (v: unknown): v is EntityLabel => (ENTITY_LABELS as readonly string[]).includes(v as string);
const isRel = (v: unknown): v is RelationshipType => (RELATIONSHIP_TYPES as readonly string[]).includes(v as string);
const isOperation = (v: unknown): v is Operation => (OPERATIONS as readonly string[]).includes(v as string);

/** Human title of a bucket. The labeler name is only known to the server (the signature carries its key). */
export function bucketTitle(s: GroupSignature, labelerName?: string | null): string {
  const base = `${s.type} ${s.direction === "out" ? "→" : "←"} ${s.neighbour}`;
  const f = s.facet;
  if (!f) return base;
  if (f.kind === "operation") return `${base} · ${f.value}`;
  if (f.kind === "current") return `${base} · ${f.value ? "current" : "earlier"} label versions`;
  return `${base} · ${f.operation} · ${f.labeler === null ? "labeler not stored" : `labeler ${labelerName ?? f.labeler}`}`;
}
const makeBucket = (signature: GroupSignature, count: number, labelerName?: string | null): SummaryBucket => ({ signature, sigKey: signatureKey(signature), title: bucketTitle(signature, labelerName), count });

/** Template and bound parameters for the facet summary of a bucket triple, or null when the triple has no facet. */
function facetSummaryFor(sig: GroupSignature): ExploreTemplateId | null {
  switch (facetKindFor(sig.type, sig.direction, sig.neighbour)) {
    case "operation+labeler": return "nx_summary_est_at";
    case "current": return "nx_summary_org_labeled";
    case "operation": return sig.type === "DECLARES" ? "nx_summary_lv_declares" : "nx_summary_product_for";
    default: return null;
  }
}
function facetBuckets(sig: GroupSignature, rows: readonly Row[]): SummaryBucket[] {
  const kind = facetKindFor(sig.type, sig.direction, sig.neighbour);
  const out: SummaryBucket[] = [];
  for (const r of rows) {
    const count = Number(r["c"]);
    let facet: Facet;
    let labeler: string | null | undefined;
    if (kind === "current") facet = { kind: "current", value: r["cur"] === true };
    else {
      const op = r["op"];
      if (!isOperation(op)) throw new Error("unexpected operation value");
      if (kind === "operation+labeler") {
        const oid = r["oid"];
        facet = { kind: "operation+labeler", operation: op, labeler: oid === null || oid === undefined ? null : nodeKey(Number(oid)) };
        labeler = (r["labeler"] as string | null | undefined) ?? null;
      } else facet = { kind: "operation", value: op };
    }
    out.push(makeBucket({ ...sig, facet }, count, labeler));
  }
  return out;
}

export interface SummaryResult { totalRelationships: number; buckets: SummaryBucket[]; bucketsTruncated: boolean }
/**
 * Buckets of a node: generic (type, direction, neighbour) buckets, with the facet split replacing the generic bucket where a facet exists.
 * Sorted in allocation order and cut to 40. `bucketsTruncated` is true when any query returned its sentinel row or the merged list exceeds 40.
 */
export async function summarise(run: RunTemplate, id: number, rels: readonly RelationshipType[]): Promise<SummaryResult> {
  const generic = await run("nx_summary_generic", { id, rels: [...rels] });
  let truncated = generic.length > NEIGHBOURHOOD_LIMITS.buckets;
  let total = 0;
  const merged: SummaryBucket[] = [];
  for (const r of generic.slice(0, NEIGHBOURHOOD_LIMITS.buckets)) {
    const t = r["t"], l = r["l"];
    if (!isRel(t) || !isLabel(l)) throw new Error("unexpected summary row");
    const sig: GroupSignature = { type: t, direction: r["out"] === true ? "out" : "in", neighbour: l, facet: null };
    const count = Number(r["c"]);
    total += count;
    const tpl = facetSummaryFor(sig);
    if (tpl) {
      const rows = await run(tpl, { id });
      const split = facetBuckets(sig, rows.slice(0, NEIGHBOURHOOD_LIMITS.buckets + 1));
      const sentinel = rows.length > NEIGHBOURHOOD_LIMITS.buckets;
      // A facet split that does not account for every relationship is not shown as complete: keep the generic bucket instead.
      if (split.length > 0 && (sentinel || split.reduce((a, b) => a + b.count, 0) === count)) {
        if (sentinel) truncated = true;
        merged.push(...split);
        continue;
      }
    }
    merged.push(makeBucket(sig, count));
  }
  merged.sort(compareBuckets);
  if (merged.length > NEIGHBOURHOOD_LIMITS.buckets) truncated = true;
  return { totalRelationships: total, buckets: merged.slice(0, NEIGHBOURHOOD_LIMITS.buckets), bucketsTruncated: truncated };
}

/** The page and count templates with bound parameters for a signature at a node. */
function groupPlan(id: number, sig: GroupSignature): { page: ExploreTemplateId; count: ExploreTemplateId; params: Params } {
  const f = sig.facet;
  if (f?.kind === "operation+labeler") return { page: "nx_group_est_at", count: "nx_count_est_at", params: { id, op: f.operation, lab: f.labeler === null ? -1 : Number(f.labeler.slice(1)) } };
  if (f?.kind === "current") return { page: "nx_group_org_labeled", count: "nx_count_org_labeled", params: { id, cur: f.value } };
  if (f?.kind === "operation") {
    return sig.type === "DECLARES"
      ? { page: "nx_group_lv_declares", count: "nx_count_lv_declares", params: { id, op: f.value } }
      : { page: "nx_group_product_for", count: "nx_count_product_for", params: { id, op: f.value } };
  }
  return { page: "nx_group_generic", count: "nx_count_generic", params: { id, t: sig.type, out: sig.direction === "out", l: sig.neighbour } };
}
export interface GroupResult { nodes: ExploreNode[]; edges: ExploreEdge[]; total: number }
/** One page of a group's members, and the group's total. Members are unique by key within and across pages (stable order, SKIP/LIMIT). */
export async function groupPage(run: RunTemplate, id: number, sig: GroupSignature, offset: number, limit: number, withTotal = true): Promise<GroupResult> {
  const plan = groupPlan(id, sig);
  const rows = await run(plan.page, { ...plan.params, skip: offset, lim: limit });
  const nodes = new Map<string, ExploreNode>();
  const edges = new Map<string, ExploreEdge>();
  for (const r of rows) {
    const m = toNode(r["m"]);
    nodes.set(m.key, m);
    const e = toEdge(r["r"]);
    edges.set(e.key, e);
  }
  const total = withTotal ? Number((await run(plan.count, plan.params))[0]?.["c"] ?? 0) : rows.length;
  return { nodes: [...nodes.values()], edges: [...edges.values()], total };
}

/** Allocates the first ring of a summary and fetches the members of its inline buckets. */
export async function firstRing(run: RunTemplate, id: number, buckets: readonly SummaryBucket[]): Promise<FirstRing> {
  const alloc = allocateFirstRing(buckets);
  const inline: FirstRing["inline"] = [];
  for (const b of alloc.inline) {
    const g = await groupPage(run, id, b.signature, 0, b.count, false);
    inline.push({ bucket: b.sigKey, nodes: g.nodes, edges: g.edges });
  }
  return { inline, groups: alloc.groups, deferred: alloc.deferred, slotsUsed: alloc.slotsUsed };
}
