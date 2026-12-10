// NX-R1 global entity search: identifier detection (exact formats), per-label search templates and one batched
// relationship preview per returned entity type. No Cypher is built here; templates live in templates.ts.
import {
  ENTITY_LABELS, RELATIONSHIP_MEANING, RELATIONSHIP_TYPES, SEARCHABLE_LABELS,
  type DetectedIdentifier, type EntityLabel, type PreviewState, type RelationshipPreview, type RelationshipType, type SearchGroup, type SearchHit, type SearchMatchedOn, type SearchableLabel,
} from "../../shared/explore.js";
import type { Params, Row } from "../relate/store.js";
import type { ExploreTemplateId } from "./templates.js";
import { nodeKey, toNode } from "./serialize.js";

export const SEARCH_LIMITS = { hitsPerType: 8, previewRowsPerQuery: 48 } as const;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const RE = {
  digits: /^\d{1,10}$/,
  ndc: /^\d{4,5}-\d{3,4}$/,
  packageNdc: /^\d{4,5}-\d{3,4}-\d{1,2}$/,
  uuid: new RegExp(`^${UUID}$`),
  lvid: new RegExp(`^${UUID}@\\d{1,9}$`),
  setIdPrefix: /^[0-9a-f][0-9a-f-]{7,}$/,
} as const;

/** The identifier the input is treated as (NX-R1.2). Pure. */
export interface Detection {
  detected: DetectedIdentifier;
  /** DUNS digits (9 digits) or "". */
  duns: string;
  /** FEI normalised to 10 digits with leading zeros, or "". */
  fei: string;
  /** Product NDC, package NDC, set ID, label-version ID: the exact value, or "". */
  ndc: string;
  packageNdc: string;
  setId: string;
  lvid: string;
  /** Lower-cased text for name, address, NDC-prefix and event matching; "" when the input is an identifier. */
  text: string;
  /** Lower-cased set-ID prefix (at least 8 characters) for text input, or "". */
  setIdPrefix: string;
}
export function detectIdentifier(input: string): Detection {
  const q = input.trim();
  const none: Detection = { detected: "TEXT", duns: "", fei: "", ndc: "", packageNdc: "", setId: "", lvid: "", text: "", setIdPrefix: "" };
  const lower = q.toLowerCase();
  if (RE.digits.test(q)) {
    // 9 digits is a DUNS. It is also a valid short FEI, so the establishment FEI form is kept alongside it.
    return { ...none, detected: q.length === 9 ? "DUNS" : "FEI", duns: q.length === 9 ? q : "", fei: q.padStart(10, "0") };
  }
  if (RE.ndc.test(q)) return { ...none, detected: "NDC", ndc: q };
  if (RE.packageNdc.test(q)) return { ...none, detected: "PACKAGE_NDC", packageNdc: q };
  if (RE.uuid.test(lower)) return { ...none, detected: "SET_ID", setId: lower };
  if (RE.lvid.test(lower)) return { ...none, detected: "LVID", lvid: lower };
  return { ...none, text: lower, setIdPrefix: RE.setIdPrefix.test(lower) ? lower : "" };
}

interface Step { label: SearchableLabel; search: ExploreTemplateId; preview: ExploreTemplateId; params: Params }
const TEMPLATE_FOR: Record<SearchableLabel, { search: ExploreTemplateId; preview: ExploreTemplateId }> = {
  Establishment: { search: "nx_search_establishment", preview: "nx_preview_establishment" },
  Organization: { search: "nx_search_organization", preview: "nx_preview_organization" },
  Product: { search: "nx_search_product", preview: "nx_preview_product" },
  Package: { search: "nx_search_package", preview: "nx_preview_package" },
  SPLDocument: { search: "nx_search_document", preview: "nx_preview_document" },
  LabelVersion: { search: "nx_search_labelversion", preview: "nx_preview_labelversion" },
  Event: { search: "nx_search_event", preview: "nx_preview_event" },
};
/** Which labels are searched, with which bound parameters, for a detection. `types` narrows the labels. */
export function planSearch(d: Detection, types: readonly SearchableLabel[] = SEARCHABLE_LABELS): Step[] {
  const want = (l: SearchableLabel) => types.includes(l);
  const steps: Step[] = [];
  const add = (label: SearchableLabel, params: Params) => { if (want(label)) steps.push({ label, ...TEMPLATE_FOR[label], params }); };
  switch (d.detected) {
    case "DUNS": add("Establishment", { duns: d.duns, fei: d.fei, ql: "" }); add("Organization", { duns: d.duns, ql: "" }); break;
    case "FEI": add("Establishment", { duns: "", fei: d.fei, ql: "" }); break;
    case "NDC": add("Product", { ndc: d.ndc, ql: "" }); break;
    case "PACKAGE_NDC": add("Package", { ndc: d.packageNdc }); break;
    case "SET_ID": add("SPLDocument", { setid: d.setId, prefix: "" }); break;
    case "LVID": add("LabelVersion", { lvid: d.lvid }); break;
    case "TEXT":
      add("Establishment", { duns: "", fei: "", ql: d.text });
      add("Organization", { duns: "", ql: d.text });
      add("Product", { ndc: "", ql: d.text });
      if (d.setIdPrefix) add("SPLDocument", { setid: "", prefix: d.setIdPrefix });
      add("Event", { ql: d.text });
      break;
  }
  return steps;
}

