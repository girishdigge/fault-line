// T5.2: connected-path validator V6, ports of S6R8 G-01..G-11 as GR-01..GR-11. Requirements 5.6, 9.5.
// Synthetic registry shaped like the Relate results; no store, key or network.
import { describe, expect, it } from "vitest";
import { Registry } from "../../server/evidence/registry.js";
import type { GraphElement } from "../../server/evidence/registry.js";
import {
  DECLARATION_PRODUCT, graphElementsFor, validateAggregateClaim, validateChain, validateEventLinkClaim,
  validateRegistrantClaim, validateSiteDeclarationClaim, type SiteDeclarationClaim,
} from "../../server/evidence/paths.js";
import type { GraphToolName, ToolRow } from "../../shared/tools.js";

const NC = "059140764", FENWAL = "794519020", BAXTER = "005083209";

const node = (id: string, label: string, properties: Record<string, unknown>): GraphElement => ({ kind: "node", elementId: id, labels: [label], properties });
const rel = (type: string, start: string, end: string): GraphElement => ({ kind: "relationship", elementId: `r:${type}:${start}>${end}`, type, startElementId: start, endElementId: end, properties: {} });

const site = node("site", "Establishment", { duns_s: NC });
const fenwal = node("org:fenwal", "Organization", { duns_s: FENWAL });
const baxter = node("org:baxter", "Organization", { duns_s: BAXTER });
const event = node("ev", "Event", { event_id: "E-HELENE-2024" });

function decl(id: string, operation: string): GraphElement { return node(id, "Declaration", { operation }); }
function version(id: string, props: Record<string, unknown>): GraphElement { return node(id, "LabelVersion", { lvid: id, ...props }); }
function product(id: string, ndc: string): GraphElement { return node(id, "Product", { ndc_s: ndc }); }
function siteRow(org: GraphElement, lv: GraphElement, d: GraphElement, extra: ToolRow = {}): ToolRow {
  return { p: [org, rel("LABELED_BY", lv.elementId, org.elementId), lv, rel("DECLARES", lv.elementId, d.elementId), d, rel("AT", d.elementId, site.elementId), site], ...extra };
}
const withProduct = (row: ToolRow, d: GraphElement, p: GraphElement): ToolRow => ({ ...row, q: [d, rel("FOR", d.elementId, p.elementId), p] });
const ids = (path: unknown): string[] => (path as GraphElement[]).map((x) => x.elementId);

const lv1 = version("lv:22805f0d@6", { nc_asof: true, is_current: false });
const lv2 = version("lv:ac8971a9@4", { nc_asof: true, is_current: false });
const lvCur = version("lv:ab19b011@7", { nc_asof: false, is_current: true });
const lvB = version("lv:baxter@1", { nc_asof: true, is_current: false });
const d1 = decl("d1", "manufacture"), d2 = decl("d2", "manufacture"), d3 = decl("d3", "manufacture"), dA = decl("dA", "analysis");
const p1 = product("p1", "0942-0641"), p2 = product("p2", "0942-9504");

function add(reg: Registry, tool: GraphToolName, rows: ToolRow[]): number {
  return reg.add({ ok: true, tool, args: {}, rows, totalRows: rows.length, rowsCapped: false }, "{}");
}
interface Fx { reg: Registry; fen: number; wrongOp: number; current: number; unrelated: number; registrant: number; event: number; agg: number }
function fixture(): Fx {
  const reg = new Registry();
  const fen = add(reg, "inspect_product_declaration", [
    withProduct(siteRow(fenwal, lv1, d1), d1, p1), // row 0
    withProduct(siteRow(fenwal, lv2, d2), d2, p2), // row 1
  ]);
  const wrongOp = add(reg, "inspect_product_declaration", [siteRow(baxter, lvB, dA)]);
  const current = add(reg, "inspect_product_declaration", [siteRow(fenwal, lvCur, d3)]);
  const unrelated = add(reg, "resolve_establishment", [{ e: [fenwal], duns: FENWAL }]);
  const registrant = add(reg, "resolve_establishment", [{ p: [site, rel("REGISTERED_BY", site.elementId, baxter.elementId), baxter] }]);
  const eventCall = add(reg, "resolve_establishment", [{ p: [event, rel("AFFECTED", event.elementId, site.elementId), site] }]);
  const agg = add(reg, "analyze_site_exclusion", [
    { grain: "product", state: "NO_OTHER_DECLARED_SITE", units: 35, members: null },
    { grain: "product", state: "OTHER_DECLARED_SITE", units: 56, members: null },
    { grain: "product", state: "MIXED_ACROSS_VERSIONS", units: 1, members: ["0338-0047"] },
    { grain: "product_version_row", state: "NO_OTHER_DECLARED_SITE", units: 38, distinct_products: 36, members: null },
  ]);
  return { reg, fen, wrongOp, current, unrelated, registrant, event: eventCall, agg };
}
function siteClaim(fx: Fx, row: number, extra: Partial<SiteDeclarationClaim> = {}): SiteDeclarationClaim {
  const r = fx.reg.getRow(fx.fen, row) as ToolRow;
  return {
    labeler_duns: FENWAL, site_duns: NC, snapshot: "asof_2024_09_25", chain: ids(r["p"]), evidence: [{ call: fx.fen, row }],
    ndc: (ids(r["q"])[2] as string) === "p1" ? "0942-0641" : "0942-9504",
    product: { chain: ids(r["q"]), evidence: [{ call: fx.fen, row }] }, ...extra,
  };
}

