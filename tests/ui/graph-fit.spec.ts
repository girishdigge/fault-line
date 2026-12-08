// Final UI polish: automatic initial fit of the G1 graph (no Fit View click), pane-resize behaviour, user zoom/pan
// preservation, and the graphless / error states of the right pane. AI mocked; no network. The G1 payload is the
// recorded live graph (tests/fixtures/graph-g1.json); the graphless payload is the empty registry the server returns
// for aggregate and comparison investigations.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { done, mockApi, sse, step } from "./mock-api";
type El = { elementId: string; type?: string; startElementId?: string; endElementId?: string };
const G1 = JSON.parse(readFileSync(new URL("../fixtures/graph-g1.json", import.meta.url), "utf8")) as { nodes: El[]; edges: El[]; paths: unknown[] };
const A = "01JTESTA0000000000000000AA";
const B = "01JTESTB0000000000000000BB";
const C = "01JTESTC0000000000000000CC";
const stream = (id: string) => sse(id, [step(0, "resolve_establishment"), done]);
const GRAPHLESS = { nodes: [], edges: [], paths: [] };
async function start(page: Page, name: RegExp) {
  await page.getByRole("button", { name }).click();
}
type B = { l: number; t: number; r: number; b: number };
async function geometry(page: Page) {
  return page.evaluate(() => {
    const r = (e: Element) => {
      const b = e.getBoundingClientRect();
      return { l: b.left, t: b.top, r: b.right, b: b.bottom };
    };
    const rect = (id: string) => r(document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)!);
    return {
      pane: r(document.querySelector("[data-testid=graph]")!),
      nodes: [...document.querySelectorAll("[data-testid=graph-node]")].map(r),
      labels: [...document.querySelectorAll("[data-testid=edge-label]")].map((e) => ({ type: e.getAttribute("data-type"), ...r(e) })),
      edges: [...document.querySelectorAll("[data-testid=edge-label]")].map((e) => {
        const id = e.getAttribute("data-element-id")!;
        const path = document.querySelector(`[data-testid="rf__edge-${CSS.escape(id)}"] path.react-flow__edge-path`) as SVGPathElement;
        const m = path.getScreenCTM()!;
        const at = (l: number) => {
          const p = path.getPointAtLength(l);
          const q = new DOMPoint(p.x, p.y).matrixTransform(m);
          return { x: q.x, y: q.y };
        };
        return { id, p0: at(0), p1: at(path.getTotalLength()), s: rect(e.getAttribute("data-start")!), t: rect(e.getAttribute("data-end")!) };
      }),
    };
  });
}
// Content must sit at least MARGIN px inside the pane: a flush fit (the old 0 px padding) left node borders on the edge.
const MARGIN = 8;
const inside = (p: B, x: B) => x.l >= p.l + MARGIN && x.r <= p.r - MARGIN && x.t >= p.t + MARGIN && x.b <= p.b - MARGIN;
const hit = (a: B, b: B) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
async function expectFitted(page: Page) {
  const g = await geometry(page);
  expect(g.nodes).toHaveLength(11);
  expect(g.labels).toHaveLength(13);
  for (const n of g.nodes) expect(inside(g.pane, n)).toBe(true);
  for (const l of g.labels) expect(inside(g.pane, l), l.type ?? "").toBe(true);
  for (let i = 0; i < g.nodes.length; i++) for (let j = i + 1; j < g.nodes.length; j++) expect(hit(g.nodes[i]!, g.nodes[j]!)).toBe(false);
  for (const l of g.labels) for (const n of g.nodes) expect(hit(l, n), `${l.type} over a node`).toBe(false);
  // Every edge runs between the two nodes it names (horizontally within a few px of a node side).
  for (const e of g.edges) {
    const near = (x: number, n: B) => Math.min(Math.abs(x - n.l), Math.abs(x - n.r)) < 14;
    expect(near(e.p0.x, e.s), `${e.id} start`).toBe(true);
    expect(near(e.p1.x, e.t), `${e.id} end`).toBe(true);
  }
}
const transform = (page: Page) => page.locator(".react-flow__viewport").evaluate((el) => (el as HTMLElement).style.transform);
async function openG1(page: Page) {
  await mockApi(page, { ids: [A], streams: { [A]: stream(A) }, graphs: { [A]: G1 } });
  await page.goto("/");
  await start(page, /G1/);
  await expect(page.getByTestId("graph-node")).toHaveCount(11);
  await expect(page.getByTestId("edge-label")).toHaveCount(13);
}

