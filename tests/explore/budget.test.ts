// NX-T1 (c)(d): visual budget accounting and refusals.
import { describe, expect, it } from "vitest";
import { count, EDGE_LIMIT, isRefusal, NODE_LIMIT, reserve, type Refusal } from "../../web/src/explore/state/budget.js";
import { addExpansion, addGroupPage, addSummary, groupKey, hide, open, type GraphModel } from "../../web/src/explore/state/model.js";
import { bucket, expansion, members, node, page, prov, summary } from "./fixtures.js";
const root = node(1, "Establishment");
const ok = (r: unknown): GraphModel => { if (isRefusal(r)) throw new Error(`refused: ${JSON.stringify(r)}`); return r as GraphModel; };
describe("counts (c)", () => {
  it("visualNodes = stored + groups and visualEdges = stored + connectors, separately", () => {
    const inline = members(1, 1, 4);
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 50), bucket("b", 7)], inline)));
    expect(count(m)).toEqual({ storedNodes: 5, groups: 2, storedEdges: 4, connectors: 2, visualNodes: 7, visualEdges: 6 });
  });
  it("North Cove shape: 8 stored nodes + 6 groups = 14 visual nodes; 7 stored edges + 6 connectors = 13", () => {
    const inline = members(1, 1, 7);
    const groups = Array.from({ length: 6 }, (_, i) => bucket(`g${i}`, 100 + i));
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, groups, inline)));
    expect(count(m)).toMatchObject({ storedNodes: 8, groups: 6, storedEdges: 7, connectors: 6, visualNodes: 14, visualEdges: 13 });
  });
  it("hidden nodes, their edges and their groups are not counted; a loaded group stops counting", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 3)], members(1, 1, 2))));
    expect(count(hide(m, "n2")).visualNodes).toBe(count(m).visualNodes - 1);
    expect(count(hide(m, "n2")).visualEdges).toBe(count(m).visualEdges - 1);
    expect(count(hide(m, "n1"))).toMatchObject({ groups: 0, connectors: 0, storedNodes: 2, storedEdges: 0 });
    const done = ok(addGroupPage(m, page(groupKey("n1", "a"), 0, 3, members(1, 10, 3))));
    expect(count(done)).toMatchObject({ groups: 0, connectors: 0 });
  });
  it("deferred buckets are not counted", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [], undefined, [bucket("late", 90)])));
    expect(count(m)).toMatchObject({ groups: 0, visualNodes: 1 });
  });
});
describe("refusal (d)", () => {
  const full = (): GraphModel => {
    let m = open(root, prov, "radial");
    for (let from = 0; from < 249; from += 83) m = ok(addExpansion(m, expansion(root, members(1, 1000 + from, Math.min(83, 249 - from)), from, 249)));
    return m;
  };
  it("node limit: returns the reference-equal model through a Refusal and fills every field", () => {
    const m = full();
    expect(count(m).visualNodes).toBeLessThanOrEqual(NODE_LIMIT);
    const r = addExpansion(m, expansion(root, members(1, 5000, 10), 249, 400));
    expect(isRefusal(r)).toBe(true);
    const ref = r as Refusal;
    expect(ref).toMatchObject({ budget: "nodes", current: count(m).visualNodes, limit: NODE_LIMIT });
    expect(ref.projected).toBeGreaterThan(NODE_LIMIT);
    expect(ref.options.length).toBeGreaterThan(0);
  });
  it("the model is unchanged after a refusal: same maps, same positions", () => {
    const m = full();
    const before = { nodes: m.nodes, edges: m.edges, positions: m.positions, groups: m.groups };
    addExpansion(m, expansion(root, members(1, 5000, 10), 249, 400));
    expect({ nodes: m.nodes, edges: m.edges, positions: m.positions, groups: m.groups }).toEqual(before);
    expect(m.nodes).toBe(before.nodes);
  });
  it("reserve checks nodes and edges separately; edge limit counts connectors", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 9)])));
    expect(reserve(m, { nodes: NODE_LIMIT - 2, edges: 0 })).toBeNull();
    expect(reserve(m, { nodes: NODE_LIMIT - 1, edges: 0 })).toMatchObject({ budget: "nodes", current: 2, projected: NODE_LIMIT + 1 });
    expect(reserve(m, { nodes: 0, edges: EDGE_LIMIT - 1 })).toBeNull();
    expect(reserve(m, { nodes: 0, edges: EDGE_LIMIT })).toMatchObject({ budget: "edges", current: 1, projected: EDGE_LIMIT + 1, limit: EDGE_LIMIT });
  });
  it("a refused group page leaves the group's paging untouched", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 600)])));
    const r = addGroupPage(m, page(groupKey("n1", "a"), 0, 600, members(1, 10, 260)));
    expect(isRefusal(r)).toBe(true);
    expect(m.groups.get(groupKey("n1", "a"))?.nextOffset).toBe(0);
  });
});
