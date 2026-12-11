// DS-T7 selection and dimming without whole-graph re-render (DS-D§7; DS-R6.4, V2-R5.3). The real Explorer at 1440×900 with the explore
// API mocked in the browser: no server, no store, no network. The graph is tests/fixtures/perf/real-fenwal-bfs-250.json, a read-only copy
// of research/fault-line-v2/_bench/fixtures/real-fenwal-bfs-250.json (BFS from Fenwal, Inc. through the app's expand service; real data).
// The fixture keeps each element's identity fields; the response shape adds empty `properties` and `meaning`.
// Render counts are asserted with the dev render counter (window.__flRenders). Timing is reported, not asserted: research file 06 method
// (the action until two animation frames have painted), written to test-results/ds-t7/selection-perf.json with a screenshot.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mock-api.js";
interface FNode { key: string; label: string; title: string; subtitle: string }
interface FEdge { key: string; type: string; source: string; target: string }
const F = JSON.parse(readFileSync(new URL("../fixtures/perf/real-fenwal-bfs-250.json", import.meta.url), "utf8")) as { name: string; kind: string; nodes: FNode[]; edges: FEdge[] };
const OUT = "test-results/ds-t7";
const node = (n: FNode) => ({ key: n.key, label: n.label, title: n.title, subtitle: n.subtitle, properties: {} });
const edge = (e: FEdge) => ({ key: e.key, type: e.type, source: e.source, target: e.target, meaning: "", properties: {} });
const ROOT = "n47"; // Fenwal, Inc.: the BFS root and the "Fenwal, Inc." preset
const nbrs = new Map<string, Set<string>>();
for (const e of F.edges) for (const [a, b] of [[e.source, e.target], [e.target, e.source]] as const) {
  let s = nbrs.get(a);
  if (!s) { s = new Set(); nbrs.set(a, s); }
  s.add(b);
}
const degree = (k: string) => nbrs.get(k)?.size ?? 0;
const byDegree = [...nbrs.keys()].sort((a, b) => degree(b) - degree(a) || a.localeCompare(b));
const HUB = byDegree[0]!;
const MID = byDegree.find((k) => degree(k) >= 5 && degree(k) <= 8)!;
const LEAF = byDegree[byDegree.length - 1]!;
const title = (k: string) => F.nodes.find((n) => n.key === k)!.title;
const prov = { route: "/api/explore/expand", template: "t", params: {}, requestedAt: "2026-01-01T00:00:00.000Z", ms: 1, storeSha256: "0".repeat(64), versionScope: "ALL_STORED_VERSIONS", registrationBasis: "NOT_INCLUDED", grains: {} };
const meta = { template: "ex_expand", ms: 1, store: "data/faultline.rl (read-only)" };
/** Waits until the viewport transform is the same in two consecutive animation frames (no fitView or centre animation running). */
const settled = (page: Page) => expect.poll(() => page.evaluate(() => new Promise<boolean>((res) => {
  const t = () => getComputedStyle(document.querySelector(".react-flow__viewport")!).transform;
  const a = t(); requestAnimationFrame(() => requestAnimationFrame(() => res(a === t() && a !== "none")));
})), { intervals: [50, 50, 100, 100, 200] }).toBe(true);
/** Opens the fixture as one expansion of n47: 250 stored nodes, 395 stored relationships, nothing left on the server, so no group is drawn. */
async function open(page: Page): Promise<void> {
  const root = F.nodes.find((n) => n.key === ROOT)!;
  await mockApi(page, { ids: [], streams: {} });
  await page.route(/\/api\/explore\/node\/n47$/, (r) => r.fulfill({ json: node(root) }));
  await page.route(/\/api\/explore\/expand\?/, (r) => r.fulfill({
    json: { center: node(root), nodes: F.nodes.filter((n) => n.key !== ROOT).map(node), edges: F.edges.map(edge), degree: [], totalMatching: F.edges.length, offset: 0, returned: F.edges.length, truncated: false, meta, provenance: prov },
  }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
  await page.getByTestId("x-preset").filter({ hasText: "Fenwal, Inc." }).first().click();
  await expect(page.getByTestId("x-node")).toHaveCount(250);
  await expect(page.getByTestId("x-group")).toHaveCount(0);
  await expect(page.getByTestId("x-status")).toContainText("250 nodes · 395 relationships shown");
  await expect(page.getByTestId("x-selected-title")).toHaveText(title(ROOT)); // opening selects the root
  await settled(page);
}
type Counts = Record<string, number>;
const renders = (page: Page): Promise<Counts> => page.evaluate(() => ({ ...(window.__flRenders ?? {}) }));
/** Node components that committed at least once between two counter snapshots, and the number of commits. */
function delta(a: Counts, b: Counts): { components: string[]; commits: number } {
  const components = Object.keys(b).filter((k) => (b[k] ?? 0) !== (a[k] ?? 0)).sort();
  return { components, commits: components.reduce((s, k) => s + (b[k] ?? 0) - (a[k] ?? 0), 0) };
}
/** A click event on the node's React Flow wrapper (no pointer movement, so no hover), resolved after two painted frames. */
const timedSelect = (page: Page, key: string): Promise<number> => page.evaluate(async (k) => {
  const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${k}"]`);
  if (!el) throw new Error(`node ${k} is not rendered`);
  const t0 = performance.now();
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
  await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  return performance.now() - t0;
}, key);
/** Escape clears the selection (ExplorerView key handler), resolved after two painted frames. */
const timedClear = (page: Page): Promise<number> => page.evaluate(async () => {
  const t0 = performance.now();
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  return performance.now() - t0;
});
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const round = (x: number) => Math.round(x * 10) / 10;
declare global { interface Window { __flRenders?: Record<string, number> } }

test("(a) 250 visual node elements: a selection re-renders at most degree + 2 node components", async ({ page }) => {
  await open(page);
  expect(await renders(page).then((c) => Object.keys(c).length), "dev render counter is live for every node").toBe(250);
  const rows: { action: string; degree: number; bound: number; components: number; commits: number }[] = [];
  for (const key of [HUB, LEAF, MID, null, ROOT, HUB]) {
    const before = await renders(page);
    if (key) await timedSelect(page, key); else await timedClear(page);
    if (key) await expect(page.getByTestId("x-selected-title")).toHaveText(title(key));
    else await expect(page.getByTestId("x-inspector-empty")).toBeVisible();
    await page.waitForTimeout(100); // trailing effects and transitions
    const d = delta(before, await renders(page));
    const deg = key ? degree(key) : 0;
    rows.push({ action: key ? `select ${key}` : "clear", degree: deg, bound: deg + 2, components: d.components.length, commits: d.commits });
  }
  console.log(`DS-T7 render counts (${F.name}):\n${rows.map((r) => `  ${r.action.padEnd(14)} degree ${String(r.degree).padStart(2)}  bound ${String(r.bound).padStart(2)}  components ${r.components}  commits ${r.commits}`).join("\n")}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/render-counts.json`, JSON.stringify({ fixture: F.name, viewport: "1440x900", rows }, null, 2));
  for (const r of rows) expect(r.components, r.action).toBeLessThanOrEqual(r.bound);
});

test("(a) a pointer click (hover, then select) stays within degree + 2; dimming is CSS on the wrapper", async ({ page }) => {
  await open(page);
  const before = await renders(page);
  await page.locator(`.react-flow__node[data-id="${HUB}"]`).click();
  await expect(page.getByTestId("x-selected-title")).toHaveText(title(HUB));
  await page.waitForTimeout(100);
  const d = delta(before, await renders(page));
  console.log(`DS-T7 pointer click ${HUB}: degree ${degree(HUB)}, components ${d.components.length} (${d.components.join(", ")}), commits ${d.commits}`);
  expect(d.components.length).toBeLessThanOrEqual(degree(HUB) + 2);
  // The canvas wrapper carries graph-focus; the selected node is .sel and its neighbours .hood, so CSS dims everything else.
  await expect(page.getByTestId("x-canvas")).toHaveClass(/\bgraph-focus\b/);
  const near = [...nbrs.get(HUB)!][0]!;
  const far = F.nodes.map((n) => n.key).find((k) => k !== HUB && !nbrs.get(HUB)!.has(k))!;
  const opacity = (k: string) => page.locator(`.react-flow__node[data-id="${k}"]`).evaluate((el) => getComputedStyle(el).opacity);
  await expect.poll(() => opacity(far)).toBe("0.28");
  expect(await opacity(near)).toBe("1");
  expect(await opacity(HUB)).toBe("1");
  await expect(page.locator(`.react-flow__node[data-id="${HUB}"]`)).toHaveClass(/\bsel\b/);
  await expect(page.locator(`.react-flow__node[data-id="${near}"]`)).toHaveClass(/\bhood\b/);
  const adjacent = F.edges.find((e) => e.source === HUB || e.target === HUB)!.key;
  const other = F.edges.find((e) => e.source !== HUB && e.target !== HUB)!.key;
  const pathOpacity = (k: string) => page.locator(`[data-testid=x-edge][data-key=${k}] path.react-flow__edge-path`).evaluate((el) => getComputedStyle(el).opacity);
  expect(await pathOpacity(other)).toBe("0.12");
  expect(await pathOpacity(adjacent)).toBe("0.95");
  // Clearing removes the focus class; nothing stays dimmed.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("x-canvas")).not.toHaveClass(/\bgraph-focus\b/);
  await expect.poll(() => opacity(far)).toBe("1");
  expect(await pathOpacity(other)).toBe("0.95");
});

test("(b) select-to-paint at 1440×900 on the perf fixture (reported, file-06 method)", async ({ page }) => {
  await open(page);
  await timedClear(page);
  const measure = async (key: string, n = 5) => {
    const select: number[] = [], clear: number[] = [];
    for (let i = 0; i < n; i++) { select.push(await timedSelect(page, key)); clear.push(await timedClear(page)); }
    return { select, clear };
  };
  await timedSelect(page, HUB); await timedClear(page); // warm-up, not recorded
  const fit = await measure(HUB);
  const zoomFit = await page.evaluate(() => parseFloat(/matrix\(([^,]+),/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")!).transform)?.[1] ?? "NaN"));
  const renderedFit = await page.locator(".react-flow__node").count();
  await timedSelect(page, HUB);
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: `${OUT}/selection-fit-${HUB}.png` });
  // Card level: centre the hub (zoom ≥ 0.9). React Flow renders only the nodes in view (onlyRenderVisibleElements above 120 nodes).
  await page.getByRole("button", { name: "Center", exact: true }).click();
  await settled(page);
  const zoomCard = await page.evaluate(() => parseFloat(/matrix\(([^,]+),/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")!).transform)?.[1] ?? "NaN"));
  const renderedCard = await page.locator(".react-flow__node").count();
  await page.screenshot({ path: `${OUT}/selection-card-${HUB}.png` });
  await timedClear(page);
  const card = await measure(HUB);
  const row = (name: string, zoom: number, rendered: number, m: { select: number[]; clear: number[] }) => ({
    state: name, zoom: round(zoom * 1000) / 1000, renderedNodes: rendered, selectMedianMs: round(median(m.select)), clearMedianMs: round(median(m.clear)),
    file06MedianMs: round(median([...m.select, ...m.clear])), maxMs: round(Math.max(...m.select, ...m.clear)), samples: { select: m.select.map(round), clear: m.clear.map(round) },
  });
  const report = { fixture: F.name, kind: F.kind, nodes: F.nodes.length, edges: F.edges.length, viewport: "1440x900", node: HUB, degree: degree(HUB), budgetMs: 100, rows: [row("fit", zoomFit, renderedFit, fit), row("card (centred)", zoomCard, renderedCard, card)] };
  writeFileSync(`${OUT}/selection-perf.json`, JSON.stringify(report, null, 2));
  console.log(`DS-T7 select-to-paint (${F.name}, 1440x900, node ${HUB}, degree ${degree(HUB)}):\n${report.rows.map((r) => `  ${r.state.padEnd(15)} zoom ${r.zoom}  rendered ${r.renderedNodes}  select ${r.selectMedianMs} ms  clear ${r.clearMedianMs} ms  file-06 median ${r.file06MedianMs} ms  max ${r.maxMs} ms`).join("\n")}`);
  test.info().annotations.push({ type: "select-to-paint", description: JSON.stringify(report.rows.map((r) => [r.state, r.renderedNodes, r.selectMedianMs, r.clearMedianMs, r.file06MedianMs])) });
  expect(renderedFit).toBe(250);
});
