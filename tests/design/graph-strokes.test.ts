// DS-R1.4: graph strokes ≥ 3:1 against surface-0. Covers every DS-D§5.3 category hue and the presentation connector,
// and checks that the explorer's TOKEN mirror (web/src/explore/visual.ts) equals tokens.css, so the canvas draws the audited values.
import { describe, expect, it } from "vitest";
import { CATEGORY_STYLE, CONNECTOR_STYLE, GRAPH_COLOR, TOKEN } from "../../web/src/explore/visual.js";
import { readTokenFile } from "./ds-tokens.js";
const css = readTokenFile();
// WCAG 2.1 contrast, the same formula as contrast.test.ts (not imported: importing a test file would run its suites here too).
const ch = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => { const n = hex.replace("#", ""); const [r, g, b] = [0, 2, 4].map((i) => ch(parseInt(n.slice(i, i + 2), 16) / 255)) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** A token value, following `var(--x)` aliases. */
const resolve = (name: string): string | undefined => { const v = css.get(name); const m = v && /^var\((--[\w-]+)\)$/.exec(v); return m ? resolve(m[1]!) : v; };
describe("explorer TOKEN mirror equals tokens.css", () => {
  for (const [k, val] of Object.entries(TOKEN)) it(`--${k}`, () => expect(resolve(`--${k}`)?.toLowerCase()).toBe(val.toLowerCase()));
});
describe("graph strokes ≥ 3:1 on the canvas (surface-0)", () => {
  const strokes: [string, string][] = [...Object.entries(CATEGORY_STYLE).map(([k, c]) => [k, c.color] as [string, string]), ["presentation connector", CONNECTOR_STYLE.color], ["selected", GRAPH_COLOR.selected], ["path", GRAPH_COLOR.path]];
  for (const [name, colour] of strokes) {
    it(name, () => {
      const r = contrast(colour, GRAPH_COLOR.canvas);
      console.log(`${name} ${colour} on ${GRAPH_COLOR.canvas}: ${r.toFixed(2)}`);
      expect(r).toBeGreaterThanOrEqual(3);
    });
  }
  it("the connector shares the `other` hue (DS-D§5.3: text-3 and ent-misc are both #8aa0b5), so the dash alone tells them apart", () => {
    expect(CONNECTOR_STYLE.color).toBe(CATEGORY_STYLE.other.color);
    expect(CONNECTOR_STYLE.dash).not.toBe(CATEGORY_STYLE.other.dash);
    expect(new Set(Object.values(CATEGORY_STYLE).map((c) => c.dash ?? "solid")).size).toBe(5);
  });
});
