// Canonical facts (requirement 11) against the real store: Rev 2 F-01..F-19 plus fixture comparisons (D-04..D-21).
// Requirements 11.1, 11.2, 9.6. Read-only; the store hash is checked after the suite.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EXPECTED_SHA256, openStore, runTemplate, storeInfo } from "../../server/relate/store.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const readJson = (p: string): any => JSON.parse(readFileSync(`${root}${p}`, "utf8")); // eslint-disable-line @typescript-eslint/no-explicit-any
const B = readJson("tests/fixtures/faultline-baseline.json");
const A = readJson("tests/fixtures/faultline-baseline-addendum-rev2.json");
const signal = new AbortController().signal;
const NC = "059140764";
const BAXTER = "005083209";
const FENWAL = "794519020";

const NC_MFG =
  "MATCH (nc:Establishment {duns_s:$d})<-[:AT]-(dx:Declaration {operation:'manufacture'})<-[:DECLARES]-(lv:LabelVersion {nc_asof:true}) MATCH (dx)-[:FOR]->(p:Product)";

const templates = {
  totals: `${NC_MFG} RETURN count(DISTINCT p) AS products, count(DISTINCT [p.ndc_s, lv.lvid]) AS versionRows, count(DISTINCT lv) AS lvs, count(DISTINCT dx) AS decls`,
  states: `${NC_MFG} OPTIONAL MATCH (lv)-[:DECLARES]->(dy:Declaration {operation:'manufacture'})-[:FOR]->(p), (dy)-[:AT]->(alt:Establishment) WHERE alt <> nc WITH p, lv, collect(DISTINCT alt.duns_s) AS a WITH p, collect(size(a)) AS n RETURN p.ndc_s AS ndc, CASE WHEN all(x IN n WHERE x=0) THEN 'NONE' WHEN all(x IN n WHERE x>0) THEN 'ALL' ELSE 'MIXED' END AS s`,
  rowStates: `${NC_MFG} OPTIONAL MATCH (lv)-[:DECLARES]->(dy:Declaration {operation:'manufacture'})-[:FOR]->(p), (dy)-[:AT]->(alt:Establishment) WHERE alt <> nc WITH p, lv, count(DISTINCT alt) AS n RETURN p.ndc_s AS ndc, lv.lvid AS lvid, n`,
  altRegistrants: `${NC_MFG} MATCH (lv)-[:DECLARES]->(dy:Declaration {operation:'manufacture'})-[:FOR]->(p), (dy)-[:AT]->(alt:Establishment) WHERE alt <> nc OPTIONAL MATCH (alt)-[:REGISTERED_BY]->(r:Organization) RETURN p.ndc_s AS ndc, collect(DISTINCT r.duns_s) AS regs`,
  labelers: "MATCH (:Establishment {duns_s:$d})<-[:AT]-(:Declaration {operation:'manufacture'})<-[:DECLARES]-(lv:LabelVersion {nc_asof:true})-[:LABELED_BY]->(o:Organization) RETURN o.duns_s AS duns, count(DISTINCT lv) AS n ORDER BY n DESC",
  fenwal:
    "MATCH (o:Organization {duns_s:$f})<-[:LABELED_BY]-(lv:LabelVersion {nc_asof:true})-[:DECLARES]->(d:Declaration {operation:'manufacture'})-[:AT]->(:Establishment {duns_s:$d}) MATCH (d)-[:FOR]->(p:Product) RETURN collect(DISTINCT p.ndc_s) AS ndcs, o.name AS name",
  site: "MATCH (e:Establishment {duns_s:$d})-[:REGISTERED_BY]->(r:Organization) RETURN e.fei AS fei, r.name AS reg, r.duns_s AS regd",
  forFwd: "MATCH (:Declaration)-[r:FOR]->(:Product) RETURN count(r) AS n",
  forRev: "MATCH (:Product)-[r:FOR]->(:Declaration) RETURN count(r) AS n",
  event:
    "MATCH (e:Event {eid_s:'E-HELENE-2024'}) RETURN toString(e.asof_date) AS asof, toString(e.snapshot_cutoff) AS cut, toString(e.closure_announced) AS clo, e.impact_period AS ip, toString(e.date) AS stored",
  orgOrg: "MATCH (:Organization)-[r]-(:Organization) RETURN count(r) AS n",
  write: "CREATE (:X)",
  ops: "MATCH (:Establishment {duns_s:$d})<-[:AT]-(d:Declaration)<-[:DECLARES]-(:LabelVersion {nc_asof:true}) RETURN d.operation AS op, count(DISTINCT d) AS n ORDER BY op",
  noAltByLabeler: `${NC_MFG}, (lv)-[:LABELED_BY]->(o:Organization) RETURN o.duns_s AS duns, collect(DISTINCT p.ndc_s) AS ndcs`,
  leakage: "MATCH (lv:LabelVersion {nc_asof:true}) WITH lv.setid AS s, count(lv) AS n WHERE n > 1 RETURN count(s) AS n",
  affected: "MATCH (e:Event {eid_s:'E-HELENE-2024'})-[:AFFECTED]->(x:Establishment) RETURN x.duns_s AS duns",
  labelCounts: "MATCH (n) UNWIND labels(n) AS l RETURN l AS label, count(*) AS n ORDER BY label",
  relCounts: "MATCH ()-[r]->() RETURN type(r) AS type, count(r) AS n ORDER BY type",
};