const isLabel = (v: unknown): v is EntityLabel => (ENTITY_LABELS as readonly string[]).includes(v as string);
const isRel = (v: unknown): v is RelationshipType => (RELATIONSHIP_TYPES as readonly string[]).includes(v as string);
/** Preview rows per hit key from one batched preview query. Rows keep the query's order (count descending). */
export function previewRowsByHit(rows: readonly Row[]): Map<string, RelationshipPreview[]> {
  const out = new Map<string, RelationshipPreview[]>();
  for (const r of rows) {
    const t = r["t"], l = r["l"];
    if (!isRel(t) || !isLabel(l)) throw new Error("unexpected preview row");
    const key = nodeKey(Number(r["id"]));
    const list = out.get(key) ?? [];
    list.push({
      type: t, direction: r["out"] === true ? "out" : "in", neighbour: l, count: Number(r["c"]), meaning: RELATIONSHIP_MEANING[t], scope: "ALL_STORED_VERSIONS",
      statementIds: t === "REGISTERED_BY" ? ["FS-05", "FS-25"] : [],
    });
    out.set(key, list);
  }
  return out;
}
export const okPreview = (rows: RelationshipPreview[]): PreviewState => ({ status: "ok", scope: "ALL_STORED_VERSIONS", total: rows.reduce((a, r) => a + r.count, 0), rows, includesRegistration: rows.some((r) => r.type === "REGISTERED_BY") });
export const UNAVAILABLE: PreviewState = { status: "unavailable", statementId: "FS-30" };

export type RunTemplate = (id: ExploreTemplateId, params: Params) => Promise<Row[]>;
export interface SearchOutcome {
  detected: DetectedIdentifier;
  groups: SearchGroup[];
  /** Relationship rows of the previews that returned `ok`. Failed previews contribute nothing (V2-D§6). */
  returnedPreviewRows: RelationshipPreview[];
}
/**
 * Runs the search templates, then one batched preview per label that has hits. A search failure propagates.
 * A preview failure (not a client abort) makes that label's previews unavailable and nothing else.
 */
export async function searchEntities(q: string, types: readonly SearchableLabel[] | undefined, run: RunTemplate, signal: AbortSignal): Promise<SearchOutcome> {
  const d = detectIdentifier(q);
  const lim = SEARCH_LIMITS.hitsPerType;
  const groups: SearchGroup[] = [];
  const returnedPreviewRows: RelationshipPreview[] = [];
  for (const step of planSearch(d, types && types.length > 0 ? types : SEARCHABLE_LABELS)) {
    const rows = await run(step.search, { ...step.params, lim: lim + 1 });
    if (rows.length === 0) continue;
    const found = rows.slice(0, lim).map((r) => ({ node: toNode(r["n"]), matchedOn: String(r["matched"]) as SearchMatchedOn }));
    let previews: Map<string, RelationshipPreview[]> | null = null;
    try {
      previews = previewRowsByHit(await run(step.preview, { ids: found.map((h) => Number(h.node.key.slice(1))) }));
    } catch (e) {
      if (signal.aborted) throw e;
    }
    const hits: SearchHit[] = found.map((h) => {
      if (!previews) return { ...h, preview: UNAVAILABLE };
      const prows = previews.get(h.node.key) ?? [];
      returnedPreviewRows.push(...prows);
      return { ...h, preview: okPreview(prows) };
    });
    groups.push({ label: step.label, hits, moreAvailable: rows.length > lim });
  }
  return { detected: d.detected, groups, returnedPreviewRows };
}
