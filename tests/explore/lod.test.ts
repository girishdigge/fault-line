// DS-T5 (a)(b)(f)(g): level thresholds, on-screen text sizes, and the card text of Declaration, LabelVersion and group nodes.
import { describe, expect, it } from "vitest";
import { CARD_TEXT_SIZES, CARD_ZOOM, FONT, lodOf, MIN_SCREEN_PX, onScreenPx, PILL_ZOOM } from "../../web/src/explore/canvas/lod.js";
import { cardText, contexts, groupText, TYPE_LABEL } from "../../web/src/explore/canvas/nodes/content.js";
import { ENTITY_LABELS } from "../../shared/explore.js";
import { bucket, edge, node } from "./fixtures.js";
describe("thresholds (a)", () => {
  it("switches at 0.75 and 0.40", () => {
    expect([2.2, 1, 0.75].map(lodOf)).toEqual(["card", "card", "card"]);
    expect([0.7499, 0.5, 0.4].map(lodOf)).toEqual(["pill", "pill", "pill"]);
    expect([0.3999, 0.2, 0.05].map(lodOf)).toEqual(["dot", "dot", "dot"]);
    expect([CARD_ZOOM, PILL_ZOOM]).toEqual([0.75, 0.4]);
  });
  it("is monotonic in zoom: a level never comes back after a lower one", () => {
    const rank = { dot: 0, pill: 1, card: 2 } as const;
    let last = -1;
    for (let z = 0.05; z <= 2.2; z += 0.01) { const r = rank[lodOf(z)]; expect(r).toBeGreaterThanOrEqual(last); last = r; }
  });
});
describe("text sizes (b)", () => {
  it("every card text element is at least 9 px on screen at the card threshold", () => {
    for (const s of CARD_TEXT_SIZES) expect(onScreenPx(s, CARD_ZOOM)).toBeGreaterThanOrEqual(MIN_SCREEN_PX);
    expect(CARD_TEXT_SIZES.map((s) => onScreenPx(s, CARD_ZOOM))).toEqual([9, 10.5, 9, 9]);
  });
  it("pill text is at least 9 px at zoom 0.40", () => {
    expect(onScreenPx(FONT.pillTitle, PILL_ZOOM)).toBeCloseTo(9.6, 5);
  });
});
describe("card text", () => {
  it("every entity type has a type label", () => { for (const l of ENTITY_LABELS) expect(TYPE_LABEL[l]).toMatch(/^[A-Z ]+$/); });
  it("(f) Declaration shows its operation and labeler → product when loaded", () => {
    const lv = { ...node(1, "LabelVersion"), properties: { version: 2, setid: "a1b2c3d4-xxxx" } };
    const org = { ...node(2, "Organization"), title: "Hospira, Inc." };
    const d = { ...node(3, "Declaration"), title: "manufacture declaration", subtitle: "Site A", properties: { operation: "manufacture" } };
    const p = { ...node(4, "Product"), title: "Heparin" };
    const edges = [edge(1, 1, 3, "DECLARES"), edge(2, 1, 2, "LABELED_BY"), edge(3, 3, 4, "FOR")];
    const ctx = contexts([lv, org, d, p], edges).get("n3");
    expect(cardText(d, ctx)).toMatchObject({ typeLabel: "DECLARATION", title: "manufacture", subtitle: "Hospira, Inc. → Heparin" });
  });
  it("(f) Declaration does not repeat the establishment name and falls back to setid@v or a not-loaded note", () => {
    const d = { ...node(3, "Declaration"), subtitle: "Site A", properties: { operation: "pack" } };
    expect(cardText(d).subtitle).not.toContain("Site A");
    expect(cardText(d, { labelRef: "a1b2c3d4…@v2" }).subtitle).toBe("a1b2c3d4…@v2");
  });
  it("(g) LabelVersion says current or earlier stored version", () => {
    const lv = (cur: boolean) => ({ ...node(1, "LabelVersion"), properties: { version: 3, published: "2026-01-02", setid: "a1b2c3d4-x", is_current: cur } });
    expect(cardText(lv(true)).subtitle).toBe("current · set a1b2c3d4…");
    expect(cardText(lv(false)).subtitle).toBe("earlier stored version · set a1b2c3d4…");
    expect(cardText(lv(true)).title).toBe("v3 · published 2026-01-02");
  });
  it("group text: GROUP, count and neighbour plural, type, direction and facet", () => {
    const t = groupText({ ...bucket("g", 165), signature: { type: "AT", direction: "in", neighbour: "Declaration", facet: { kind: "operation", value: "manufacture" } } }, 25);
    expect(t).toEqual({ typeLabel: "GROUP", title: "165 declarations", subtitle: "AT ← · manufacture", loaded: "loaded 25 of 165" });
  });
});