for (const vp of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  test.describe(`initial fit ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });
    test("G1 is fully framed on first render without clicking Fit View", async ({ page }, info) => {
      await openG1(page);
      await expectFitted(page);
      await page.screenshot({ path: info.outputPath(`g1-initial-${vp.width}x${vp.height}.png`) });
      await page.screenshot({ path: `test-results/g1-initial-${vp.width}x${vp.height}.png` });
    });
    test("stays fitted, with no clipped node, after the right panel is narrowed and widened", async ({ page }) => {
      await openG1(page);
      const sep = page.getByRole("separator").nth(1);
      await sep.focus();
      for (const key of ["ArrowRight", "ArrowRight", "ArrowRight"]) await page.keyboard.press(key);
      await page.waitForTimeout(200);
      await expectFitted(page);
      for (const key of ["ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(key);
      await page.waitForTimeout(200);
      await expectFitted(page);
    });
    test("a manual zoom is not reset by a later panel resize; Fit View refits on request", async ({ page }) => {
      await openG1(page);
      const box = (await page.getByTestId("graph").boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -400);
      await page.waitForTimeout(250);
      const zoomed = await transform(page);
      await page.getByRole("separator").nth(1).focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(250);
      expect(await transform(page)).toBe(zoomed);
      await page.getByRole("button", { name: /fit view/i }).click();
      await page.waitForTimeout(250);
      await expectFitted(page);
    });
  });
}

test("a graph with valid elements shows the summary and no graphless notice", async ({ page }) => {
  await openG1(page);
  await expect(page.getByTestId("graph-summary")).toHaveText("11 nodes · 13 edges");
  await expect(page.getByTestId("graph-graphless")).toHaveCount(0);
  await expect(page.getByTestId("graph-error")).toHaveCount(0);
});

test("a completed investigation with no graph elements explains why, keeps Findings usable and invents nothing", async ({ page }) => {
  await mockApi(page, { ids: [B], streams: { [B]: stream(B) }, graphs: { [B]: GRAPHLESS } });
  await page.goto("/");
  await start(page, /G2/);
  await expect(page.getByTestId("run-state")).toContainText("COMPLETED");
  const empty = page.getByTestId("graph-graphless");
  await expect(empty).toContainText("No evidence graph for this investigation");
  await expect(empty).toContainText("aggregate or comparison results");
  await expect(page.getByTestId("graph-error")).toHaveCount(0);
  await expect(page.getByTestId("graph-summary")).toHaveCount(0);
  await expect(page.locator(".react-flow")).toHaveCount(0);
  await expect(page.getByTestId("graph-node")).toHaveCount(0);
  await expect(page.getByTestId("center-pane")).toBeVisible();
  await expect(page.getByTestId("inspector-empty")).toBeVisible();
});

test("a graph-loading failure shows an error, not the graphless notice", async ({ page }) => {
  await mockApi(page, { ids: [B], streams: { [B]: stream(B) }, graphErrors: { [B]: 500 } });
  await page.goto("/");
  await start(page, /G2/);
  await expect(page.getByTestId("run-state")).toContainText("COMPLETED");
  await expect(page.getByTestId("graph-error")).toContainText("could not be loaded");
  await expect(page.getByTestId("graph-graphless")).toHaveCount(0);
  await expect(page.getByTestId("center-pane")).toBeVisible();
});

test("G1 → graphless → G1: the graph appears, is replaced by the notice, then returns fitted", async ({ page }) => {
  await mockApi(page, { ids: [A, B, C], streams: { [A]: stream(A), [B]: stream(B), [C]: stream(C) }, graphs: { [A]: G1, [B]: GRAPHLESS, [C]: G1 } });
  await page.goto("/");
  await start(page, /G1/);
  await expect(page.getByTestId("graph-node")).toHaveCount(11);
  await start(page, /G4/);
  await expect(page.getByTestId("graph-graphless")).toBeVisible();
  await expect(page.getByTestId("graph-node")).toHaveCount(0);
  await start(page, /G1/);
  await expect(page.getByTestId("graph-node")).toHaveCount(11);
  await expect(page.getByTestId("graph-graphless")).toHaveCount(0);
  await expectFitted(page);
});
