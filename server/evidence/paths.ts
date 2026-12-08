// Connected-path validator, rule V6 (design §7; requirements 5.6, 9.5). Port of spike S6R8 G-01..G-11
// (Rev 2 file 03 §2-4). A relational claim is grounded only by an unbroken chain of registry elements that lie in the
// claim's cited rows, with the stored node labels and relationship directions. It only ever rejects: it never adds,
// merges or infers a relationship, and the stored direction is used, not the brief's "Product -FOR-> Declaration".
import type { GraphNodeValue, GraphRelationshipValue } from "../relate/values.js";
import type { GraphElement, Registry } from "./registry.js";

export type NodeStep = { node: string; props?: Record<string, unknown> };
export type RelStep = { rel: string; dir: ">" | "<" };
export type TemplateStep = NodeStep | RelStep;
export type PathTemplate = readonly TemplateStep[];

/** (Organization labeler) <-LABELED_BY- (LabelVersion) -DECLARES-> (Declaration manufacture) -AT-> (Establishment). */
export const SITE_DECLARATION: PathTemplate = [
  { node: "Organization" }, { rel: "LABELED_BY", dir: "<" }, { node: "LabelVersion" }, { rel: "DECLARES", dir: ">" },
  { node: "Declaration", props: { operation: "manufacture" } }, { rel: "AT", dir: ">" }, { node: "Establishment" },
];
/** Stored direction: (Declaration)-[:FOR]->(Product). The store has no `Product -FOR-> Declaration` edge. */
export const DECLARATION_PRODUCT: PathTemplate = [
  { node: "Declaration", props: { operation: "manufacture" } }, { rel: "FOR", dir: ">" }, { node: "Product" },
];
export const SITE_REGISTRANT: PathTemplate = [{ node: "Establishment" }, { rel: "REGISTERED_BY", dir: ">" }, { node: "Organization" }];
export const EVENT_LINK: PathTemplate = [{ node: "Event" }, { rel: "AFFECTED", dir: ">" }, { node: "Establishment" }];

/** The snapshot flag a label version must carry for each snapshot. */
export const SNAPSHOT_FLAG = { asof_2024_09_25: "nc_asof", current: "is_current" } as const;
export type Snapshot = keyof typeof SNAPSHOT_FLAG;

export interface CitedRow {
  call: number;
  row: number;
}
export interface PathCheck {
  ok: boolean;
  reasons: string[];
}
export interface ClaimCheck {
  /** `DECLARED` etc. when accepted; `UNKNOWN` otherwise. */
  status: "UNKNOWN" | "DECLARED" | "REGISTERED_CURRENTLY" | "EVENT_REPORTED";
  accepted: boolean;
  reasons: string[];
  /** The cited rows, kept only when accepted. */
  evidence: CitedRow[];
}

function isElement(v: unknown): v is GraphElement {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (o["kind"] === "node" || o["kind"] === "relationship") && typeof o["elementId"] === "string";
}
function collectIds(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) for (const v of value) collectIds(v, out);
  else if (isElement(value)) out.add(value.elementId);
}
/** ElementIds of every node and relationship in the cited rows. */
export function citedElementIds(reg: Registry, evidence: readonly CitedRow[]): { ids: Set<string>; reasons: string[] } {
  const ids = new Set<string>();
  const reasons: string[] = [];
  for (const { call, row } of evidence) {
    const r = reg.getRow(call, row);
    if (!r) {
      reasons.push(`evidence call ${call} row ${row} does not exist`);
      continue;
    }
    for (const v of Object.values(r)) collectIds(v, ids);
  }
  return { ids, reasons };
}

const isNodeStep = (t: TemplateStep): t is NodeStep => "node" in t;
const asNode = (e: GraphElement | undefined): GraphNodeValue | undefined => (e?.kind === "node" ? e : undefined);
const asRel = (e: GraphElement | undefined): GraphRelationshipValue | undefined => (e?.kind === "relationship" ? e : undefined);

