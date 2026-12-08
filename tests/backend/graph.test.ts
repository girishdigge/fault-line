// T9.1 graph from registry elements. Requirements 10.1, 10.2. Real store, read-only; no key, no network.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addEvidencePaths, buildGraph, EVIDENCE_PATHS_TOOL, evidencePathQueries, GRAPH_TEMPLATES, MAX_PATH_QUERIES } from "../../server/evidence/graph.js";
import { Registry, type GraphElement } from "../../server/evidence/registry.js";
import { runGuided } from "../../server/guided/index.js";
import { createApp } from "../../server/http/routes.js";
import { InvestigationManager } from "../../server/investigations/manager.js";
import { EXPECTED_SHA256, openStore, runTemplate, storeInfo } from "../../server/relate/store.js";
import { TOOL_DEFINITIONS } from "../../server/tools/schemas.js";
import { runTool } from "../../server/tools/run.js";
import { TEMPLATES } from "../../server/tools/templates.js";
const root = fileURLToPath(new URL("../..", import.meta.url));
const FENWAL = "794519020";
const BAXTER = "005083209";
const SITE = "059140764";
beforeAll(async () => {
  await openStore({ templates: { ...TEMPLATES, ...GRAPH_TEMPLATES } });
});
afterAll(() => {
  expect(createHash("sha256").update(readFileSync(`${root}data/faultline.rl`)).digest("hex")).toBe(EXPECTED_SHA256);
});
const dunsOf = (els: GraphElement[], id: string): unknown => {
  const n = els.find((e) => e.elementId === id);
  return n?.kind === "node" ? n.properties["duns_s"] : undefined;
};
async function g1Graph() {
  const r = await runGuided("G1");
  await addEvidencePaths(r.registry, runTemplate, new AbortController().signal);
  return { reg: r.registry, graph: buildGraph(r.registry) };
}
describe("evidence graph (G1, S6R6)", () => {
  it("shows 11 nodes / 13 edges for the 4 Fenwal paths", async () => {
    const { graph } = await g1Graph();
    expect(graph.nodes).toHaveLength(11);
    expect(graph.edges).toHaveLength(13);
    const types: Record<string, number> = {};
    for (const e of graph.edges) types[e.type] = (types[e.type] ?? 0) + 1;
    expect(types).toEqual({ AT: 4, DECLARES: 4, LABELED_BY: 4, REGISTERED_BY: 1 });
    expect(graph.paths).toHaveLength(4);
    expect(graph.paths.every((p) => p.length === 9 && p.every((x) => x !== null))).toBe(true);
  });
  it("draws only registry elements, in stored direction, with no Fenwal-Baxter edge", async () => {
    const { reg, graph } = await g1Graph();
    const all = [...graph.nodes, ...graph.edges];
    for (const e of all) expect(reg.getElement(e.elementId)).toEqual(e);
    const label = (id: string) => graph.nodes.find((n) => n.elementId === id)?.labels[0];
    const dir = new Set(graph.edges.map((e) => `${label(e.startElementId)}-${e.type}->${label(e.endElementId)}`));
    expect([...dir].sort()).toEqual(["Declaration-AT->Establishment", "Establishment-REGISTERED_BY->Organization", "LabelVersion-DECLARES->Declaration", "LabelVersion-LABELED_BY->Organization"]);
    const els = graph.nodes as GraphElement[];
    for (const e of graph.edges) {
      const pair = [dunsOf(els, e.startElementId), dunsOf(els, e.endElementId)].sort();
      expect(pair).not.toEqual([BAXTER, FENWAL].sort());
    }
    const reg1 = graph.edges.find((e) => e.type === "REGISTERED_BY");
    expect(dunsOf(els, reg1?.startElementId ?? "")).toBe(SITE);
    expect(dunsOf(els, reg1?.endElementId ?? "")).toBe(BAXTER);
    expect(reg1?.properties["source"]).toBe("DECRS 2026-12-04");
  });
  it("the UI fixture tests/fixtures/graph-g1.json equals the live G1 graph", async () => {
    const { graph } = await g1Graph();
    expect(JSON.parse(readFileSync(`${root}tests/fixtures/graph-g1.json`, "utf8"))).toEqual(JSON.parse(JSON.stringify(graph)));
  });
  it("G1 through the manager and route: 11 / 13 from the registry; G3 has no declaration paths", async () => {
    const manager = new InvestigationManager({ client: null });
    const app = createApp({ manager, store: storeInfo, aiConfigured: false });
    const get = async (guidedId: string) => {
      const { id } = (await (await app.request("/api/investigations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "guided", guidedId }) })).json()) as { id: string };
      await manager.whenSettled(id);
      return (await (await app.request(`/api/investigations/${id}/graph`)).json()) as { id: string; nodes: unknown[]; edges: unknown[]; paths: unknown[] };
    };
    const g1 = await get("G1");
    expect([g1.nodes.length, g1.edges.length, g1.paths.length]).toEqual([11, 13, 4]);
    const g3 = await get("G3");
    expect([g3.nodes.length, g3.edges.length]).toEqual([0, 0]);
  });
});
describe("registry-only rules (10.2)", () => {
  const node = (id: string, label: string, duns?: string): GraphElement => ({ kind: "node", elementId: id, labels: [label], properties: duns ? { duns_s: duns } : {} });
  const rel = (id: string, type: string, s: string, e: string): GraphElement => ({ kind: "relationship", elementId: id, type, startElementId: s, endElementId: e, properties: {} });
  it("draws no edge whose endpoints are not registry nodes, and nothing from scalar rows", () => {
    const reg = new Registry();
    reg.addDeterministic(EVIDENCE_PATHS_TOOL, {}, [{ lab: node("n1", "Organization", FENWAL), lb: rel("r1", "LABELED_BY", "n2", "n1"), lv: node("n2", "LabelVersion"), dc: rel("r9", "DECLARES", "n2", "model-id") }]);
    // A model-style row that only names ids and duns: no element is created from it.
    reg.addDeterministic("inspect_product_declaration", {}, [{ labeler_duns: FENWAL, site_current_registrant_duns: BAXTER, elementId: "model-edge", edge: "Fenwal-OWNED_BY->Baxter" }]);
    const g = buildGraph(reg);
    expect(g.nodes.map((n) => n.elementId)).toEqual(["n1", "n2"]);
    expect(g.edges.map((e) => e.elementId)).toEqual(["r1"]);
    expect(g.paths).toEqual([["n1", "r1", "n2", null, null, null, null, null, null]]);
  });
  it("path queries come only from inspect_product_declaration rows, de-duplicated and bounded", async () => {
    const reg = new Registry();
    const labs = ["111111111", "222222222", "333333333", "444444444", "555555555", "not-a-duns"];
    reg.add({ ok: true, tool: "inspect_product_declaration", args: { site_duns: SITE, labeler_duns: null, product_ndc: null, snapshot: "asof_2024_09_25" }, rows: [...labs, labs[0]].map((l) => ({ labeler_duns: l })), totalRows: 7, rowsCapped: false }, "");
    reg.add({ ok: true, tool: "discover_site_dependencies", args: { duns: SITE, snapshot: "asof_2024_09_25" }, rows: [{ labeler_duns: "999999999" }], totalRows: 1, rowsCapped: false }, "");
    const q = evidencePathQueries(reg);
    expect(q).toHaveLength(MAX_PATH_QUERIES);
    expect(q.map((x) => x.lab)).toEqual(labs.slice(0, MAX_PATH_QUERIES));
    const seen: string[] = [];
    await addEvidencePaths(reg, async (t) => (seen.push(t), []), new AbortController().signal);
    expect(seen).toEqual(Array(MAX_PATH_QUERIES).fill(EVIDENCE_PATHS_TOOL));
  });
  it("the evidence-path template is not a model tool and cannot be dispatched through runTool", async () => {
    expect(Object.keys(TOOL_DEFINITIONS)).not.toContain(EVIDENCE_PATHS_TOOL);
    const r = await runTool(EVIDENCE_PATHS_TOOL, { site: SITE, lab: FENWAL, snap: "asof_2024_09_25" }, new AbortController().signal);
    expect(r.ok).toBe(false);
    expect(r.ok ? null : r.error.code).toBe("UNKNOWN_TOOL");
  });
});