type Row = Record<string, unknown>;
const q = (id: keyof typeof templates, params: Record<string, string> = {}): Promise<Row[]> => runTemplate(id, params, signal);
const sha = (): string => createHash("sha256").update(readFileSync(`${root}data/faultline.rl`)).digest("hex");

beforeAll(async () => {
  await openStore({ templates });
});
afterAll(() => {
  expect(sha()).toBe(EXPECTED_SHA256);
});

describe("F-01..F-03 North Cove totals", () => {
  it("F-01/F-02/F-03 92 product NDCs, 95 product-version rows, 42 as-of label versions", async () => {
    const [t] = await q("totals", { d: NC });
    expect(t?.["products"]).toBe(92);
    expect(t?.["versionRows"]).toBe(95);
    expect(t?.["lvs"]).toBe(42);
    expect(t?.["decls"]).toBe(95);
  });
  it("D-04 totals match the baseline fixture", async () => {
    const [t] = await q("totals", { d: NC });
    const f = B.north_cove.totals;
    expect([t?.["products"], t?.["versionRows"], t?.["lvs"], t?.["decls"]]).toEqual([f.product_ndcs, f.product_version_rows, f.label_versions, f.declarations]);
    expect(A.product_grain.total).toBe(92);
  });
});

describe("F-04..F-08 product-grain states", () => {
  it("F-04..F-07 35 / 56 / 1 states and 57 with another declared establishment", async () => {
    const st = await q("states", { d: NC });
    const cnt = (s: string): number => st.filter((r) => r["s"] === s).length;
    expect(st).toHaveLength(92);
    expect([cnt("NONE"), cnt("ALL"), cnt("MIXED")]).toEqual([35, 56, 1]);
    expect(cnt("ALL") + cnt("MIXED")).toBe(57);
  });
  it("F-08 0338-0047 is the only mixed product", async () => {
    const st = await q("states", { d: NC });
    expect(st.filter((r) => r["s"] === "MIXED").map((r) => r["ndc"])).toEqual(["0338-0047"]);
  });
  it("D-05 states equal the addendum fixture", async () => {
    const st = await q("states", { d: NC });
    const g = A.product_grain;
    const cnt = (s: string): number => st.filter((r) => r["s"] === s).length;
    expect([cnt("NONE"), cnt("ALL"), cnt("MIXED")]).toEqual([g.NO_OTHER_DECLARED_SITE, g.OTHER_DECLARED_SITE, g.MIXED_ACROSS_VERSIONS]);
    expect(cnt("NONE")).toBe(g.headline.no_other_declared_site);
    expect(cnt("ALL") + cnt("MIXED")).toBe(g.headline.at_least_one_other_declared_site);
    expect(st.filter((r) => r["s"] === "MIXED").map((r) => r["ndc"])).toEqual(A.mixed_products.map((m: { ndc: string }) => m.ndc));
  });
  it("D-06 0338-0047 has one version with an alternative and one without", async () => {
    const rows = (await q("rowStates", { d: NC })).filter((r) => r["ndc"] === "0338-0047");
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => Number(r["n"]) > 0).sort()).toEqual([false, true]);
    expect(A.mixed_products[0].versions).toHaveLength(2);
  });
});