describe("V6 connected paths (GR = S6R8 G)", () => {
  it("GR-01 valid labeler -> version -> manufacture declaration -> site path with exact NDC is DECLARED", () => {
    const fx = fixture();
    const v = validateSiteDeclarationClaim(fx.reg, siteClaim(fx, 0));
    expect(v.reasons).toEqual([]);
    expect(v.status).toBe("DECLARED");
    expect(v.evidence).toEqual([{ call: fx.fen, row: 0 }]);
  });

  it("GR-02 disconnected path: a label version from a different row breaks LABELED_BY/DECLARES", () => {
    const fx = fixture();
    const c = siteClaim(fx, 0);
    const other = ids((fx.reg.getRow(fx.fen, 1) as ToolRow)["p"]);
    c.chain = [...(c.chain as string[])];
    c.chain[2] = other[2] as string;
    c.evidence.push({ call: fx.fen, row: 1 });
    const v = validateSiteDeclarationClaim(fx.reg, c);
    expect(v.status).toBe("UNKNOWN");
    expect(v.reasons.some((x) => /LABELED_BY does not connect|DECLARES does not connect/.test(x))).toBe(true);
  });

  it("GR-03 reversed: Product -FOR-> Declaration is rejected, and so is a direction-swapped relationship", () => {
    const fx = fixture();
    const q = ids((fx.reg.getRow(fx.fen, 0) as ToolRow)["q"]);
    const rev = validateChain(fx.reg, [...q].reverse(), DECLARATION_PRODUCT, [{ call: fx.fen, row: 0 }]);
    expect(rev.ok).toBe(false);
    expect(rev.reasons.some((x) => /is not a Declaration node/.test(x))).toBe(true);
    // A relationship returned by the store, replayed as if it ran Product -> Declaration, does not connect Declaration -> Product.
    const swapped = validateChain(fx.reg, ["p1", q[1] as string, "d1"], [{ node: "Product" }, { rel: "FOR", dir: ">" }, { node: "Declaration" }], [{ call: fx.fen, row: 0 }]);
    expect(swapped.ok).toBe(false);
    expect(swapped.reasons.some((x) => /FOR does not connect/.test(x))).toBe(true);
  });

  it("GR-04 wrong operation: a Baxter analysis declaration does not ground a manufacture claim", () => {
    const fx = fixture();
    const r = fx.reg.getRow(fx.wrongOp, 0) as ToolRow;
    const v = validateSiteDeclarationClaim(fx.reg, { labeler_duns: BAXTER, site_duns: NC, snapshot: "asof_2024_09_25", chain: ids(r["p"]), evidence: [{ call: fx.wrongOp, row: 0 }] });
    expect(v.status).toBe("UNKNOWN");
    expect(v.reasons.some((x) => /operation=analysis/.test(x))).toBe(true);
  });

  it("GR-05 mismatched NDC: claimed NDC differs from the declaration's product, or the product chain starts at another declaration", () => {
    const fx = fixture();
    expect(validateSiteDeclarationClaim(fx.reg, siteClaim(fx, 0, { ndc: "0942-9504" })).accepted).toBe(false);
    const c2 = siteClaim(fx, 0, { ndc: "0942-9504" });
    c2.product = { chain: ids((fx.reg.getRow(fx.fen, 1) as ToolRow)["q"]), evidence: [{ call: fx.fen, row: 1 }] };
    expect(validateSiteDeclarationClaim(fx.reg, c2).reasons.some((x) => /different declaration/.test(x))).toBe(true);
  });

  it("GR-06 wrong snapshot: the current ab19b011@7 never grounds an as-of claim, but grounds a current claim", () => {
    const fx = fixture();
    const r = fx.reg.getRow(fx.current, 0) as ToolRow;
    const base = { labeler_duns: FENWAL, site_duns: NC, chain: ids(r["p"]), evidence: [{ call: fx.current, row: 0 }] };
    const asof = validateSiteDeclarationClaim(fx.reg, { ...base, snapshot: "asof_2024_09_25" });
    expect(asof.accepted).toBe(false);
    expect(asof.reasons.some((x) => /ab19b011@7 is not in snapshot asof_2024_09_25/.test(x))).toBe(true);
    expect(validateSiteDeclarationClaim(fx.reg, { ...base, snapshot: "current" }).status).toBe("DECLARED");
    // An unknown snapshot value (model-supplied) has no flag and is rejected.
    expect(validateSiteDeclarationClaim(fx.reg, { ...base, snapshot: "other" as never }).accepted).toBe(false);
  });

  it("GR-07 an identifier in an unrelated row does not ground the claim", () => {
    const fx = fixture();
    const c = siteClaim(fx, 0, { evidence: [{ call: fx.unrelated, row: 0 }] });
    delete c.ndc;
    delete c.product;
    const v = validateSiteDeclarationClaim(fx.reg, c);
    expect(v.accepted).toBe(false);
    expect(v.reasons.some((x) => /not in the cited evidence rows/.test(x))).toBe(true);
  });

  it("GR-08 wrong identity: the valid path does not ground a claim about another labeler", () => {
    const fx = fixture();
    expect(validateSiteDeclarationClaim(fx.reg, siteClaim(fx, 0, { labeler_duns: BAXTER })).reasons).toContain("labeler identity mismatch");
  });

  it("GR-09 aggregates: 35 and 56+1 pass; 38 as products fails; 38 rows and 36 distinct pass; bad partition and non-aggregate call fail", () => {
    const fx = fixture();
    const a = fx.agg;
    expect(validateAggregateClaim(fx.reg, { call: a, row: 0, unit: "product", value: 35 }).ok).toBe(true);
    expect(validateAggregateClaim(fx.reg, { call: a, row: 0, unit: "product", value: 35, partition: [35, 57], total: 92 }).ok).toBe(true);
    expect(validateAggregateClaim(fx.reg, { call: a, row: 0, unit: "product", value: 38 }).ok).toBe(false);
    expect(validateAggregateClaim(fx.reg, { call: a, row: 3, unit: "product", value: 38 }).ok).toBe(false); // row grain is product_version_row
    expect(validateAggregateClaim(fx.reg, { call: a, row: 3, unit: "product_version_row", value: 38 }).ok).toBe(true);
    expect(validateAggregateClaim(fx.reg, { call: a, row: 3, unit: "product_version_row", value: 36, distinct_products: true }).ok).toBe(true);
    expect(validateAggregateClaim(fx.reg, { call: a, row: 0, unit: "product", value: 35, partition: [35, 56], total: 92 }).ok).toBe(false);
    expect(validateAggregateClaim(fx.reg, { call: fx.fen, row: 0, unit: "product", value: 35 }).ok).toBe(false);
  });

  it("GR-10 mixed state: 35 / 56 / 1 of 92; the mixed product counts with the 57, never with no-other", () => {
    const fx = fixture();
    const units = [0, 1, 2].map((r) => (fx.reg.getRow(fx.agg, r) as ToolRow)["units"] as number);
    expect(units).toEqual([35, 56, 1]);
    expect(validateAggregateClaim(fx.reg, { call: fx.agg, row: 2, unit: "product", value: 1 }).ok).toBe(true);
    expect(validateAggregateClaim(fx.reg, { call: fx.agg, row: 0, unit: "product", value: 36 }).ok).toBe(false);
    expect(validateAggregateClaim(fx.reg, { call: fx.agg, row: 0, unit: "product", value: 35, partition: [35, 56 + 1], total: 92 }).ok).toBe(true);
  });

  it("GR-11 no edge is synthesised: a model-supplied OWNED_BY id is not drawn; REGISTERED_BY comes from the registry", () => {
    const fx = fixture();
    const path = ids((fx.reg.getRow(fx.registrant, 0) as ToolRow)["p"]);
    const shown = graphElementsFor(fx.reg, [...path, "model-edge:FENWAL-OWNED_BY-BAXTER"]);
    expect(shown).toHaveLength(3);
    expect(shown[1]).toMatchObject({ kind: "relationship", type: "REGISTERED_BY" });
    // The wording rule (ownership, contract, capacity, ...) is the T5.3 guardrail backstop.
  });

  it("registrant and event links follow stored directions", () => {
    const fx = fixture();
    const reg = ids((fx.reg.getRow(fx.registrant, 0) as ToolRow)["p"]);
    const ok = { site_duns: NC, registrant_duns: BAXTER, chain: reg, evidence: [{ call: fx.registrant, row: 0 }] };
    expect(validateRegistrantClaim(fx.reg, ok).status).toBe("REGISTERED_CURRENTLY");
    expect(validateRegistrantClaim(fx.reg, { ...ok, chain: [...reg].reverse() }).accepted).toBe(false);
    expect(validateRegistrantClaim(fx.reg, { ...ok, registrant_duns: FENWAL }).accepted).toBe(false);
    const ev = ids((fx.reg.getRow(fx.event, 0) as ToolRow)["p"]);
    const evc = { event_id: "E-HELENE-2024", site_duns: NC, chain: ev, evidence: [{ call: fx.event, row: 0 }] };
    expect(validateEventLinkClaim(fx.reg, evc).status).toBe("EVENT_REPORTED");
    expect(validateEventLinkClaim(fx.reg, { ...evc, chain: [...ev].reverse() }).accepted).toBe(false);
    expect(validateEventLinkClaim(fx.reg, { ...evc, chain: null }).accepted).toBe(false);
  });
});
