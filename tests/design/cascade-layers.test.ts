// DS-T1(b), DS-R3.3: every `.fl-` rule in web/src/index.css sits inside `@layer components`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../web/src/index.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Top-level text outside every braces block, and the header + body of each top-level block. */
function topLevel(src: string): { header: string; body: string }[] {
  const out: { header: string; body: string }[] = [];
  let depth = 0, start = 0, bodyStart = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === "{") { if (depth++ === 0) { bodyStart = i + 1; } }
    else if (src[i] === "}" && --depth === 0) { out.push({ header: src.slice(start, bodyStart - 1).trim(), body: src.slice(bodyStart, i) }); start = i + 1; }
  }
  return out;
}

describe("index.css cascade layers", () => {
  const blocks = topLevel(css);
  it("declares the layer order with components before utilities", () => {
    expect(css).toMatch(/@layer\s+xyflow\s*,\s*theme\s*,\s*base\s*,\s*components\s*,\s*utilities\s*;/);
  });
  it("has .fl- rules, and all of them are inside @layer components", () => {
    const outside = blocks.filter((b) => b.header !== "@layer components" && /\.fl-/.test(b.header + b.body));
    expect(outside.map((b) => b.header)).toEqual([]);
    const inside = blocks.filter((b) => b.header === "@layer components").map((b) => b.body).join("\n");
    expect(inside.match(/\.fl-[a-z]+/g)?.length ?? 0).toBeGreaterThan(5);
  });
  it("has no unlayered style rule", () => {
    const rules = blocks.filter((b) => !b.header.startsWith("@"));
    expect(rules.map((b) => b.header)).toEqual([]);
  });
});
