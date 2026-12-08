// T5.1: citation and identifier validator V1-V5, V8. Requirements 5.1-5.4, 6.4, 7.5.
// REG-B07-b/c, REG-R1-c, REG-C11-c (number part). Synthetic registry; no store, key or network.
import { describe, expect, it } from "vitest";
import { Registry } from "../../server/evidence/registry.js";
import { extractIdentifiers, extractIntegers, groupingOf } from "../../server/evidence/identifiers.js";
import { HEADLINE_NEEDS_REVIEW, validateFinding } from "../../server/evidence/validate.js";
import type { FindingV2 } from "../../shared/finding-v2.js";
import type { GraphToolName, ToolRow } from "../../shared/tools.js";

const SITE = "059140764";
const SETID = "05dee566-1111-2222-3333-444455556666";

function add(reg: Registry, tool: GraphToolName, args: Record<string, unknown>, rows: ToolRow[]): number {
  return reg.add({ ok: true, tool, args, rows, totalRows: rows.length, rowsCapped: false }, "{}");
}
function registry(): Registry {
  const reg = new Registry();
  // call 0
  add(reg, "resolve_establishment", { event_id: null, duns: SITE, fei: null, address_contains: null }, [
    { duns: SITE, fei: "3002806180", current_registrant_duns: "005083209" },
  ]);
  // call 1: rows 0 NO_OTHER, 1 OTHER, 2 MIXED, 3 version rows, 4 members null
  add(reg, "analyze_site_exclusion", { duns: SITE }, [
    { grain: "product", state: "NO_OTHER_DECLARED_SITE", registrant_class: "NONE", units: 2, members: ["0001-0001", "0001-0002"] },
    { grain: "product", state: "OTHER_DECLARED_SITE", registrant_class: "SAME_AS_SITE_REGISTRANT", units: 1, members: ["0002-0001"] },
    { grain: "product", state: "MIXED_ACROSS_VERSIONS", registrant_class: "SAME_AS_SITE_REGISTRANT", units: 1, members: ["0338-0047"] },
    { grain: "product_version_row", state: "NO_OTHER_DECLARED_SITE", registrant_class: "NONE", units: 5, distinct_products: 3, members: null },
    { grain: "product", state: "OTHER_DECLARED_SITE", registrant_class: "NONE", units: 0, members: null },
  ]);
  // call 2: labelers
  add(reg, "discover_site_dependencies", { duns: SITE, snapshot: "current" }, [
    { labeler_duns: "794519020", labeler: "Fenwal, Inc.", label_versions: 4, product_ndcs: 3, sample_product_ndcs: ["9999-111"] },
  ]);
  // call 3: empty result with a DUNS argument
  add(reg, "inspect_product_declaration", { site_duns: "111111111", labeler_duns: null, product_ndc: null, snapshot: "current" }, []);
  // call 4: a set id only here
  add(reg, "compare_label_versions", { site_duns: SITE }, [{ setid: SETID, asof_version: 7, current_still_declares: true }]);
  return reg;
}
type Claim = FindingV2["claims"][number];
const cite = (call: number, row: number, field: string, element: number | null = null) => ({ call, row, field, element });
const claim = (text: string, citations: Claim["citations"], kind: Claim["kind"] = "fact"): Claim => ({
  text,
  kind,
  evidence_status: "DECLARED",
  citations,
});
function finding(over: Partial<FindingV2> = {}): FindingV2 {
  const lim = { status: "UNKNOWN" as const, evidence_needed: "x" };
  const ans = { status: "UNKNOWN" as const, reason: "x" };
  return {
    headline: "Declared network",
    summary: "s",
    answer_scope: "DECLARED_NETWORK",
    answerability: { declared_network: ans, operational_availability: ans, operational_substitution: ans },
    claims: [],
    highlights: [],
    fact_refs: [],
    limitations: { ownership: lim, capacity: lim, inventory: lim, upstream_supply: lim, lead_time: lim, clinical_alternative: lim },
    caveats: [],
    ...over,
  };
}
const one = (reg: Registry, c: Claim) => validateFinding(finding({ claims: [c] }), reg).claims[0]!;

