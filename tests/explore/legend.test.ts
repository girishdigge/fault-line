// DS-T6 (c): the legend is built from the visible graph. Stored types and presentation connectors are separate lists; a connector is never a stored count.
import { describe, expect, it } from "vitest";
import { buildLegend } from "../../web/src/explore/panels/legend.js";
import { edge, node } from "./fixtures.js";
const nodes = [node(1, "Establishment"), node(2, "Declaration"), node(3, "Declaration"), node(4, "Product")];
const edges = [edge(1, 2, 1, "AT"), edge(2, 3, 1, "AT"), edge(3, 2, 4, "FOR"), edge(4, 1, 4, "AFFECTED")];
describe("visible node and stored relationship types", () => {
  it("lists exactly the types present, with counts, in the fixed schema order", () => {
    const m = buildLegend({ nodes, edges });
    expect(m.nodeTypes).toEqual([{ label: "Establishment", count: 1 }, { label: "Product", count: 1 }, { label: "Declaration", count: 2 }]);
    expect(m.stored.map((r) => [r.type, r.count, r.category])).toEqual([["AFFECTED", 1, "other"], ["AT", 2, "declaration"], ["FOR", 1, "declaration"]]);
  });
  it("omits a type with no visible edge: a filtered-out type is not listed", () => {
    const visible = edges.filter((e) => e.type !== "AT");
    expect(buildLegend({ nodes, edges: visible }).stored.map((r) => r.type)).toEqual(["AFFECTED", "FOR"]);
  });
  it("updates with the visible graph and is stable for the same input in any order", () => {
    const a = buildLegend({ nodes, edges }), b = buildLegend({ nodes: [...nodes].reverse(), edges: [...edges].reverse() });
    expect(b).toEqual(a);
    expect(buildLegend({ nodes: [], edges: [] })).toEqual({ nodeTypes: [], stored: [], connectors: [] });
  });
});
describe("presentation connectors", () => {
  it("a typed connector keeps its type; a mixed one (type null) has none and comes last", () => {
    const m = buildLegend({ nodes, edges, connectors: [{ type: null, count: 40 }, { type: "DECLARES", count: 7 }, { type: "AT", count: 165 }] });
    expect(m.connectors).toEqual([{ type: "AT", count: 165, connectors: 1 }, { type: "DECLARES", count: 7, connectors: 1 }, { type: null, count: 40, connectors: 1 }]);
  });
  it("counts how many connectors a row stands for and never invents a type for a mixed one", () => {
    const m = buildLegend({ nodes, edges, connectors: [{ type: null, count: 40 }, { type: null, count: 30 }] });
    expect(m.connectors).toEqual([{ type: null, count: 70, connectors: 2 }]);
  });
  it("never changes the stored lists or counts", () => {
    const plain = buildLegend({ nodes, edges });
    const withC = buildLegend({ nodes, edges, connectors: [{ type: "AT", count: 500 }, { type: null, count: 9 }] });
    expect(withC.stored).toEqual(plain.stored);
    expect(withC.nodeTypes).toEqual(plain.nodeTypes);
  });
  it("a connector alone does not create a stored entry", () => {
    expect(buildLegend({ nodes: [], edges: [], connectors: [{ type: "AT", count: 3 }] }).stored).toEqual([]);
  });
});
