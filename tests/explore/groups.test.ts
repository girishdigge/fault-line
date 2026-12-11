// DS-T6 (b): group items and presentation connectors derived from the model. Direction, ids, deferred buckets and the stored-edge boundary.
import { describe, expect, it } from "vitest";
import { CONNECTOR_PREFIX, connectorEnds, groupItems } from "../../web/src/explore/canvas/groups.js";
import { count, groupDrawn, isRefusal } from "../../web/src/explore/state/budget.js";
import { NODE_H, NODE_W } from "../../web/src/explore/layout.js";
import { addExpansion, addSummary, EXPAND_SIG, groupKey, open, type GraphModel } from "../../web/src/explore/state/model.js";
import { bucket, expansion, members, node, prov, summary } from "./fixtures.js";
const root = node(1, "Establishment");
const ok = (r: unknown): GraphModel => { if (isRefusal(r)) throw new Error("refused"); return r as GraphModel; };
const items = (m: GraphModel, visible: string[] = [...m.nodes.keys()]) => groupItems({ groups: m.groups, positions: m.positions, drawn: (g) => groupDrawn(m, g), visibleParents: new Set(visible) });
const withDirection = (b: ReturnType<typeof bucket>, d: "in" | "out") => ({ ...b, signature: { ...b.signature, direction: d } });
describe("connector direction follows the bucket signature", () => {
  it("in: group → parent; out: parent → group", () => {
    expect(connectorEnds("in", "n1", "g")).toEqual({ source: "g", target: "n1" });
    expect(connectorEnds("out", "n1", "g")).toEqual({ source: "n1", target: "g" });
  });
  it("is applied per drawn group, with the bucket type and count", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 50), withDirection(bucket("b", 7, "DECLARES"), "out")], members(1, 1, 2))));
    const [a, b] = items(m);
    expect(a).toMatchObject({ key: groupKey("n1", "a"), connector: { source: groupKey("n1", "a"), target: "n1", type: "AT", count: 50 } });
    expect(b).toMatchObject({ key: groupKey("n1", "b"), connector: { source: "n1", target: groupKey("n1", "b"), type: "DECLARES", count: 7 } });
  });
});
describe("ids and the stored-edge boundary", () => {
  it("one namespaced connector per drawn group; ids never equal a stored edge key", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 50), bucket("b", 7)], members(1, 1, 3))));
    const out = items(m);
    expect(out).toHaveLength(2);
    expect(new Set(out.map((i) => i.connector.id)).size).toBe(2);
    for (const i of out) expect(i.connector.id.startsWith(CONNECTOR_PREFIX)).toBe(true);
    const stored = new Set([...m.edges.keys()]);
    for (const i of out) expect(stored.has(i.connector.id)).toBe(false);
  });
  it("connectors are not added to the model and do not change stored counts", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 50)], members(1, 1, 3))));
    const before = [...m.edges.keys()];
    const c = count(m);
    items(m);
    expect([...m.edges.keys()]).toEqual(before);
    expect(c.storedEdges).toBe(3);
    expect(c.connectors).toBe(1);
  });
  it("deferred buckets and groups whose parent is not visible produce nothing", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 50)], members(1, 1, 1), [bucket("d", 900)])));
    expect(m.deferred.size).toBe(1);
    expect(items(m)).toHaveLength(1);
    expect(items(m, [])).toHaveLength(0);
  });
});

// The live `expand` route is called with dir=any: totalMatching counts every matching type and both directions (server/explore/service.ts expand,
// templates ex_expand_count), and the first returned edge says nothing about the rest. addExpansion therefore builds a mixed group.
const expand = (m: GraphModel, center: ReturnType<typeof node>, ms: ReturnType<typeof members>, offset: number, total: number): GraphModel => ok(addExpansion(m, expansion(center, ms, offset, total)));
const rects = (m: GraphModel) => [...m.positions].map(([key, p]) => ({ key, ...p }));
const overlaps = (m: GraphModel): string[] => {
  const r = rects(m), out: string[] = [];
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i]!, b = r[j]!; if (Math.abs(a.x - b.x) < NODE_W && Math.abs(a.y - b.y) < NODE_H) out.push(`${a.key} / ${b.key}`); }
  return out;
};
describe("live expand route: the mixed remainder (real route data)", () => {
  it("is labelled with no type or direction, and the aggregate count", () => {
    const m = expand(open(root, prov, "radial"), root, members(1, 1, 3), 0, 40);
    const [i] = items(m);
    const g = m.groups.get(groupKey("n1", EXPAND_SIG))!;
    expect(g.bucket.count).toBe(40);
    expect(i?.connector).toMatchObject({ id: `${CONNECTOR_PREFIX}${groupKey("n1", EXPAND_SIG)}`, source: "n1", target: groupKey("n1", EXPAND_SIG), type: null, direction: null, count: 40 });
  });
  it("is not drawn once every matching relationship has been paged in", () => {
    const m = expand(open(root, prov, "radial"), root, members(1, 1, 3), 0, 3);
    expect(items(m)).toHaveLength(0);
  });
  it("has a position of its own, apart from the parent, the members and every other node", () => {
    const m = expand(open(root, prov, "radial"), root, members(1, 1, 3), 0, 40);
    expect(m.positions.has(groupKey("n1", EXPAND_SIG))).toBe(true);
    expect(overlaps(m)).toEqual([]);
  });
  it("keeps every existing position through successive expansions, and gives each new parent its own group", () => {
    const m1 = expand(open(root, prov, "radial"), root, members(1, 1, 3), 0, 40);
    const second = node(2);
    const m2 = expand(m1, second, members(2, 10, 3), 0, 30);
    for (const [k, p] of m1.positions) expect(m2.positions.get(k), k).toEqual(p);
    expect(items(m2).map((i) => i.key)).toEqual([groupKey("n1", EXPAND_SIG), groupKey("n2", EXPAND_SIG)]);
    expect(overlaps(m2)).toEqual([]);
    // A later page of the same parent does not move its group.
    const m3 = expand(m2, root, members(1, 20, 3), 3, 40);
    expect(m3.positions.get(groupKey("n1", EXPAND_SIG))).toEqual(m1.positions.get(groupKey("n1", EXPAND_SIG)));
    expect(items(m3)).toHaveLength(2);
  });
  it("is deterministic: the same responses give the same positions and ids", () => {
    const run = () => expand(expand(open(root, prov, "radial"), root, members(1, 1, 3), 0, 40), node(2), members(2, 10, 3), 0, 30);
    const a = run(), b = run();
    expect([...a.positions]).toEqual([...b.positions]);
    expect(items(a)).toEqual(items(b));
  });
  it("connector metadata does not change the stored counts", () => {
    const m = expand(open(root, prov, "radial"), root, members(1, 1, 3), 0, 40);
    expect(count(m)).toMatchObject({ storedEdges: 3, groups: 1, connectors: 1 });
  });
});
describe("summary groups (synthetic: addSummary is not wired into the live Explorer)", () => {
  it("several groups of one parent each have a position and do not overlap members", () => {
    const m = ok(addSummary(open(root, prov, "radial"), summary(root, [bucket("a", 50), withDirection(bucket("b", 7, "DECLARES"), "out"), bucket("c", 9, "FOR")], members(1, 1, 4))));
    expect(items(m)).toHaveLength(3);
    for (const i of items(m)) expect(m.positions.has(i.key)).toBe(true);
    expect(overlaps(m)).toEqual([]);
  });
});