describe("identifier extraction", () => {
  it("types non-overlapping identifiers", () => {
    const ids = extractIdentifiers(`${SETID} 0942-0641-1 0942-0641 3002806180 059140764`);
    expect(ids.map((i) => i.type)).toEqual(["SETID", "PACKAGE_NDC", "PRODUCT_NDC", "FEI", "DUNS"]);
  });
  it("reads groupings and integers", () => {
    expect(groupingOf("retains another declared site")).toBe("OTHER");
    expect(groupingOf("no other declared site")).toBe("NO_OTHER");
    expect(groupingOf("mixed across versions")).toBe("MIXED");
    expect(extractIntegers("12,000 units, 92 products on 2024-09-25, 0942-0641")).toEqual([12000, 92]);
  });
});

describe("claims (V1-V5)", () => {
  it("accepts a correct citation", () => {
    const r = one(registry(), claim("0001-0001 has no other declared site.", [cite(1, 0, "members", 0)]));
    expect(r).toMatchObject({ status: "accepted", reasons: [], unsupportedIds: [] });
  });
  it("an identifier only in an uncited call is UNKNOWN", () => {
    const r = one(registry(), claim(`Labeler 794519020 is declared.`, [cite(1, 0, "members", 0)]));
    expect(r.status).toBe("unknown");
    expect(r.unsupportedIds).toEqual(["DUNS 794519020"]);
    expect(r.reasons.join()).toContain("uncited call(s) 2");
  });
  it("an identifier absent from the run is UNKNOWN", () => {
    const r = one(registry(), claim("0777-0777 is declared.", [cite(1, 0, "members", 0)]));
    expect(r.status).toBe("unknown");
    expect(r.unsupportedIds).toEqual(["PRODUCT_NDC 0777-0777"]);
  });
  it("wrong partition is UNKNOWN; MIXED counts with 'retains another' but not 'no other'", () => {
    const reg = registry();
    expect(one(reg, claim("0001-0001 retains another declared site.", [cite(1, 0, "members", 0)])).status).toBe("unknown");
    expect(one(reg, claim("0338-0047 has no other declared site.", [cite(1, 2, "members", 0)])).status).toBe("unknown");
    expect(one(reg, claim("0338-0047 retains another declared site.", [cite(1, 2, "members", 0)])).status).toBe("accepted");
    expect(one(reg, claim("0338-0047 is mixed across versions.", [cite(1, 2, "members", 0)])).status).toBe("accepted");
  });
  it("wrong call index is UNKNOWN", () => {
    expect(one(registry(), claim("0001-0001 is declared.", [cite(9, 0, "members", 0)])).status).toBe("unknown");
    // an existing but wrong call does not support the product
    const r = one(registry(), claim("0001-0001 is declared.", [cite(2, 0, "labeler_duns")]));
    expect(r.status).toBe("unknown");
    expect(r.unsupportedIds).toEqual(["PRODUCT_NDC 0001-0001"]);
  });
  it("V1: field must exist; arrays need an element index, other fields null", () => {
    const reg = registry();
    expect(one(reg, claim("x", [cite(1, 0, "nope")])).reasons[0]).toContain("no field");
    expect(one(reg, claim("x", [cite(1, 0, "members", null)])).status).toBe("unknown");
    expect(one(reg, claim("x", [cite(1, 0, "members", 5)])).status).toBe("unknown");
    expect(one(reg, claim("x", [cite(1, 0, "units", 0)])).status).toBe("unknown");
    expect(one(reg, claim("x", [cite(1, 99, "units")])).status).toBe("unknown");
    expect(one(reg, claim("x", [cite(1, 0, "units")])).status).toBe("accepted");
  });
  it("accepts an argument-derived DUNS only when the call returned rows", () => {
    const reg = registry();
    expect(one(reg, claim(`Site ${SITE} was queried.`, [cite(1, 0, "units")])).status).toBe("accepted");
    // call 3 is empty: its argument 111111111 cannot support the DUNS
    expect(one(reg, claim("Site 111111111 was queried.", [cite(3, 0, "units")])).status).toBe("unknown");
  });
  it("partial grounding lists only the unsupported ids", () => {
    const r = one(registry(), claim("0001-0001 and 0777-0777 and 794519020.", [cite(1, 0, "members", 0)]));
    expect(r.status).toBe("unknown");
    expect(r.unsupportedIds).toEqual(["PRODUCT_NDC 0777-0777", "DUNS 794519020"]);
  });
  it("rejects package NDCs, set ids from uncited calls, and an unsupported claim of any kind", () => {
    const reg = registry();
    expect(one(reg, claim("0001-0001-1 is declared.", [cite(1, 0, "members", 0)])).unsupportedIds).toEqual(["PACKAGE_NDC 0001-0001-1"]);
    expect(one(reg, claim(`Set ${SETID.toUpperCase()}`, [cite(4, 0, "setid")])).status).toBe("accepted");
    expect(one(reg, claim(`Set ${SETID}`, [cite(1, 0, "units")], "inference")).status).toBe("unknown");
    expect(one(reg, claim("Site 123456789", [], "unknown")).status).toBe("unknown");
  });
  it("REG-R1-c: a product listed twice is rejected", () => {
    const r = one(registry(), claim("0001-0001 and 0001-0001 are two products.", [cite(1, 0, "members", 0)]));
    expect(r.status).toBe("unknown");
    expect(r.reasons.join()).toContain("listed 2 times");
  });
  it("REG-C11-c: '12,000 units' is rejected; fact values and cited-row numbers pass", () => {
    const reg = registry();
    const bad = one(reg, claim("The site makes 12,000 units.", [cite(1, 0, "units")]));
    expect(bad.status).toBe("unknown");
    expect(bad.unsupportedNumbers).toEqual([12000]);
    expect(one(reg, claim("4 products and 2 with no other site.", [cite(1, 0, "units")])).status).toBe("accepted"); // facts
    expect(one(reg, claim("As-of version 7.", [cite(4, 0, "asof_version")])).status).toBe("accepted"); // cited row
    expect(one(reg, claim("As-of version 7.", [cite(1, 0, "units")])).status).toBe("unknown");
  });
  it("never alters the claim text or kind", () => {
    const r = one(registry(), claim("0777-0777 is declared.", [], "fact"));
    expect(r).toMatchObject({ text: "0777-0777 is declared.", kind: "fact", status: "unknown" });
  });
});

