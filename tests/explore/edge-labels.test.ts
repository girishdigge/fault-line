// DS-T6 (a), (d), (e): category strokes (DS-D§5.3), the edge-label rule (DS-R7.3, DS-R2.2) and its independence from connector labels.
import { describe, expect, it } from "vitest";
import { RELATIONSHIP_TYPES, type RelationshipType } from "../../shared/explore.js";
import { connectorAriaLabel, connectorText, edgeLabelVisible, edgeWidth, LABEL_EDGE_LIMIT, type LabelFacts } from "../../web/src/explore/canvas/edges/labels.js";
import { CATEGORY_STYLE, CONNECTOR_STYLE, edgeCategory, TOKEN } from "../../web/src/explore/visual.js";
// DS-D§5.3, copied from the design table. Hue is a token name.
const SPEC: Record<RelationshipType, { dash: string | undefined; hue: keyof typeof TOKEN }> = {
  AT: { dash: undefined, hue: "accent" }, DECLARES: { dash: undefined, hue: "accent" }, FOR: { dash: undefined, hue: "accent" },
  LABELED_BY: { dash: "7 4", hue: "ent-organization" }, LISTS: { dash: "7 4", hue: "ent-organization" },
  REGISTERED_BY: { dash: "2 4", hue: "caution" },
  HAS_VERSION: { dash: "10 3 2 3", hue: "ent-label" }, NEXT_VERSION: { dash: "10 3 2 3", hue: "ent-label" },
  AFFECTED: { dash: "1 3", hue: "ent-misc" }, CONTAINS: { dash: "1 3", hue: "ent-misc" }, FOR_PACKAGE: { dash: "1 3", hue: "ent-misc" }, HAS_PACKAGE: { dash: "1 3", hue: "ent-misc" },
};
describe("(a) category strokes follow DS-D§5.3", () => {
  it("the spec covers every stored relationship type", () => {
    expect(Object.keys(SPEC).sort()).toEqual([...RELATIONSHIP_TYPES].sort());
  });
  for (const t of RELATIONSHIP_TYPES) {
    it(`${t}: dash and hue`, () => {
      const c = CATEGORY_STYLE[edgeCategory(t)];
      expect(c.dash).toBe(SPEC[t].dash);
      expect(c.color).toBe(TOKEN[SPEC[t].hue]);
    });
  }
  it("the presentation connector has its own pattern, used by no stored category", () => {
    expect(CONNECTOR_STYLE.dash).toBe("12 3 3 3");
    expect(CONNECTOR_STYLE.color).toBe(TOKEN["text-3"]);
    expect(Object.values(CATEGORY_STYLE).map((c) => c.dash)).not.toContain(CONNECTOR_STYLE.dash);
  });
  it("widths: selected 3, path 2.2, adjacent 2.2, otherwise 1.4", () => {
    const f = { selected: false, onPath: false, adjacent: false };
    expect(edgeWidth({ ...f, selected: true })).toBe(3);
    expect(edgeWidth({ ...f, onPath: true })).toBe(2.2);
    expect(edgeWidth({ ...f, adjacent: true })).toBe(2.2);
    expect(edgeWidth(f)).toBe(1.4);
  });
});
const none: LabelFacts = { edgeCount: 100, selected: false, adjacent: false, hovered: false, onPath: false, zoom: 1 };
const shows = (o: Partial<LabelFacts>) => edgeLabelVisible({ ...none, ...o });
describe("(d) label rule at zoom ≥ 0.75", () => {
  for (const zoom of [0.75, 1, 2.2]) {
    it(`zoom ${zoom}: ≤ 30 edges shows, 30 is included, 31 does not`, () => {
      expect(LABEL_EDGE_LIMIT).toBe(30);
      expect(shows({ zoom, edgeCount: 1 })).toBe(true);
      expect(shows({ zoom, edgeCount: 30 })).toBe(true);
      expect(shows({ zoom, edgeCount: 31 })).toBe(false);
    });
    it(`zoom ${zoom}: in a dense graph, selected, adjacent, hovered and path edges show`, () => {
      expect(shows({ zoom })).toBe(false);
      for (const k of ["selected", "adjacent", "hovered", "onPath"] as const) expect(shows({ zoom, [k]: true }), k).toBe(true);
    });
  }
});
describe("(e) label rule below zoom 0.75", () => {
  for (const zoom of [0.74, 0.4, 0.05]) {
    it(`zoom ${zoom}: ordinary labels are hidden, even in a small graph`, () => {
      expect(shows({ zoom, edgeCount: 3 })).toBe(false);
      expect(shows({ zoom })).toBe(false);
    });
    it(`zoom ${zoom}: selected, hovered and path labels stay`, () => {
      for (const k of ["selected", "hovered", "onPath"] as const) expect(shows({ zoom, [k]: true }), k).toBe(true);
    });
    it(`zoom ${zoom}: an adjacent but otherwise ordinary edge is hidden`, () => {
      expect(shows({ zoom, adjacent: true })).toBe(false);
      expect(shows({ zoom, adjacent: true, edgeCount: 3 })).toBe(false);
    });
  }
  it("0.75 is the first zoom that shows ordinary labels", () => {
    expect(shows({ zoom: 0.75, edgeCount: 3 })).toBe(true);
    expect(shows({ zoom: 0.7499, edgeCount: 3 })).toBe(false);
  });
});
describe("connector labels are separate", () => {
  it("their text and name come from the connector helpers, not the stored-edge rule, and carry no invented type", () => {
    expect(connectorText(null, 40)).toBe("relationships ×40");
    expect(connectorText("AT", 165)).toBe("AT ×165");
    expect(connectorAriaLabel(null, 40)).toContain("presentation connector");
    expect(connectorAriaLabel(null, 40)).not.toMatch(/\bAT\b/);
    expect(connectorAriaLabel("AT", 165)).toContain("presentation connector");
  });
});
