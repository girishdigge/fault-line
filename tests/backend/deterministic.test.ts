// Registry and deterministic builders. Requirements 6.1, 6.2, 6.3, 7.1-7.4, 7.6; REG-R1-a/b, REG-C10-c, REG-C11-b.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildPanels, UNRESOLVED_MESSAGE } from "../../server/evidence/deterministic.js";
import { Registry } from "../../server/evidence/registry.js";
import { EXPECTED_SHA256, openStore } from "../../server/relate/store.js";
import { modelTextFor, runTool } from "../../server/tools/run.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import { FACT_KEYS, isFactKey } from "../../shared/facts.js";
import { formatProvenance } from "../../shared/panels.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const signal = new AbortController().signal;
const SITE = "059140764";
const SNAP = "asof_2024_09_25";

async function call(reg: Registry, name: string, args: Record<string, unknown>): Promise<number> {
  const r = await runTool(name, args, signal);
  return reg.add(r, modelTextFor(r), args);
}
const resolve = (reg: Registry) => call(reg, "resolve_establishment", { event_id: "E-HELENE-2024", duns: null, fei: null, address_contains: null });
const analyze = (reg: Registry) => call(reg, "analyze_site_exclusion", { duns: SITE });
const inspect = (reg: Registry, ndc: string | null, lab: string | null = null) =>
  call(reg, "inspect_product_declaration", { site_duns: SITE, labeler_duns: lab, product_ndc: ndc, snapshot: SNAP });

beforeAll(async () => {
  await openStore({ templates: TEMPLATES });
});
afterAll(() => {
  expect(createHash("sha256").update(readFileSync(`${root}data/faultline.rl`)).digest("hex")).toBe(EXPECTED_SHA256);
});

describe("G3 data on the real store", () => {
  it("yields 92 products (35/56/1), registrant 48/9, version rows 95/38/36", async () => {
    const reg = new Registry();
    await resolve(reg);
    await analyze(reg);
    const p = buildPanels(reg);
    expect(p.products).toHaveLength(92);
    expect(new Set(p.products.map((x) => x.ndc)).size).toBe(92);
    expect(p.duplicateProductsDropped).toBe(0);
    const by = (s: string) => p.products.filter((x) => x.state === s).length;
    expect([by("NO_OTHER_DECLARED_SITE"), by("OTHER_DECLARED_SITE"), by("MIXED_ACROSS_VERSIONS")]).toEqual([35, 56, 1]);
    expect(p.exclusionSummary).toMatchObject({ total: 92, noOther: 35, other: 56, mixed: 1, withAlternative: 57, registrantSame: 48, registrantDifferent: 9 });
    expect(p.versionRows).toMatchObject({ totalRows: 95, noAlternativeRows: 38, noAlternativeDistinctProducts: 36 });
    expect(p.versionRows?.aggregates.map((a) => a.rows).sort((a, b) => a - b)).toEqual([9, 38, 48]);
    const f = Object.fromEntries(p.facts.map((x) => [x.key, x.value]));
    expect(f).toMatchObject({
      "exclusion.product.total": 92, "exclusion.product.no_other": 35, "exclusion.product.other": 56, "exclusion.product.mixed": 1,
      "exclusion.product.with_alternative": 57, "exclusion.registrant.same": 48, "exclusion.registrant.different": 9,
      "exclusion.version_rows.total": 95, "exclusion.version_rows.no_alternative_rows": 38, "exclusion.version_rows.no_alternative_distinct": 36,
    });
    expect(p.facts.every((x) => isFactKey(x.key))).toBe(true);
    expect(FACT_KEYS.length).toBe(new Set(FACT_KEYS).size);
  });

  it("labels members provenance members[i], never product_ndc", async () => {
    const reg = new Registry();
    await resolve(reg);
    await analyze(reg);
    for (const prod of buildPanels(reg).products) {
      expect(prod.provenance.field).toBe("members");
      expect(prod.provenance.element).not.toBeNull();
      const text = formatProvenance(prod.provenance);
      expect(text).toMatch(/^analyze_site_exclusion · call 1 · row \d+ · members\[\d+\]$/);
      expect(text).not.toContain("product_ndc");
      const cell = reg.resolveCell(prod.provenance.call, prod.provenance.row, "members", prod.provenance.element);
      expect(cell).toEqual({ ok: true, value: prod.ndc });
    }
  });

  it("shows 0338-0047 as MIXED with both versions", async () => {
    const reg = new Registry();
    await resolve(reg);
    await analyze(reg);
    await inspect(reg, "0338-0047");
    const mixed = buildPanels(reg).products.find((x) => x.ndc === "0338-0047");
    expect(mixed?.state).toBe("MIXED_ACROSS_VERSIONS");
    expect(mixed?.name).toBe("Sodium Chloride");
    expect(mixed?.versions.map((v) => `${v.setid.slice(0, 8)}@${v.version}`).sort()).toEqual(["05dee566@10", "886f889b@10"]);
  });

  it("names are null until inspect_product_declaration supplies them", async () => {
    const reg = new Registry();
    await resolve(reg);
    await analyze(reg);
    expect(buildPanels(reg).products.every((x) => x.name === null && x.versions.length === 0)).toBe(true);
  });

  it("de-duplicates an NDC repeated across rows or calls", async () => {
    const reg = new Registry();
    await resolve(reg);
    await analyze(reg);
    await analyze(reg);
    const p = buildPanels(reg);
    expect(p.products).toHaveLength(92);
    expect(p.duplicateProductsDropped).toBe(92);
    expect(p.exclusionSummary?.total).toBe(92);
  });
});