describe("version-row grain and registrant classes", () => {
  it("D-07 38 version rows with no alternative cover 36 distinct products", async () => {
    const rows = (await q("rowStates", { d: NC })).filter((r) => Number(r["n"]) === 0);
    expect(rows).toHaveLength(38);
    expect(new Set(rows.map((r) => r["ndc"])).size).toBe(36);
    const g = A.product_version_row_grain;
    expect([g.no_alternative_rows, g.no_alternative_distinct_products, g.total_rows]).toEqual([38, 36, 95]);
  });
  it("D-08 registrant classes 48 / 9 among the 57 products with an alternative", async () => {
    const rows = await q("altRegistrants", { d: NC });
    expect(rows).toHaveLength(57);
    const same = rows.filter((r) => (r["regs"] as string[]).length === 1 && (r["regs"] as string[])[0] === BAXTER).length;
    const c = A.current_registrant_classes_product_grain;
    expect([same, rows.length - same]).toEqual([48, 9]);
    expect([c.all_alternatives_current_registrant_005083209, c.different_current_registrant]).toEqual([48, 9]);
  });
  it("D-09 version-row registrant classes in the fixture agree with 48 / 9 / 38", () => {
    const cls = B.north_cove.site_exclusion.by_product_version_row.current_registrant_class;
    expect(cls.map((c: { units: number }) => c.units)).toEqual([48, 9, 38]);
  });
  it("D-10 products without an alternative split by labeler 32 Baxter / 3 Fenwal", async () => {
    const none = new Set((await q("states", { d: NC })).filter((r) => r["s"] === "NONE").map((r) => r["ndc"]));
    const by = await q("noAltByLabeler", { d: NC });
    const n = (duns: string): number => new Set((by.find((r) => r["duns"] === duns)?.["ndcs"] as string[]).filter((x) => none.has(x))).size;
    const f = B.north_cove.site_exclusion.by_product.no_other_site_by_labeler;
    expect([n(BAXTER), n(FENWAL)]).toEqual([32, 3]);
    expect(f.map((x: { product_ndcs: number }) => x.product_ndcs)).toEqual([32, 3]);
  });
});

describe("labelers, Fenwal and site identity", () => {
  it("F-09 Baxter 38 and Fenwal 4 label versions", async () => {
    const lab = await q("labelers", { d: NC });
    expect(lab.map((r) => [r["duns"], r["n"]])).toEqual([[BAXTER, 38], [FENWAL, 4]]);
    expect(B.north_cove.labelers_asof.map((l: { label_versions: number }) => l.label_versions)).toEqual([38, 4]);
  });
  it("F-10/F-11 Fenwal NDCs 0942-0641, 0942-9504, 0942-9505 and labeler name", async () => {
    const [f] = await q("fenwal", { d: NC, f: FENWAL });
    expect([...(f?.["ndcs"] as string[])].sort()).toEqual(["0942-0641", "0942-9504", "0942-9505"]);
    expect(f?.["name"]).toBe("Fenwal, Inc.");
    expect(B.fenwal.labeler).toEqual({ name: "Fenwal, Inc.", duns: FENWAL });
  });
  it("F-12/F-13 North Cove FEI and current registrant", async () => {
    const [e] = await q("site", { d: NC });
    expect(e?.["fei"]).toBe("0001025114");
    expect([e?.["reg"], e?.["regd"]]).toEqual(["Baxter Healthcare Corporation", BAXTER]);
    expect([B.north_cove.site.duns, B.north_cove.site.fei, B.north_cove.site.registrant_duns]).toEqual([NC, "0001025114", BAXTER]);
  });
  it("D-11 operations at North Cove match the baseline, including 19 api manufacture declarations", async () => {
    const ops = await q("ops", { d: NC });
    const got = ops.map((r) => [r["op"], r["n"]]);
    expect(got).toEqual(B.north_cove.operations_at_site_asof.map((o: { operation: string; declarations: number }) => [o.operation, o.declarations]));
    expect(got).toContainEqual(["api manufacture", 19]);
  });
  it("D-12 as-of snapshot has no set with more than one version", async () => {
    const [r] = await q("leakage");
    expect(r?.["n"]).toBe(B.north_cove.snapshot_leakage.sets_with_multiple_asof_versions);
    expect(r?.["n"]).toBe(0);
  });
  it("D-13 the event affects North Cove", async () => {
    const rows = await q("affected");
    expect(rows.map((r) => r["duns"])).toContain(NC);
  });
});

