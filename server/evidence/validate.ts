// FindingV2 citation and identifier validator, rules V1-V5 and V8 (design §7; requirements 5.1-5.4, 6.4, 7.5).
// Re-implemented in TypeScript from the Rev 3.1 audit ea-1.1. It only ever downgrades: a failing claim becomes UNKNOWN
// with reasons, a failing highlight is dropped with a reason, a failing headline is replaced. It never strengthens a
// claim, rewrites text, or adds an edge. Rules V6 (paths) and V7 (guardrails) are separate tasks.
import type { FindingV2 } from "../../shared/finding-v2.js";
import { FINDING_LIMITS } from "../../shared/finding-v2.js";
import { isFactKey } from "../../shared/facts.js";
import type { ToolRow } from "../../shared/tools.js";
import { buildFacts } from "./deterministic.js";
import { ARG_TYPE, extractIdentifiers, extractIntegers, GROUP_STATES, groupingOf, ID_FIELDS, idKey, type IdType, type TypedId } from "./identifiers.js";
import type { Registry, RegistryCall } from "./registry.js";

export const HEADLINE_NEEDS_REVIEW = "Finding needs review";

type Citation = FindingV2["claims"][number]["citations"][number];

export interface ResolvedCitation extends Citation {
  ok: boolean;
  /** The cited cell value when ok. */
  value: unknown;
  /** Why the citation failed (V1). */
  reason: string | null;
}
export interface ValidatedClaim {
  index: number;
  /** Original text, never modified. */
  text: string;
  /** The kind the model gave. Display `status`, not `kind`, when status is "unknown". */
  kind: FindingV2["claims"][number]["kind"];
  evidenceStatus: FindingV2["claims"][number]["evidence_status"];
  status: "accepted" | "unknown";
  reasons: string[];
  /** Only the identifiers that failed (not every identifier in the claim), as "TYPE value". */
  unsupportedIds: string[];
  unsupportedNumbers: number[];
  citations: ResolvedCitation[];
}
export interface ValidHighlight {
  index: number;
  ndc: string;
  citation: Citation;
}
export interface DroppedHighlight {
  index: number;
  ndc: string;
  citation: Citation;
  reason: string;
}
export interface ValidatedFinding {
  /** The model headline, or "Finding needs review" when it holds a failing identifier or number. */
  headline: string;
  headlineReplaced: boolean;
  headlineReasons: string[];
  claims: ValidatedClaim[];
  highlights: { valid: ValidHighlight[]; dropped: DroppedHighlight[] };
  /** fact_refs naming a key that has no value in this investigation. */
  unavailableFactRefs: string[];
}

// ---- support ----
function rowValues(row: ToolRow, type: Exclude<IdType, "PACKAGE_NDC">): string[] {
  const out: string[] = [];
  for (const f of ID_FIELDS[type]) {
    const v = row[f];
    for (const x of Array.isArray(v) ? v : [v]) if (typeof x === "string") out.push(type === "SETID" ? x.toLowerCase() : x);
  }
  return out;
}
function rowSupports(call: RegistryCall, id: TypedId): boolean {
  if (!call.ok || id.type === "PACKAGE_NDC") return false;
  const type = id.type;
  return call.rows.some((r) => rowValues(r, type).includes(id.value));
}
/** The call's own same-type query argument, honoured only when the call returned at least one row. */
function argSupports(call: RegistryCall, id: TypedId): boolean {
  if (!call.ok || call.rows.length === 0) return false;
  return Object.entries(call.args).some(([a, v]) => ARG_TYPE[a] === id.type && typeof v === "string" && v === id.value);
}

function resolveCitation(reg: Registry, c: Citation): ResolvedCitation {
  const call = reg.getCall(c.call);
  if (!call) return { ...c, ok: false, value: null, reason: `call ${c.call} does not exist` };
  if (!call.ok) return { ...c, ok: false, value: null, reason: `call ${c.call} returned an error, not rows` };
  const r = reg.resolveCell(c.call, c.row, c.field, c.element);
  return r.ok ? { ...c, ok: true, value: r.value, reason: null } : { ...c, ok: false, value: null, reason: r.reason };
}