/**
 * Checks `chain` (alternating elementIds n0, r0, n1, r1, ...) against a template: length and alternation, every element
 * in the registry and in the cited rows, node labels and required properties, relationship types, and each
 * relationship's stored start/end equal to its neighbours in the template direction.
 */
export function validateChain(reg: Registry, chain: readonly string[] | null, template: PathTemplate, evidence: readonly CitedRow[]): PathCheck {
  if (!chain || chain.length !== template.length) return { ok: false, reasons: ["chain length does not match template"] };
  const cited = citedElementIds(reg, evidence);
  const reasons = [...cited.reasons];
  template.forEach((t, i) => {
    const id = chain[i] as string;
    const el = reg.getElement(id);
    if (!el) {
      reasons.push(`element ${i} (${id}) is not from any Relate result`);
      return;
    }
    if (!cited.ids.has(id)) reasons.push(`element ${i} (${id}) is not in the cited evidence rows`);
    if (isNodeStep(t)) {
      const n = asNode(el);
      if (!n || !n.labels.includes(t.node)) {
        reasons.push(`element ${i} is not a ${t.node} node`);
        return;
      }
      for (const [k, v] of Object.entries(t.props ?? {})) {
        if (n.properties[k] !== v) reasons.push(`element ${i} ${k}=${String(n.properties[k])} (required ${String(v)})`);
      }
    } else {
      const r = asRel(el);
      if (!r || r.type !== t.rel) {
        reasons.push(`element ${i} is not a ${t.rel} relationship`);
        return;
      }
      const left = chain[i - 1];
      const right = chain[i + 1];
      const [s, e] = t.dir === ">" ? [left, right] : [right, left];
      if (r.startElementId !== s || r.endElementId !== e) {
        reasons.push(`element ${i} ${t.rel} does not connect ${t.dir === ">" ? "left to right" : "right to left"} in stored direction`);
      }
    }
  });
  return { ok: reasons.length === 0, reasons };
}

export interface SiteDeclarationClaim {
  labeler_duns: string;
  site_duns: string;
  snapshot: Snapshot;
  chain: string[] | null;
  evidence: CitedRow[];
  /** Product NDC for an NDC-specific claim. Needs `product`. */
  ndc?: string;
  /** Declaration -FOR-> Product chain, starting at the same Declaration as the site chain. */
  product?: { chain: string[] | null; evidence: CitedRow[] };
}

function finish(status: ClaimCheck["status"], reasons: string[], evidence: CitedRow[]): ClaimCheck {
  const accepted = reasons.length === 0;
  return { status: accepted ? status : "UNKNOWN", accepted, reasons, evidence: accepted ? evidence : [] };
}

/** Labeler-site manufacturing declaration, with identity, snapshot flag and optional NDC checks. */
export function validateSiteDeclarationClaim(reg: Registry, claim: SiteDeclarationClaim): ClaimCheck {
  const r = validateChain(reg, claim.chain, SITE_DECLARATION, claim.evidence);
  const reasons = [...r.reasons];
  if (r.ok && claim.chain) {
    const [lab, , lv, , decl, , site] = claim.chain.map((id) => asNode(reg.getElement(id)));
    if (lab?.properties["duns_s"] !== claim.labeler_duns) reasons.push("labeler identity mismatch");
    if (site?.properties["duns_s"] !== claim.site_duns) reasons.push("establishment identity mismatch");
    // The snapshot flag is enforced: the as-of snapshot needs nc_asof, `current` needs is_current.
    const flag = SNAPSHOT_FLAG[claim.snapshot] as string | undefined;
    if (!flag || lv?.properties[flag] !== true) {
      reasons.push(`label version ${String(lv?.properties["lvid"])} is not in snapshot ${claim.snapshot}`);
    }
    if (claim.ndc !== undefined) {
      if (!claim.product) reasons.push("product: no Declaration -FOR-> Product chain given");
      else {
        const pr = validateChain(reg, claim.product.chain, DECLARATION_PRODUCT, claim.product.evidence);
        reasons.push(...pr.reasons.map((x) => `product: ${x}`));
        if (pr.ok && claim.product.chain) {
          if (claim.product.chain[0] !== decl?.elementId) reasons.push("product: FOR starts at a different declaration than the site path");
          const prod = asNode(reg.getElement(claim.product.chain[2] as string));
          if (prod?.properties["ndc_s"] !== claim.ndc) reasons.push(`product: NDC ${String(prod?.properties["ndc_s"])} is not the claimed ${claim.ndc}`);
        }
      }
    }
  }
  return finish("DECLARED", reasons, claim.evidence);
}