describe("parties and subject", () => {
  it("REG-R1-a / REG-C11-a: subject and registrant come from the resolve row", async () => {
    const reg = new Registry();
    await resolve(reg);
    const p = buildPanels(reg);
    expect(p.subject?.establishment).toMatchObject({ duns: SITE, fei: "0001025114", eventId: "E-HELENE-2024", impactPeriod: "late September 2024" });
    expect(p.subject?.currentRegistrant).toEqual({ name: "Baxter Healthcare Corporation", duns: "005083209" });
    expect(p.subject?.provenance).toEqual({ call: 0, row: 0 });
  });

  it("REG-C10-c: Baxter is both labeler and current registrant, each grounded", async () => {
    const reg = new Registry();
    await resolve(reg);
    await call(reg, "discover_site_dependencies", { duns: SITE, snapshot: SNAP });
    const parties = buildPanels(reg).parties;
    const baxter = parties.find((x) => x.duns === "005083209");
    expect(baxter?.roles.map((r) => r.role).sort()).toEqual(["current_registrant", "labeler"]);
    for (const r of baxter?.roles ?? []) expect(r.provenance.length).toBeGreaterThan(0);
    expect(baxter).toMatchObject({ labelVersions: 38, productNdcs: 89 });
    const fenwal = parties.find((x) => x.duns === "794519020");
    expect(fenwal?.roles.map((r) => r.role)).toEqual(["labeler"]);
    expect(fenwal).toMatchObject({ labelVersions: 4, productNdcs: 3 });
    expect(parties).toHaveLength(2);
  });

  it("REG-R1-b: 0942-0641 appears once with 2 version rows", async () => {
    const reg = new Registry();
    await resolve(reg);
    await inspect(reg, "0942-0641", "794519020");
    const p = buildPanels(reg);
    expect(p.inspectedProducts.filter((x) => x.ndc === "0942-0641")).toHaveLength(1);
    const prod = p.inspectedProducts[0];
    expect(prod).toMatchObject({ ndc: "0942-0641", name: "ACD-A" });
    expect(prod?.versions).toHaveLength(2);
    expect(p.products).toEqual([]); // no product-grain rows were requested
    expect(p.parties.find((x) => x.duns === "794519020")?.roles.map((r) => r.role)).toEqual(["labeler"]);
  });

  it("REG-C11-b: no resolved establishment -> subject null and no declared-network facts", async () => {
    const reg = new Registry();
    await call(reg, "resolve_establishment", { event_id: null, duns: "000000000", fei: null, address_contains: null });
    await analyze(reg);
    await call(reg, "discover_site_dependencies", { duns: SITE, snapshot: SNAP });
    const p = buildPanels(reg);
    expect(p.subject).toBeNull();
    expect(p.subjectMessage).toBe(UNRESOLVED_MESSAGE);
    expect([p.parties, p.products, p.facts, p.inspectedProducts]).toEqual([[], [], [], []]);
    expect([p.versionRows, p.exclusionSummary, p.labelVersionChanges]).toEqual([null, null, null]);
    expect(p.limitations).toHaveLength(6);
  });
});