/** Numbers a text may state: fact values of this investigation, plus numbers derivable from the cited rows. */
function allowedNumbers(reg: Registry, cites: readonly Citation[], factValues: ReadonlySet<number>): Set<number> {
  const out = new Set<number>(factValues);
  const seen = new Set<string>();
  const unitsByGrain = new Map<string, number>();
  for (const c of cites) {
    const row = reg.getRow(c.call, c.row);
    if (!row) continue;
    for (const v of Object.values(row)) {
      if (typeof v === "number" && Number.isFinite(v)) out.add(v);
      else if (Array.isArray(v)) out.add(v.length);
    }
    const key = `${c.call}:${c.row}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const units = row["units"];
    if (typeof units === "number" && Number.isFinite(units)) {
      const g = `${c.call}:${String(row["grain"])}`;
      unitsByGrain.set(g, (unitsByGrain.get(g) ?? 0) + units);
    }
  }
  for (const s of unitsByGrain.values()) out.add(s);
  return out;
}

interface TextCheck {
  reasons: string[];
  unsupportedIds: string[];
  unsupportedNumbers: number[];
}

/** V2, V3, V4, V5 for one text against a set of cited calls and cited cells. */
function checkText(reg: Registry, text: string, citedCalls: readonly RegistryCall[], cites: readonly Citation[], factValues: ReadonlySet<number>): TextCheck {
  const reasons: string[] = [];
  const bad = new Set<string>();
  const ids = extractIdentifiers(text);
  const grouping = groupingOf(text);
  const citedList = citedCalls.map((c) => c.index).join(", ") || "none";

  // V3: a package NDC anywhere rejects the text.
  for (const id of ids.filter((x) => x.type === "PACKAGE_NDC")) {
    bad.add(idKey(id));
    reasons.push(`package NDC ${id.value}: the tools return no package NDCs`);
  }
  // A product listed twice in one claim is a duplicate product claim (REG-R1-c).
  const counts = new Map<string, number>();
  for (const id of ids.filter((x) => x.type === "PRODUCT_NDC")) counts.set(id.value, (counts.get(id.value) ?? 0) + 1);
  for (const [ndc, n] of counts) {
    if (n > 1) {
      bad.add(`PRODUCT_NDC ${ndc}`);
      reasons.push(`product NDC ${ndc} is listed ${n} times; a product is one item`);
    }
  }
  // V2: support by a cited call, typed field or own argument.
  for (const id of ids) {
    if (id.type === "PACKAGE_NDC") continue;
    const k = idKey(id);
    const supported = citedCalls.some((c) => rowSupports(c, id) || argSupports(c, id));
    if (!supported) {
      bad.add(k);
      const elsewhere = reg.calls.filter((c) => !citedCalls.includes(c) && rowSupports(c, id)).map((c) => c.index);
      reasons.push(
        elsewhere.length > 0
          ? `${id.type} ${id.value} is not supported by cited call(s) ${citedList}; it appears only in uncited call(s) ${elsewhere.join(", ")}`
          : `${id.type} ${id.value} is not in the output or query arguments of cited call(s) ${citedList}`,
      );
      continue;
    }
    // V4: the stated grouping must match the state of the cited members row holding the product.
    if (id.type === "PRODUCT_NDC" && grouping !== null && grouping !== "AMBIGUOUS") {
      const states: string[] = [];
      for (const c of citedCalls) {
        if (!c.ok || c.tool !== "analyze_site_exclusion") continue;
        for (const r of c.rows) {
          if (r["grain"] === "product" && Array.isArray(r["members"]) && r["members"].includes(id.value) && typeof r["state"] === "string") states.push(r["state"]);
        }
      }
      if (states.length > 0 && !states.some((s) => GROUP_STATES[grouping].includes(s))) {
        bad.add(k);
        reasons.push(`${id.value} is ${[...new Set(states)].join(", ")} in the cited rows, but the claim states ${grouping}`);
      }
    }
  }
  // V5: integers must be a fact or derivable from the cited rows.
  const allowed = allowedNumbers(reg, cites, factValues);
  const badNumbers = [...new Set(extractIntegers(text).filter((n) => !allowed.has(n)))];
  for (const n of badNumbers) reasons.push(`number ${n} is neither a fact of this investigation nor derivable from the cited rows`);
  return { reasons, unsupportedIds: [...bad], unsupportedNumbers: badNumbers };
}

function existingCalls(reg: Registry, cites: readonly Citation[]): RegistryCall[] {
  const out: RegistryCall[] = [];
  for (const c of cites) {
    const call = reg.getCall(c.call);
    if (call && !out.includes(call)) out.push(call);
  }
  return out;
}

function validateHighlight(reg: Registry, h: FindingV2["highlights"][number]): string | null {
  const c = h.citation;
  const call = reg.getCall(c.call);
  if (!call) return `call ${c.call} does not exist`;
  if (!call.ok || call.tool !== "analyze_site_exclusion") return `call ${c.call} is not an analyze_site_exclusion result`;
  const row = reg.getRow(c.call, c.row);
  if (!row) return `no row ${c.row} in call ${c.call}`;
  if (c.field !== "members") return `field ${c.field} is not members`;
  if (row["grain"] !== "product") return `row ${c.row} of call ${c.call} has grain ${String(row["grain"])}, not product`;
  if (!Array.isArray(row["members"])) return `row ${c.row} of call ${c.call} has no members list`;
  if (c.element === null) return "highlight citation has no member element";
  const cell = reg.resolveCell(c.call, c.row, "members", c.element);
  if (!cell.ok) return cell.reason;
  if (cell.value !== h.ndc) return `members[${c.element}] of call ${c.call} row ${c.row} is ${String(cell.value)}, not ${h.ndc}`;
  return null;
}

export function validateFinding(finding: FindingV2, reg: Registry): ValidatedFinding {
  const facts = buildFacts(reg);
  const factValues = new Set(facts.map((f) => f.value));

  const claims: ValidatedClaim[] = finding.claims.map((claim, index) => {
    const citations = claim.citations.map((c) => resolveCitation(reg, c));
    const reasons: string[] = [];
    // V1: every citation resolves.
    citations.forEach((c, i) => {
      if (!c.ok && c.reason) reasons.push(`citation ${i}: ${c.reason}`);
    });
    const cites = claim.citations;
    const check = checkText(reg, claim.text, existingCalls(reg, cites), cites.filter((c) => reg.getRow(c.call, c.row)), factValues);
    reasons.push(...check.reasons);
    return {
      index,
      text: claim.text,
      kind: claim.kind,
      evidenceStatus: claim.evidence_status,
      status: reasons.length === 0 ? "accepted" : "unknown",
      reasons,
      unsupportedIds: check.unsupportedIds,
      unsupportedNumbers: check.unsupportedNumbers,
      citations,
    };
  });

  // The headline has no citations of its own: it may rest on any call or row that a claim cites.
  const allCites = finding.claims.flatMap((c) => c.citations);
  const headCheck = checkText(reg, finding.headline, existingCalls(reg, allCites), allCites.filter((c) => reg.getRow(c.call, c.row)), factValues);
  const headlineReplaced = headCheck.reasons.length > 0;

  const valid: ValidHighlight[] = [];
  const dropped: DroppedHighlight[] = [];
  const seenNdc = new Set<string>();
  finding.highlights.forEach((h, index) => {
    let reason: string | null;
    if (index >= FINDING_LIMITS.highlights) reason = `more than ${FINDING_LIMITS.highlights} highlights`;
    else if (seenNdc.has(h.ndc)) reason = `${h.ndc} is already highlighted`;
    else reason = validateHighlight(reg, h);
    if (reason === null) {
      seenNdc.add(h.ndc);
      valid.push({ index, ndc: h.ndc, citation: h.citation });
    } else {
      dropped.push({ index, ndc: h.ndc, citation: h.citation, reason });
    }
  });

  const have = new Set(facts.map((f) => f.key));
  return {
    headline: headlineReplaced ? HEADLINE_NEEDS_REVIEW : finding.headline,
    headlineReplaced,
    headlineReasons: headCheck.reasons,
    claims,
    highlights: { valid, dropped },
    unavailableFactRefs: finding.fact_refs.filter((k) => isFactKey(k) && !have.has(k)),
  };
}