/** `(Establishment)-[:REGISTERED_BY]->(Organization)`: current registration, not ownership. */
export function validateRegistrantClaim(reg: Registry, claim: { site_duns: string; registrant_duns: string; chain: string[] | null; evidence: CitedRow[] }): ClaimCheck {
  const r = validateChain(reg, claim.chain, SITE_REGISTRANT, claim.evidence);
  const reasons = [...r.reasons];
  if (r.ok && claim.chain) {
    const [site, , org] = claim.chain.map((id) => asNode(reg.getElement(id)));
    if (site?.properties["duns_s"] !== claim.site_duns) reasons.push("establishment identity mismatch");
    if (org?.properties["duns_s"] !== claim.registrant_duns) reasons.push("registrant identity mismatch");
  }
  return finish("REGISTERED_CURRENTLY", reasons, claim.evidence);
}

/** `(Event)-[:AFFECTED]->(Establishment)`. */
export function validateEventLinkClaim(reg: Registry, claim: { event_id: string; site_duns: string; chain: string[] | null; evidence: CitedRow[] }): ClaimCheck {
  const r = validateChain(reg, claim.chain, EVENT_LINK, claim.evidence);
  const reasons = [...r.reasons];
  if (r.ok && claim.chain) {
    const [ev, , site] = claim.chain.map((id) => asNode(reg.getElement(id)));
    if (ev?.properties["event_id"] !== claim.event_id) reasons.push("event identity mismatch");
    if (site?.properties["duns_s"] !== claim.site_duns) reasons.push("establishment identity mismatch");
  }
  return finish("EVENT_REPORTED", reasons, claim.evidence);
}

export interface AggregateClaim {
  call: number;
  row: number;
  unit: "product" | "product_version_row";
  value: number;
  /** Compare against the row's `distinct_products` instead of `units`. */
  distinct_products?: boolean;
  /** Partition parts that must sum to `total`. */
  partition?: number[];
  total?: number;
}

/** Aggregate claims: the cited row must be an analyze_site_exclusion row; value and grain must equal it; partitions must sum. */
export function validateAggregateClaim(reg: Registry, claim: AggregateClaim): PathCheck {
  const reasons: string[] = [];
  const call = reg.getCall(claim.call);
  const row = reg.getRow(claim.call, claim.row);
  if (!call || !call.ok || call.tool !== "analyze_site_exclusion") reasons.push(`call ${claim.call} is not an analyze_site_exclusion result`);
  else if (!row) reasons.push(`no row ${claim.row} in call ${claim.call}`);
  else {
    if (row["grain"] !== claim.unit) reasons.push(`row grain ${String(row["grain"])} is not ${claim.unit}`);
    const field = claim.distinct_products ? "distinct_products" : "units";
    if (row[field] !== claim.value) reasons.push(`value ${claim.value} is not the returned ${field} ${String(row[field])}`);
  }
  if (claim.partition) {
    const sum = claim.partition.reduce((a, b) => a + b, 0);
    if (sum !== claim.total) reasons.push(`partition ${claim.partition.join("+")}=${sum} is not total ${String(claim.total)}`);
  }
  return { ok: reasons.length === 0, reasons };
}

/** UI graph: only registry elements. A model-supplied id or edge that is not in the registry is dropped. */
export function graphElementsFor(reg: Registry, ids: readonly string[]): GraphElement[] {
  const out: GraphElement[] = [];
  for (const id of ids) {
    const el = reg.getElement(id);
    if (el) out.push(el);
  }
  return out;
}
