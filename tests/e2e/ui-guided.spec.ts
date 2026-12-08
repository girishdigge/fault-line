/// <reference lib="dom" />
// E2E in the browser: the Vite-served UI talks to the production app on the real read-only store (no key, no model).
// The browser's /api calls are forwarded to the loopback stack, so the graph pane renders real G1-G4 results.
// Covers the initial automatic G1 fit (no Fit View click) and the graphless state, checked against what the backend
// actually returns rather than against scenario ids.
import { expect, test, type Page } from "@playwright/test";
import { EXPECTED_SHA256, getJson, openRealStore, runInvestigation, startStack, storeHash, type Stack } from "./stack.js";

let stack: Stack;
test.beforeAll(async () => {
  await openRealStore();
  stack = await startStack();
});
test.afterAll(async () => {
  await stack.close();
  expect(storeHash()).toBe(EXPECTED_SHA256);
});

async function connect(page: Page): Promise<void> {
  await page.route("**/api/**", async (route) => {
    const u = new URL(route.request().url());
    const response = await route.fetch({ url: `${stack.base}${u.pathname}${u.search}` });
    await route.fulfill({ response });
  });
}
type B = { l: number; t: number; r: number; b: number };
// Content must sit at least MARGIN px inside the pane: a flush fit (the old 0 px padding) left node borders on the edge.
const MARGIN = 8;
const inside = (p: B, x: B) => x.l >= p.l + MARGIN && x.r <= p.r - MARGIN && x.t >= p.t + MARGIN && x.b <= p.b - MARGIN;
async function boxes(page: Page) {
  return page.evaluate(() => {
    const r = (e: Element) => {
      const b = e.getBoundingClientRect();
      return { l: b.left, t: b.top, r: b.right, b: b.bottom };
    };
    return {
      pane: r(document.querySelector("[data-testid=graph]")!),
      nodes: [...document.querySelectorAll("[data-testid=graph-node]")].map((e) => ({ role: e.getAttribute("data-role"), ...r(e) })),
      labels: [...document.querySelectorAll("[data-testid=edge-label]")].map((e) => ({ type: e.getAttribute("data-type"), ...r(e) })),
    };
  });
}

test("the backend returns graph elements for G1 only; G2-G4 return an empty registry", async () => {
  const counts: Record<string, number[]> = {};
  for (const guidedId of ["G1", "G2", "G3", "G4"]) {
    const run = await runInvestigation(stack, { mode: "guided", guidedId });
    const g = await getJson<{ nodes: unknown[]; edges: unknown[] }>(stack.base, `/api/investigations/${run.id}/graph`);
    counts[guidedId] = [g.nodes.length, g.edges.length];
  }
  expect(counts).toEqual({ G1: [11, 13], G2: [0, 0], G3: [0, 0], G4: [0, 0] });
});

for (const vp of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });
    test("real G1: all 11 nodes and 13 labels inside the graph pane on first render, without Fit View", async ({ page }, info) => {
      await connect(page);
      await page.goto("/");
      await page.getByRole("button", { name: /G1/ }).click();
      await expect(page.getByTestId("graph-summary")).toHaveText("11 nodes · 13 edges");
      await expect(page.getByTestId("graph-node")).toHaveCount(11);
      // Let late layout (panels, scrollbars) settle; the assertion must hold without any user action.
      await page.waitForTimeout(500);
      const g = await boxes(page);
      for (const n of g.nodes) expect(inside(g.pane, n), `${n.role} node`).toBe(true);
      for (const l of g.labels) expect(inside(g.pane, l), `${l.type} label`).toBe(true);
      await page.screenshot({ path: info.outputPath(`real-g1-initial-${vp.width}x${vp.height}.png`) });
      await page.screenshot({ path: `test-results/real-g1-initial-${vp.width}x${vp.height}.png` });
    });
  });
}

test("real G1 → G3 → G1: graphless notice for the aggregate result, then the fitted graph returns", async ({ page }) => {
  await connect(page);
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("graph-node")).toHaveCount(11);
  await page.getByRole("button", { name: /G3/ }).click();
  await expect(page.getByTestId("graph-graphless")).toContainText("No evidence graph for this investigation");
  await expect(page.getByTestId("graph-node")).toHaveCount(0);
  await expect(page.getByTestId("center-pane")).toContainText("Finding");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("graph-node")).toHaveCount(11);
  await expect(page.getByTestId("graph-graphless")).toHaveCount(0);
  await page.waitForTimeout(300);
  const g = await boxes(page);
  for (const n of g.nodes) expect(inside(g.pane, n), `${n.role} node`).toBe(true);
});