describe("FOR direction, event dates and structure", () => {
  it("F-14 11,585 FOR edges Declaration to Product, 0 reversed", async () => {
    const [f] = await q("forFwd");
    const [r] = await q("forRev");
    expect([f?.["n"], r?.["n"]]).toEqual([11585, 0]);
  });
  it("F-15 snapshot cutoff 2024-09-25, closure 2024-09-29, impact late September 2024", async () => {
    const [ev] = await q("event");
    expect([ev?.["asof"], ev?.["cut"], ev?.["clo"], ev?.["ip"], ev?.["stored"]]).toEqual([
      "2024-09-25",
      "2024-09-25",
      "2024-09-29",
      "late September 2024",
      "2024-09-26",
    ]);
  });
  it("D-14 event fields equal the baseline fixture", async () => {
    const [ev] = await q("event");
    const f = B.event;
    expect([ev?.["asof"], ev?.["cut"], ev?.["clo"], ev?.["ip"], ev?.["stored"]]).toEqual([f.asof_date, f.snapshot_cutoff, f.closure_announced, f.impact_period, f.stored_date]);
  });
  it("F-16 no Organization-Organization relationship", async () => {
    const [oo] = await q("orgOrg");
    expect(oo?.["n"]).toBe(0);
    expect(storeInfo().fingerprint.organizationToOrganization).toBe(0);
  });
  it("D-15 node and relationship totals match the baseline", () => {
    const info = storeInfo();
    expect([info.nodes, info.relationships]).toEqual([B.store.nodes, B.store.relationships]);
  });
  it("D-16 every label count matches the baseline", async () => {
    const got = Object.fromEntries((await q("labelCounts")).map((r) => [r["label"], r["n"]]));
    for (const l of B.store.labels as { label: string; n: number }[]) expect(got[l.label], l.label).toBe(l.n);
  });
  it("D-17 every relationship-type count matches the baseline", async () => {
    const got = Object.fromEntries((await q("relCounts")).map((r) => [r["type"], r["n"]]));
    for (const t of B.store.relationship_types as { type: string; n: number }[]) expect(got[t.type], t.type).toBe(t.n);
  });
});

describe("F-17..F-19 fixtures and read-only", () => {
  it("F-17 baseline fixture totals", () => {
    const t = B.north_cove.totals;
    expect([t.product_ndcs, t.product_version_rows, t.label_versions]).toEqual([92, 95, 42]);
  });
  it("F-18 addendum fixture states", () => {
    const g = A.product_grain;
    expect([g.NO_OTHER_DECLARED_SITE, g.OTHER_DECLARED_SITE, g.MIXED_ACROSS_VERSIONS, A.mixed_products.map((m: { ndc: string }) => m.ndc)]).toEqual([35, 56, 1, ["0338-0047"]]);
  });
  it("F-19 a write statement is refused", async () => {
    await expect(q("write")).rejects.toThrow();
  });
  it("D-18 the packaged store hash is unchanged", () => {
    expect(sha()).toBe(EXPECTED_SHA256);
  });
});
