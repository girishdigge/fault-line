// NX-T1 (a)(b)(f): model actions reconcile by key, page per group key, and selection never makes a model.
import { describe, expect, it } from "vitest";
import { isRefusal } from "../../web/src/explore/state/budget.js";
import { addDeferredGroup, addExpansion, addGroupPage, addSummary, collapse, emptyModel, expansionOffset, groupKey, hide, moreFor, open, relayout, setFilters, unhide, type GraphModel } from "../../web/src/explore/state/model.js";
import { createSelectionStore } from "../../web/src/explore/state/selection.js";
import { bucket, expansion, members, node, page, prov, summary } from "./fixtures.js";
const model = (r: unknown): GraphModel => { if (isRefusal(r)) throw new Error("unexpected refusal"); return r as GraphModel; };
const root = node(1, "Establishment");
const start = () => open(root, prov, "radial", "search");
describe("reconciliation by key (a)", () => {
  it("a node or edge returned twice yields one record", () => {
    const m = members(1, 1, 3);
    const once = model(addExpansion(start(), expansion(root, m, 0, 3)));
    const twice = model(addExpansion(once, expansion(root, { nodes: [...m.nodes, ...m.nodes], edges: [...m.edges, ...m.edges] }, 0, 3)));
    expect(once.nodes.size).toBe(4);
    expect(twice.nodes.size).toBe(4);
    expect(twice.edges.size).toBe(3);
    expect(twice.nodes.get("n2")).toBe(once.nodes.get("n2")); // first record kept, shared between snapshots
  });
  it("a payload with nothing new reuses the node and edge maps", () => {
    const m = members(1, 1, 2);
    const once = model(addExpansion(start(), expansion(root, m, 0, 2)));
    const again = model(addExpansion(once, expansion(root, m, 0, 2)));
    expect(again.nodes).toBe(once.nodes);
    expect(again.edges).toBe(once.edges);
  });
  it("a member shared by two groups is stored once and counted as a member of both", () => {
    const s = model(addSummary(start(), summary(root, [bucket("a", 5), bucket("b", 5)])));
    const shared = members(1, 1, 2);
    const a = model(addGroupPage(s, page(groupKey("n1", "a"), 0, 5, shared)));
    const b = model(addGroupPage(a, page(groupKey("n1", "b"), 0, 5, shared)));
    expect(b.nodes.size).toBe(3);
    expect(b.groups.get(groupKey("n1", "a"))?.members.size).toBe(2);
    expect(b.groups.get(groupKey("n1", "b"))?.members.size).toBe(2);
  });
});
describe("paging per group key (b)", () => {
  it("each group keeps its own offset and unique-member count", () => {
    const s = model(addSummary(start(), summary(root, [bucket("a", 100), bucket("b", 100)])));
    const ka = groupKey("n1", "a"), kb = groupKey("n1", "b");
    const p1 = model(addGroupPage(s, page(ka, 0, 100, members(1, 10, 50))));
    const p2 = model(addGroupPage(p1, page(ka, 50, 100, members(1, 60, 50))));
    expect(p2.groups.get(ka)).toMatchObject({ nextOffset: 100, loaded: 100 });
    expect(p2.groups.get(kb)).toMatchObject({ nextOffset: 0, loaded: 0 });
  });
  it("loaded counts unique members while the offset advances by rows returned", () => {
    const s = model(addSummary(start(), summary(root, [bucket("a", 10)])));
    const k = groupKey("n1", "a");
    const m = members(1, 10, 3);
    const p1 = model(addGroupPage(s, page(k, 0, 10, m)));
    const p2 = model(addGroupPage(p1, page(k, 3, 10, m))); // server returned the same members again
    expect(p2.groups.get(k)).toMatchObject({ loaded: 3, nextOffset: 6 });
  });
  it("a group is drawn until its rows are consumed, then it no longer counts as 'more'", () => {
    const s = model(addSummary(start(), summary(root, [bucket("a", 4)])));
    expect(moreFor(s).get("n1")).toBe(4);
    const k = groupKey("n1", "a");
    const done = model(addGroupPage(s, page(k, 0, 4, members(1, 10, 4))));
    expect(moreFor(done).has("n1")).toBe(false);
  });
  it("a page for an unknown group is ignored and returns the same model", () => {
    const s = start();
    expect(addGroupPage(s, page("n1|gone", 0, 1, members(1, 10, 1)))).toBe(s);
  });
  it("a deferred bucket becomes one drawn group", () => {
    const s = model(addSummary(start(), summary(root, [], undefined, [bucket("late", 9)])));
    expect(s.groups.size).toBe(0);
    const d = model(addDeferredGroup(s, "n1", "late"));
    expect(d.groups.has(groupKey("n1", "late"))).toBe(true);
    expect(d.deferred.get("n1")).toEqual([]);
  });
  it("vNext expansion pages per node via expansionOffset", () => {
    const e1 = model(addExpansion(start(), expansion(root, members(1, 1, 25), 0, 60)));
    expect(expansionOffset(e1, "n1")).toBe(25);
    const e2 = model(addExpansion(e1, expansion(root, members(1, 100, 25), 25, 60)));
    expect(expansionOffset(e2, "n1")).toBe(50);
    expect(expansionOffset(e2, "n2")).toBe(0);
  });
});
describe("other actions", () => {
  it("collapse removes leaves and the node's paging; hide and unhide keep records", () => {
    const e = model(addExpansion(start(), expansion(root, members(1, 1, 3), 0, 9)));
    const c = collapse(e, "n1");
    expect([...c.nodes.keys()]).toEqual(["n1"]);
    expect(expansionOffset(c, "n1")).toBe(0);
    const h = hide(e, "n2");
    expect(h.nodes.has("n2")).toBe(true);
    expect(h.hidden.has("n2")).toBe(true);
    expect(unhide(h, "n2")).toMatchObject({ hidden: new Set() });
  });
  it("relayout is deterministic and focus sits at the origin", () => {
    const e = model(addExpansion(start(), expansion(root, members(1, 1, 6), 0, 6)));
    const a = relayout(e, "radial", "n1"), b = relayout(e, "radial", "n1");
    expect([...a.positions]).toEqual([...b.positions]);
    expect(a.positions.get("n1")).toEqual({ x: 0, y: 0 });
  });
  it("setFilters stores filters without touching graph data", () => {
    const s = start();
    const f = setFilters(s, { types: new Set(["Product"]), rels: new Set() });
    expect(f.nodes).toBe(s.nodes);
    expect(f.filters.types.has("Product")).toBe(true);
  });
  it("emptyModel is empty", () => { expect(emptyModel().nodes.size).toBe(0); });
});
describe("selection is outside the model (f)", () => {
  it("select and hover notify subscribers and never produce a model", () => {
    const m = start();
    const store = createSelectionStore();
    let calls = 0;
    const off = store.subscribe(() => { calls++; });
    store.select({ kind: "node", key: "n1" });
    store.hover("n1");
    store.select({ kind: "node", key: "n1" }); // same value: no notification
    expect(calls).toBe(2);
    expect(store.getSnapshot()).toEqual({ selected: { kind: "node", key: "n1" }, hovered: "n1" });
    off();
    store.select(null);
    expect(calls).toBe(2);
    expect(m).toBe(m);
    expect(Object.keys(store).sort()).toEqual(["getSnapshot", "hover", "select", "subscribe"]); // no model access at all
  });
});
