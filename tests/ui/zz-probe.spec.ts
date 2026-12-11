// TEMPORARY probe for DS-T7 timing analysis. Deleted after use.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mock-api.js";
interface FNode { key: string; label: string; title: string; subtitle: string }
interface FEdge { key: string; type: string; source: string; target: string }
const F = JSON.parse(readFileSync(new URL("../fixtures/perf/real-fenwal-bfs-250.json", import.meta.url), "utf8")) as { nodes: FNode[]; edges: FEdge[] };
const node = (n: FNode) => ({ key: n.key, label: n.label, title: n.title, subtitle: n.subtitle, properties: {} });
const edge = (e: FEdge) => ({ key: e.key, type: e.type, source: e.source, target: e.target, meaning: "", properties: {} });
const prov = { route: "/api/explore/expand", template: "t", params: {}, requestedAt: "2026-01-01T00:00:00.000Z", ms: 1, storeSha256: "0".repeat(64), versionScope: "ALL_STORED_VERSIONS", registrationBasis: "NOT_INCLUDED", grains: {} };
const meta = { template: "ex_expand", ms: 1, store: "x" };
async function open(page: Page): Promise<void> {
  const root = F.nodes.find((n) => n.key === "n47")!;
  await mockApi(page, { ids: [], streams: {} });
  await page.route(/\/api\/explore\/node\/n47$/, (r) => r.fulfill({ json: node(root) }));
  await page.route(/\/api\/explore\/expand\?/, (r) => r.fulfill({ json: { center: node(root), nodes: F.nodes.filter((n) => n.key !== "n47").map(node), edges: F.edges.map(edge), degree: [], totalMatching: F.edges.length, offset: 0, returned: F.edges.length, truncated: false, meta, provenance: prov } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(process.env["PROBE_URL"] ?? "/");
  await page.getByTestId("tab-explorer").click();
  await page.getByTestId("x-preset").filter({ hasText: "Fenwal, Inc." }).first().click();
  await expect(page.getByTestId("x-node")).toHaveCount(250);
  await page.waitForTimeout(800);
}
const probe = (page: Page, key: string | null) => page.evaluate(async (k) => {
  const t0 = performance.now();
  if (k) document.querySelector<HTMLElement>(`.react-flow__node[data-id="${k}"]`)!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
  else window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  const t1 = performance.now();
  await new Promise((r) => setTimeout(r, 0));
  const t2 = performance.now();
  await new Promise<void>((r) => requestAnimationFrame(() => r()));
  const t3 = performance.now();
  await new Promise<void>((r) => requestAnimationFrame(() => r()));
  const t4 = performance.now();
  return [t1 - t0, t2 - t1, t3 - t2, t4 - t3].map((x) => Math.round(x));
}, key);
test("cpu profile", async ({ page }) => {
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
  await cdp.send("Profiler.start");
  for (let i = 0; i < 4; i++) { await probe(page, "n907"); await probe(page, null); }
  const { profile } = await cdp.send("Profiler.stop") as { profile: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; hitCount?: number; children?: number[] }[]; samples: number[]; timeDeltas: number[] } };
  const self = new Map<string, number>();
  const byUrl = new Map<string, number>();
  const total = profile.nodes.reduce((s, n) => s + (n.hitCount ?? 0), 0);
  for (const n of profile.nodes) {
    const u = n.callFrame.url.split("/").slice(-1)[0]?.split("?")[0] ?? "";
    const k = `${n.callFrame.functionName || "(anon)"} ${u}:${n.callFrame.lineNumber}`;
    self.set(k, (self.get(k) ?? 0) + (n.hitCount ?? 0));
    byUrl.set(u || n.callFrame.functionName, (byUrl.get(u || n.callFrame.functionName) ?? 0) + (n.hitCount ?? 0));
  }
  const top = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(100 * v / total).toFixed(1)}% ${k}`).join("\n");
  // Inclusive time per named function (each sample counted once per distinct name on its stack).
  const parent = new Map<number, number>();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const incl = new Map<string, number>();
  for (const n of profile.nodes) {
    const h = n.hitCount ?? 0; if (!h) continue;
    const seen = new Set<string>();
    for (let id: number | undefined = n.id; id !== undefined; id = parent.get(id)) {
      const f = byId.get(id)!.callFrame; const u = f.url.split("/").slice(-1)[0]?.split("?")[0] ?? "";
      const k = `${f.functionName || "(anon)"} ${u}:${f.lineNumber}`;
      if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) ?? 0) + h); }
    }
  }
  console.log(`total samples ${total}\nBY URL\n${top(byUrl, 12)}\nINCLUSIVE\n${top(incl, 70)}`);
});
test("trace breakdown", async ({ page, browser }) => {
  await open(page);
  await probe(page, "n907"); await probe(page, null);
  await browser.startTracing(page, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink", "v8"] });
  const ts: number[][] = [];
  for (let i = 0; i < 4; i++) { ts.push(await probe(page, "n907")); ts.push(await probe(page, null)); }
  const buf = await browser.stopTracing();
  const tr = JSON.parse(buf.toString()) as { traceEvents: { name: string; ph: string; dur?: number; tid: number; pid: number; ts: number; args?: { data?: { frame?: string } } }[] };
  const ev = tr.traceEvents;
  // Main thread of the renderer: the tid with the most RunTask events that also has FunctionCall.
  const counts = new Map<string, number>();
  for (const e of ev) if (e.name === "FunctionCall") counts.set(`${e.pid}:${e.tid}`, (counts.get(`${e.pid}:${e.tid}`) ?? 0) + 1);
  const main = [...counts].sort((a, b) => b[1] - a[1])[0]![0];
  const sums = new Map<string, number>();
  for (const e of ev) if (`${e.pid}:${e.tid}` === main && e.ph === "X" && e.dur) sums.set(e.name, (sums.get(e.name) ?? 0) + e.dur / 1000);
  console.log("probe ms", JSON.stringify(ts));
  const fc = new Map<string, number>();
  for (const e of ev) if (`${e.pid}:${e.tid}` === main && e.ph === "X" && e.dur && (e.name === "FunctionCall" || e.name === "TimerFire" || e.name === "FireAnimationFrame" || e.name === "EventDispatch" || e.name === "v8.run" || e.name === "RunMicrotasks")) {
    const d = (e.args?.data ?? {}) as { functionName?: string; url?: string; lineNumber?: number; type?: string };
    const k = `${e.name} ${d.type ?? ""} ${d.functionName ?? ""} ${(d.url ?? "").split("/").slice(-1)[0]?.split("?")[0]}:${d.lineNumber ?? ""}`;
    fc.set(k, (fc.get(k) ?? 0) + e.dur / 1000);
  }
  console.log("TOP-LEVEL JS\n" + [...fc].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v.toFixed(1)} ${k}`).join("\n"));
  console.log([...sums].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${k}=${v.toFixed(1)}`).join("\n"));
});
test("component render census", async ({ page }) => {
  await page.addInitScript(() => {
    type F = { type: unknown; flags: number; child: F | null; sibling: F | null };
    const w = window as unknown as { __census?: Record<string, number> | null; __REACT_DEVTOOLS_GLOBAL_HOOK__: unknown };
    const nameOf = (t: unknown): string => {
      if (typeof t === "string") return "";
      if (typeof t === "function") return (t as { displayName?: string; name?: string }).displayName || (t as { name: string }).name || "anon";
      if (t && typeof t === "object") { const o = t as { displayName?: string; type?: unknown; render?: unknown }; return o.displayName || (o.type ? `memo(${nameOf(o.type)})` : o.render ? `fwd(${nameOf(o.render)})` : "obj"); }
      return "";
    };
    let id = 0;
    w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true, renderers: new Map(), isDisabled: false,
      inject() { return ++id; }, checkDCE() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onScheduleFiberRoot() {},
      onCommitFiberRoot(_: number, root: { current: F }) {
        const stack: F[] = [root.current];
        while (stack.length) {
          const f = stack.pop()!;
          if (f.flags & 1) {
            f.flags &= ~1; const n = nameOf(f.type); if (n && w.__census) w.__census[n] = (w.__census[n] ?? 0) + 1;
            const sb = (f as unknown as { selfBaseDuration?: number }).selfBaseDuration ?? 0;
            if (n && w.__census) w.__census[`ms:${n}`] = (w.__census[`ms:${n}`] ?? 0) + sb;
            const g = f as unknown as { memoizedProps: Record<string, unknown> | null; alternate: { memoizedProps: Record<string, unknown> | null } | null };
            if (w.__census && (n === "RelEdge" || n === "EntityNode" || n === "lo") && g.alternate?.memoizedProps && g.memoizedProps) {
              const a = g.alternate.memoizedProps, b = g.memoizedProps;
              const diff = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !Object.is(a[k], b[k]));
              const key = `${n}:${diff.join("+") || "(same props)"}`;
              w.__census[key] = (w.__census[key] ?? 0) + 1;
            }
          }
          if (f.child) stack.push(f.child);
          if (f.sibling) stack.push(f.sibling);
        }
      },
    };
  });
  await open(page);
  for (const k of ["n907", null, "n907"]) {
    await page.evaluate(() => { (window as unknown as { __census: Record<string, number> }).__census = {}; });
    await probe(page, k);
    await page.waitForTimeout(300);
    const c = await page.evaluate(() => (window as unknown as { __census: Record<string, number> }).__census);
    const ms = Object.entries(c).filter(([n]) => n.startsWith("ms:"));
    const total = ms.reduce((a, [, b]) => a + b, 0);
    console.log(`${k ?? "clear"} self ms total ${total.toFixed(1)}: ${ms.sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n, v]) => `${n.slice(3)}=${v.toFixed(1)}(${c[n.slice(3)]})`).join(", ")}`);
  }
});
for (const variant of ["as-is", "no-transition", "no-focus-class", "no-minimap"]) {
  test(`probe ${variant}`, async ({ page }) => {
    await open(page);
    if (variant === "no-transition") await page.addStyleTag({ content: ".react-flow__node{transition:none!important}" });
    if (variant === "no-focus-class") await page.addStyleTag({ content: ".graph-focus .react-flow__node,.graph-focus .react-flow__edge-path{opacity:1!important}" });
    if (variant === "no-minimap") await page.addStyleTag({ content: ".react-flow__minimap{display:none!important}" });
    const rows: number[][] = [];
    for (let i = 0; i < 4; i++) { rows.push(await probe(page, "n907")); rows.push(await probe(page, null)); }
    console.log(variant, JSON.stringify(rows));
  });
}
