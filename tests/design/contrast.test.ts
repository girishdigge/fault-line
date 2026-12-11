// DS-T1(e), DS-R1.4: WCAG 2.1 contrast of the DS-D§2 token pairs, computed from the values in tokens.css.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DS_COLOUR_TOKENS, readTokenFile } from "./ds-tokens.js";

const channel = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function luminance(hex: string): number {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(n.slice(i, i + 2), 16) / 255)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const tok = readTokenFile();
const v = (name: string): string => {
  const x = tok.get(name);
  if (x === undefined) throw new Error(`missing token ${name}`);
  return x;
};
const ratio = (fg: string, bg: string) => contrast(v(fg), v(bg));

describe("contrast function", () => {
  it("black on white is 21, identical is 1, symmetric", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#336699", "#336699")).toBeCloseTo(1, 5);
    expect(contrast("#0b1118", "#e6eef7")).toBeCloseTo(contrast("#e6eef7", "#0b1118"), 10);
  });
  it("#767676 on white is about 4.54", () => {
    expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});

describe("tokens.css", () => {
  it("holds every DS-D§2 colour value", () => {
    for (const [k, val] of Object.entries(DS_COLOUR_TOKENS)) expect(tok.get(k), k).toBe(val);
  });
});

// Text pairs (>= 4.5:1). Intended surfaces: text tokens on surface-0 and surface-1 (panels); signal text on every surface
// and tinted background it is used on (grep of web/src); danger-text on danger-bg. text-4 is for 12 px+ metadata on
// surface-0/1 only (DS-D§2), so surface-2 is logged, not asserted.
const TEXT_PAIRS: Array<[string, string, number | null]> = [
  ["--text-1", "--surface-0", 16.2], ["--text-1", "--surface-1", null], ["--text-1", "--surface-2", null],
  ["--text-2", "--surface-0", 11.0], ["--text-2", "--surface-1", null], ["--text-2", "--surface-2", null],
  ["--text-3", "--surface-0", 7.0], ["--text-3", "--surface-1", null], ["--text-3", "--surface-2", null],
  ["--text-4", "--surface-0", 4.9], ["--text-4", "--surface-1", null],
  ["--accent", "--surface-0", 10.2], ["--accent", "--surface-1", null], ["--accent", "--surface-2", null], ["--accent", "--accent-bg", null],
  ["--caution", "--surface-0", 10.7], ["--caution", "--surface-1", null], ["--caution", "--surface-2", null], ["--caution", "--caution-bg", null],
  ["--danger-text", "--danger-bg", 10.4],
  ["--danger", "--surface-0", null],
];

describe("DS-R1.4 text contrast >= 4.5:1", () => {
  for (const [fg, bg, reported] of TEXT_PAIRS) {
    it(`${fg} on ${bg}${reported ? ` (DS-D§2 reports ${reported})` : ""}`, () => {
      const r = ratio(fg, bg);
      if (reported) expect(r).toBeCloseTo(reported, 0);
      expect(r).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("logs every computed ratio, including pairs that are not asserted", () => {
    const rows = [...TEXT_PAIRS.map(([f, b]) => [f, b] as const), ["--text-4", "--surface-2"] as const, ["--text-4", "--accent-bg"] as const,
      ["--border", "--surface-0"], ["--border", "--surface-1"], ["--border", "--surface-2"],
      ["--border-strong", "--surface-0"], ["--border-strong", "--surface-1"], ["--border-strong", "--surface-2"]] as const;
    const lines = rows.map(([f, b]) => `${f.padEnd(15)} on ${b.padEnd(13)} ${ratio(f, b).toFixed(2)}`);
    console.log(`computed contrast ratios\n${lines.join("\n")}`);
    expect(lines.length).toBe(rows.length);
  });
  it("entity hues reach 4.5:1 on surface-0 (labels) and surface-1 (cards)", () => {
    for (const k of Object.keys(DS_COLOUR_TOKENS).filter((n) => n.startsWith("--ent-"))) {
      expect(ratio(k, "--surface-0"), k).toBeGreaterThanOrEqual(4.5);
      expect(ratio(k, "--surface-1"), k).toBeGreaterThanOrEqual(4.5);
    }
  });
});

/*
 * DS-R1.4 second clause: >= 3:1 for UI component boundaries and graph strokes against surface-0. Owner ruling:
 * COVERED (use --border-interactive, alias of --text-4): .fl-input border; .fl-btn border at rest and on hover; React Flow
 * controls-button border; idle graph node border, edge-label border and MiniMap border (GRAPH_COLOR.idle); timeline axis.
 * DECORATIVE (stay on --border, no 3:1 requirement, ratios logged only): section/aside dividers, card and panel outlines,
 * .fl-pop (surface container), Inspector/Concentration/Temporal section outlines, overlay chips.
 */
const ROOT = new URL("../../", import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, ROOT), "utf8");
const resolveToken = (name: string): string => {
  let x = v(name);
  for (let i = 0; i < 5; i++) { const a = /^var\((--[a-z0-9-]+)\)$/.exec(x); if (!a) break; x = v(a[1] as string); }
  return x;
};
const rule = (css: string, selector: string): string => {
  const m = new RegExp(`^\\s*${selector.replace(/[.[\]:()]/g, "\\$&")}\\s*\\{([^}]*)\\}`, "m").exec(css);
  if (!m) throw new Error(`rule not found: ${selector}`);
  return m[1] as string;
};

describe("DS-R1.4 boundary contrast >= 3:1 on surface-0 (owner ruling)", () => {
  it("--border-interactive resolves to a literal colour at >= 3:1", () => {
    const lit = resolveToken("--border-interactive");
    expect(lit).toMatch(/^#[0-9a-f]{6}$/i);
    const r = contrast(lit, v("--surface-0"));
    console.log(`--border-interactive ${lit} on surface-0 ${r.toFixed(2)}`);
    expect(r).toBeGreaterThanOrEqual(3);
  });
  it("hover border (--text-3) is >= 3:1 and at least as strong as the resting border", () => {
    const rest = contrast(resolveToken("--border-interactive"), v("--surface-0"));
    const hover = contrast(v("--text-3"), v("--surface-0"));
    console.log(`hover --text-3 on surface-0 ${hover.toFixed(2)}`);
    expect(hover).toBeGreaterThanOrEqual(3);
    expect(hover).toBeGreaterThanOrEqual(rest);
  });
  it("graph idle stroke (TOKEN value in visual.ts) is >= 3:1 on surface-0", () => {
    const vis = read("web/src/explore/visual.ts");
    const idle = /idle:\s*TOKEN(?:\.([a-z]+)|\["([a-z0-9-]+)"\])/.exec(vis);
    const key = (idle?.[1] ?? idle?.[2]) as string;
    expect(key).toBe("border-interactive");
    const lit = new RegExp(`"?${key}"?:\\s*"(#[0-9a-fA-F]{6})"`).exec(vis)?.[1] as string;
    const r = contrast(lit, v("--surface-0"));
    console.log(`GRAPH_COLOR.idle ${lit} on surface-0 ${r.toFixed(2)}`);
    expect(r).toBeGreaterThanOrEqual(3);
  });
  it("covered usages in source resolve to the interactive token", () => {
    const css = read("web/src/index.css");
    expect(rule(css, ".fl-input")).toMatch(/border:\s*1px solid var\(--border-interactive\)/);
    expect(rule(css, ".fl-btn")).toMatch(/border:\s*1px solid var\(--border-interactive\)/);
    expect(rule(css, ".fl-btn:hover:not(:disabled)")).toMatch(/border-color:\s*var\(--text-3\)/);
    expect(rule(css, ".fl-dark .react-flow__controls-button")).toMatch(/border-color:\s*var\(--border-interactive\)/);
    expect(read("web/src/explore/TemporalView.tsx")).toMatch(/<line[^>]*className="stroke-\(--border-interactive\)"/);
    const canvas = read("web/src/explore/ExploreCanvas.tsx");
    expect(read("web/src/explore/canvas/nodes/Frame.tsx")).toMatch(/:\s*GRAPH_COLOR\.idle;/); // node border colour (moved with the node components, DS-T5)
    expect(read("web/src/explore/canvas/edges/LabelChip.tsx")).toMatch(/borderColor: selected \? GRAPH_COLOR\.selected : GRAPH_COLOR\.idle/); // edge label (moved with the edge components, DS-T6)
    expect(canvas).toMatch(/border: `1px solid \$\{GRAPH_COLOR\.idle\}`/); // MiniMap
  });
  it("logs decorative --border ratios without asserting 3:1", () => {
    const b = ratio("--border", "--surface-0"), s = ratio("--border-strong", "--surface-0");
    console.log(`decorative: border ${b.toFixed(2)}, border-strong ${s.toFixed(2)} (not asserted at 3:1)`);
    expect(b).toBeGreaterThan(1);
  });
});

// ---- Interactive-control borders (owner ruling; DS-R1.4) ----
import { readdirSync, statSync } from "node:fs";
import { allowlistProblems, findViolations, startTags } from "./interactive-border-guard.js";

const tagWith = (rel: string, marker: string): string => {
  const t = startTags(read(rel)).find((x) => x.text.includes(marker));
  if (!t) throw new Error(`no element with ${marker} in ${rel}`);
  return t.text;
};

describe("interactive controls use --border-interactive (source usage)", () => {
  it("Inspector path-step button border is border-(--border-interactive)", () => {
    const t = tagWith("web/src/explore/Inspector.tsx", 'data-testid="x-path-step"');
    expect(t).toContain("<button");
    expect(t).toContain("border-(--border-interactive)");
    expect(t).not.toContain("border-(--border)");
  });
  it("Concentration clickable establishment row border is border-(--border-interactive)", () => {
    const t = tagWith("web/src/explore/ConcentrationView.tsx", 'data-testid="x-conc-row"');
    expect(t).toContain("onClick=");
    expect(t).toContain("border-(--border-interactive)");
    expect(t).not.toMatch(/border-\(--(border|border-strong|surface-2)\)/);
  });
});

describe("interactive-border guard (pure function)", () => {
  const bad = (cls: string, tag = "button") => findViolations(`<${tag} type="button" className="${cls}">x</${tag}>`);
  it("flags a button with border-(--border)", () => expect(bad("rounded border border-(--border) p-2")).toHaveLength(1));
  it("flags border-(--border-strong), border-(--surface-2) and a clickable tr", () => {
    expect(bad("border border-(--border-strong)")).toHaveLength(1);
    expect(bad("border-b border-(--surface-2)")).toHaveLength(1);
    expect(findViolations('<tr className="fl-row border-b border-(--surface-2)" onClick={() => go(1)}>')).toHaveLength(1);
  });
  it("does not flag border-(--border-interactive)", () => expect(bad("border border-(--border-interactive)")).toHaveLength(0));
  it("does not flag a decorative section or li with border-(--border)", () => {
    expect(findViolations('<section className="border-b border-(--border) p-3">x</section>')).toHaveLength(0);
    expect(findViolations('<li className="rounded border border-(--border)"><button className="x">y</button></li>')).toHaveLength(0);
  });
  it("handles multi-line tags and => inside attribute expressions", () => {
    const src = `<button\n  type="button"\n  onClick={() => run(a > b)}\n  className="border border-(--border)"\n>x</button>`;
    expect(findViolations(src)).toEqual([expect.objectContaining({ line: 1, tag: "button" })]);
  });
  it("the decorative allowlist is closed and holds no interactive element", () => expect(allowlistProblems()).toEqual([]));
});

describe("interactive-border guard (real tree)", () => {
  const walk = (dir: URL): URL[] => readdirSync(dir).flatMap((n) => {
    const u = new URL(n, dir);
    return statSync(u).isDirectory() ? walk(new URL(`${n}/`, dir)) : n.endsWith(".tsx") ? [u] : [];
  });
  it("web/src/**/*.tsx has zero interactive elements with a low-contrast border", () => {
    const files = walk(new URL("web/src/", ROOT));
    expect(files.length).toBeGreaterThan(5);
    const found = files.flatMap((f) => findViolations(readFileSync(f, "utf8"), f.pathname).map((x) => `${f.pathname}:${x.line} <${x.tag}>`));
    expect(found).toEqual([]);
  });
});

describe("index.css control rules use a >= 3:1 border", () => {
  it("every .fl-input, .fl-btn (any state) and controls-button rule avoids --border and --border-strong", () => {
    const css = read("web/src/index.css");
    const rules = [...css.matchAll(/^\s*(\.fl-input[^{]*|\.fl-btn[^{]*|\.fl-dark \.react-flow__controls-button[^{]*)\{([^}]*)\}/gm)];
    expect(rules.length).toBeGreaterThanOrEqual(6);
    for (const [, sel, body] of rules) {
      expect(body, sel).not.toMatch(/var\(--border(-strong)?\)/);
      for (const m of (body as string).matchAll(/border(?:-color)?:[^;]*var\((--[a-z0-9-]+)\)/g)) {
        expect(contrast(resolveToken(m[1] as string), v("--surface-0")), `${sel} ${m[1]}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
