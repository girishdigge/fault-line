// NX-T1 (e): 50-step undo/redo with structural sharing.
import { describe, expect, it } from "vitest";
import { canRedo, canUndo, createHistory, HISTORY_LIMIT, push, redo, undo } from "../../web/src/explore/state/history.js";
import { addExpansion, open, type GraphModel } from "../../web/src/explore/state/model.js";
import { isRefusal } from "../../web/src/explore/state/budget.js";
import { expansion, members, node, prov } from "./fixtures.js";
describe("history", () => {
  it("undoes and redoes 50 steps in order", () => {
    let h = createHistory(0);
    for (let i = 1; i <= 50; i++) h = push(h, `step ${i}`, i);
    for (let i = 49; i >= 0; i--) { h = undo(h); expect(h.present.model).toBe(i); }
    expect(canUndo(h)).toBe(false);
    for (let i = 1; i <= 50; i++) { h = redo(h); expect(h.present.model).toBe(i); }
    expect(canRedo(h)).toBe(false);
  });
  it("keeps at most 50 back and 50 forward", () => {
    let h = createHistory(0);
    for (let i = 1; i <= 80; i++) h = push(h, `s${i}`, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]?.model).toBe(30);
    for (let i = 0; i < 80; i++) h = undo(h);
    expect(h.future).toHaveLength(HISTORY_LIMIT);
  });
  it("a new action clears the redo stack; undo or redo at the ends is a no-op", () => {
    let h = push(push(createHistory(0), "a", 1), "b", 2);
    h = push(undo(h), "c", 3);
    expect(canRedo(h)).toBe(false);
    expect(undo(createHistory(0))).toEqual(createHistory(0));
    expect(redo(h)).toBe(h);
  });
  it("pushing a reference-equal model (refused action) records nothing", () => {
    const h = createHistory({ x: 1 });
    expect(push(h, "refused", h.present.model)).toBe(h);
  });
  it("snapshots share unchanged records", () => {
    const root = node(1, "Establishment");
    const first = open(root, prov, "radial");
    const second = addExpansion(first, expansion(root, members(1, 1, 3), 0, 3)) as GraphModel;
    expect(isRefusal(second)).toBe(false);
    const h = push(createHistory(first), "expand", second);
    expect(h.past[0]?.model.nodes.get("n1")).toBe(h.present.model.nodes.get("n1"));
  });
});