describe("headline", () => {
  it("is replaced by 'Finding needs review' when it holds a failing number or identifier", () => {
    const reg = registry();
    const c = claim("0001-0001", [cite(1, 0, "members", 0)]);
    expect(validateFinding(finding({ headline: "12,000 units at risk", claims: [c] }), reg)).toMatchObject({
      headline: HEADLINE_NEEDS_REVIEW,
      headlineReplaced: true,
    });
    expect(validateFinding(finding({ headline: "794519020 at risk", claims: [c] }), reg).headlineReplaced).toBe(true);
    expect(validateFinding(finding({ headline: "4 products at the site", claims: [c] }), reg)).toMatchObject({
      headline: "4 products at the site",
      headlineReplaced: false,
    });
  });
});

describe("highlights (V8)", () => {
  it("accepts a members element of a product-grain row", () => {
    const v = validateFinding(finding({ highlights: [{ ndc: "0001-0002", citation: cite(1, 0, "members", 1) }] }), registry());
    expect(v.highlights.valid.map((h) => h.ndc)).toEqual(["0001-0002"]);
    expect(v.highlights.dropped).toEqual([]);
  });
  it("REG-B07-b: an NDC from the wrong row is dropped with a reason", () => {
    const v = validateFinding(finding({ highlights: [{ ndc: "0002-0001", citation: cite(1, 0, "members", 0) }] }), registry());
    expect(v.highlights.valid).toEqual([]);
    expect(v.highlights.dropped[0]?.reason).toContain("0001-0001");
  });
  it("REG-B07-c: a row with members null is dropped", () => {
    const v = validateFinding(finding({ highlights: [{ ndc: "0001-0001", citation: cite(1, 4, "members", 0) }] }), registry());
    expect(v.highlights.dropped[0]?.reason).toContain("no members list");
  });
  it("drops non-product grain, wrong field, null element, duplicates and anything past 10", () => {
    const reg = registry();
    const h = (ndc: string, c: ReturnType<typeof cite>) => ({ ndc, citation: c });
    const v = validateFinding(
      finding({
        highlights: [
          h("0001-0001", cite(1, 3, "members", 0)),
          h("0001-0001", cite(1, 0, "units")),
          h("0001-0001", cite(1, 0, "members", null)),
          h("0001-0001", cite(1, 0, "members", 0)),
          h("0001-0001", cite(1, 0, "members", 0)),
          ...Array.from({ length: 6 }, () => h("0001-0001", cite(1, 0, "members", 0))),
        ],
      }),
      reg,
    );
    expect(v.highlights.valid).toHaveLength(1);
    expect(v.highlights.dropped).toHaveLength(10);
    expect(v.highlights.dropped.at(-1)?.reason).toContain("more than 10");
  });
});