describe("label-version changes and registry addressing", () => {
  it("compares 42 label sets, 5 no longer declaring", async () => {
    const reg = new Registry();
    await resolve(reg);
    await call(reg, "compare_label_versions", { site_duns: SITE });
    const p = buildPanels(reg);
    expect(p.labelVersionChanges).toMatchObject({ compared: 42, noLongerDeclaring: 5, note: "the data does not show why" });
    expect(p.facts.find((x) => x.key === "versions.compared")?.value).toBe(42);
    expect(p.facts.find((x) => x.key === "versions.no_longer_declaring")?.value).toBe(5);
  });

  it("resolveCell enforces element-index rules", async () => {
    const reg = new Registry();
    await analyze(reg);
    const row = reg.calls[0]?.rows.findIndex((r) => r["grain"] === "product" && r["state"] === "MIXED_ACROSS_VERSIONS") ?? -1;
    expect(reg.resolveCell(0, row, "members", 0)).toEqual({ ok: true, value: "0338-0047" });
    expect(reg.resolveCell(0, row, "members", null).ok).toBe(false);
    expect(reg.resolveCell(0, row, "members", 1).ok).toBe(false);
    expect(reg.resolveCell(0, row, "state", 0).ok).toBe(false);
    expect(reg.resolveCell(0, row, "state", null).ok).toBe(true);
    expect(reg.resolveCell(0, row, "nope", null).ok).toBe(false);
    expect(reg.resolveCell(0, 99, "state", null).ok).toBe(false);
    expect(reg.resolveCell(5, 0, "state", null).ok).toBe(false);
  });

  it("stores the exact model text and failed calls, and collects only returned graph elements", async () => {
    const reg = new Registry();
    const r = await runTool("analyze_site_exclusion", { duns: SITE }, signal);
    reg.add(r, modelTextFor(r));
    const bad = await runTool("analyze_site_exclusion", { duns: "x" }, signal);
    reg.add(bad, modelTextFor(bad), { duns: "x" });
    expect(reg.calls[0]?.modelText).toBe(modelTextFor(r));
    expect(reg.calls[1]).toMatchObject({ ok: false, rows: [], error: { code: "INVALID_ARGUMENTS" } });
    expect(reg.callsOf("analyze_site_exclusion")).toHaveLength(1);
    expect(reg.elements).toEqual([]);
    expect(reg.getElement("not-returned")).toBeUndefined();
  });

  it("collects node and relationship values from rows by elementId", () => {
    const reg = new Registry();
    const node = { kind: "node" as const, elementId: "n1", labels: ["Establishment"], properties: {} };
    const rel = { kind: "relationship" as const, elementId: "r1", type: "AT", startElementId: "d1", endElementId: "n1", properties: {} };
    reg.add({ ok: true, tool: "resolve_establishment", args: {}, rows: [{ n: node, path: [rel, node] }], totalRows: 1, rowsCapped: false }, "t");
    expect(reg.elements.map((e) => e.elementId).sort()).toEqual(["n1", "r1"]);
    expect(reg.elementLocation("r1")).toEqual({ call: 0, row: 0, field: "path" });
    expect(reg.getElement("n1")).toBe(node);
  });
});
