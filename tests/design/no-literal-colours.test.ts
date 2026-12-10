// DS-T1(d), DS-R1.3: no literal colour in web/src outside the token file and the graph style map.
// Flagged: #rgb, #rgba, #rrggbb, #rrggbbaa (in strings, templates, inline styles, CSS, Tailwind arbitrary values) and
// rgb()/rgba()/hsl()/hsla() calls (the real tree has none outside the permitted files, so there are no false positives).
// Not flagged: named colours, `#root`-style selectors, url fragments, href fragments, HTML numeric entities.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readTokenFile } from "./ds-tokens.js";

export const PERMITTED = ["web/src/design/tokens.css", "web/src/explore/visual.ts"] as const;
const HEX = /(?<![\w&#-])#([0-9a-fA-F]{3,8})(?![\w-])/g;
const FUNC = /\b(?:rgb|rgba|hsl|hsla)\(/g;

export interface Finding { file: string; line: number; text: string }

export function findLiteralColours(relPath: string, text: string): Finding[] {
  if ((PERMITTED as readonly string[]).includes(relPath)) return [];
  const isCss = relPath.endsWith(".css");
  const out: Finding[] = [];
  text.split("\n").forEach((src, i) => {
    for (const m of src.matchAll(HEX)) {
      const digits = (m[1] as string).length;
      if (![3, 4, 6, 8].includes(digits)) continue;
      const before = src.slice(0, m.index);
      const after = src.slice((m.index ?? 0) + m[0].length);
      if (/(?:href|id|xlink:href)\s*=\s*["']?$/.test(before) || /url\(\s*["']?$/.test(before)) continue;
      if (isCss && /^\s*\{/.test(after)) continue; // an id selector such as `#root {`
      out.push({ file: relPath, line: i + 1, text: m[0] });
    }
    for (const m of src.matchAll(FUNC)) out.push({ file: relPath, line: i + 1, text: m[0] });
  });
  return out;
}

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(tsx?|css)$/.test(e.name) ? [join(dir, e.name)] : []);
}

describe("findLiteralColours: detects", () => {
  const cases: Array<[string, string, string]> = [
    ["arbitrary class", `<p className="text-[#abc] p-2" />`, "web/src/explore/TemporalView.tsx"],
    ["arbitrary class with alpha", `<p className="bg-[#aabbcc]/50" />`, "web/src/graph/EvidenceGraph.tsx"],
    ["inline style", `<p style={{ color: "#ff0000" }} />`, "web/src/explore/TemporalView.tsx"],
    ["css rule", `.a { color: #123456; }`, "web/src/index.css"],
    ["#rgb", `const c = "#fff";`, "web/src/graph/EvidenceGraph.tsx"],
    ["#rrggbbaa", `const c = "#11223344";`, "web/src/explore/TemporalView.tsx"],
    ["template literal", "const c = `${x}-#aabbcc`; const d = `#0f0`;", "web/src/explore/TemporalView.tsx"],
    ["rgba()", `a { box-shadow: 0 0 rgba(0,0,0,.5); }`, "web/src/index.css"],
  ];
  for (const [name, text, path] of cases) it(name, () => expect(findLiteralColours(path, text).length).toBeGreaterThan(0));
  it("a hex in a non-permitted copy of a permitted file's content", () => {
    expect(findLiteralColours("web/src/explore/TemporalView.tsx", readFileSync(join(ROOT, PERMITTED[1]), "utf8")).length).toBeGreaterThan(0);
    expect(findLiteralColours("web/src/design/other.css", readFileSync(join(ROOT, PERMITTED[0]), "utf8")).length).toBeGreaterThan(0);
  });
});

describe("findLiteralColours: allows", () => {
  const ok = [
    `<p className="text-(--text-1) border-(--danger)/30 fill-(--caution) bg-(--accent)" />`,
    `style={{ color: "var(--accent)" }}`,
    `<a href="#top">x</a>`, `<a href="#bad">x</a>`, `<div id="#add" />`, `fill="url('#arrow')"`, `fill="url(#abc)"`,
    `const x = "#abcdefabc"; // over-long run`, `&#123; entity`, `named: "red" "teal"`,
  ];
  for (const t of ok) it(t, () => expect(findLiteralColours("web/src/explore/TemporalView.tsx", t)).toEqual([]));
  it("#root { ... } in css", () => expect(findLiteralColours("web/src/index.css", "#root {\n  height: 100%;\n}\n#fed { margin: 0 }")).toEqual([]));
  it("hex in both permitted paths", () => {
    for (const p of PERMITTED) expect(findLiteralColours(p, `a { color: #123456; b: rgba(0,0,0,.5) }`)).toEqual([]);
  });
});

describe("web/src tree", () => {
  it("has no literal colour outside the permitted files", () => {
    const files = walk(join(ROOT, "web/src"));
    expect(files.length).toBeGreaterThan(10);
    const findings = files.flatMap((f) => findLiteralColours(relative(ROOT, f).split(sep).join("/"), readFileSync(f, "utf8")));
    expect(findings).toEqual([]);
  });
});

// visual.ts is not imported: the root tsconfig (node16 resolution) cannot typecheck the web sources, so the literals are parsed.
describe("visual.ts TOKEN mirrors tokens.css", () => {
  const src = readFileSync(join(ROOT, PERMITTED[1]), "utf8");
  const block = (name: string) => new RegExp(`export const ${name} = \\{([\\s\\S]*?)\\} as const;`).exec(src)?.[1] ?? "";
  const TOKEN = Object.fromEntries([...block("TOKEN").matchAll(/"?([a-z0-9-]+)"?:\s*"(#[0-9a-fA-F]{6})"/g)].map((m) => [m[1] as string, m[2] as string]));
  const css = readTokenFile();
  // A token may be a simple alias, `var(--name)`; resolve it strictly (one name, no fallback) to its literal.
  const resolve = (name: string, depth = 0): string | undefined => {
    const raw = css.get(name);
    const a = raw === undefined ? null : /^var\((--[a-z0-9-]+)\)$/.exec(raw);
    return a && depth < 5 ? resolve(a[1] as string, depth + 1) : raw;
  };
  it("parses the TOKEN literal", () => expect(Object.keys(TOKEN).length).toBeGreaterThanOrEqual(13));
  for (const [k, val] of Object.entries(TOKEN)) {
    it(`--${k}`, () => expect(val.toLowerCase()).toBe(resolve(`--${k}`)?.toLowerCase()));
  }
  it("every GRAPH_COLOR is a TOKEN reference, optionally with a 2-hex alpha suffix", () => {
    const entries = [...block("GRAPH_COLOR").matchAll(/^\s*([a-zA-Z]+):\s*(.+?),?\s*$/gm)].filter((m) => !/^\s*\/\//.test(m[0]));
    expect(entries.length).toBeGreaterThanOrEqual(8);
    for (const m of entries) {
      const ref = /^`?\$?\{?TOKEN(?:\.([a-z]+)|\["([a-z0-9-]+)"\])\}?([0-9a-f]{2})?`?$/.exec((m[2] as string).trim());
      expect(ref, `${m[1]} = ${m[2]}`).not.toBeNull();
      expect(Object.keys(TOKEN), String(m[1])).toContain((ref?.[1] ?? ref?.[2]) as string);
    }
  });
});
