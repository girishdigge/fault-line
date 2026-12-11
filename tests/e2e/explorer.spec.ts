/// <reference lib="dom" />
// Explorer e2e: Vite UI, real read-only store behind the loopback stack. No mocks, no key.
// Screenshots go to test-results/explorer/ (ignored test output, F-19). The archive in docs/product-excellence/screenshots/
// changes only in gate tasks (V2-R9.7).
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { EXPECTED_SHA256, openRealStore, ROOT, startStack, storeHash, type Stack } from "./stack.js";
let stack: Stack;
const SHOTS = `${ROOT}test-results/explorer`;
/** Browser console errors and uncaught page errors of the current test (F-13: none may come from the explore components). */
let consoleErrors: string[] = [];
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  await openRealStore();
  stack = await startStack();
});
test.beforeEach(() => {
  consoleErrors = [];
});
test.afterEach(() => {
  expect(consoleErrors, "browser console errors during the explorer flow").toEqual([]);
});
test.afterAll(async () => {
  await stack.close();
  expect(storeHash()).toBe(EXPECTED_SHA256);
});
async function connect(page: Page): Promise<void> {
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));
  await page.route("**/api/**", async (route) => {
    const u = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `${stack.base}${u.pathname}${u.search}` }) });
  });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
}
async function openFirst(page: Page, q: string, label: string): Promise<void> {
  await page.getByTestId("x-search").fill(q);
  await page.getByTestId("x-result").filter({ hasText: label }).first().click();
  await expect(page.getByTestId("x-node").first()).toBeVisible();
}
test("search, open, expand, select edge, filter, back and reset", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connect(page);
  await expect(page.getByTestId("x-empty")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/01-initial-1440.png` });
  await openFirst(page, "830016429", "Establishment");
  await expect(page.getByTestId("x-selected-title")).toContainText("A-S Medication Solutions");
  await page.screenshot({ path: `${SHOTS}/02-search-selected-1440.png` });
  // 124 relationships, 25 loaded: the graph says it is partial.
  await expect(page.getByTestId("x-partial")).toContainText("Not a complete network");
  await expect(page.getByTestId("x-node")).toHaveCount(26);
  await page.getByTestId("x-expand").click();
  await expect(page.getByTestId("x-node")).toHaveCount(51);
  await page.screenshot({ path: `${SHOTS}/03-expanded-1440.png` });
  // Edge selection shows stored direction. 50 edges are over the 30-edge limit and the fitted graph is below zoom 0.75 (DS-R2.2):
  // the root's adjacent edges are unlabelled until the user zooms in to 0.75 or more.
  const zoom = () => page.evaluate(() => parseFloat(/matrix\(([^,]+),/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")!).transform)?.[1] ?? "NaN"));
  expect(await zoom()).toBeLessThan(0.75);
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
  for (let i = 0; i < 12 && (await zoom()) < 0.8; i++) {
    const z = await zoom();
    await page.locator(".react-flow__controls-zoomin").click();
    await expect.poll(zoom).toBeGreaterThan(z);
  }
  await expect.poll(zoom).toBeGreaterThanOrEqual(0.75);
  const label = page.getByTestId("x-edge-label").first();
  await expect(label).toBeVisible();
  // Substring "AT" also matches "Presentation connectors": address the stored AT row exactly. Hidden, it moves to the Hidden group.
  await page.getByTestId("x-legend-stored").filter({ has: page.getByText("AT", { exact: true }) }).click(); // hide AT edges
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
  await expect(page.getByTestId("x-legend-hidden-type").getByText("AT", { exact: true })).toBeVisible();
  await page.getByTestId("x-legend-hidden-type").filter({ has: page.getByText("AT", { exact: true }) }).click();
  await expect(page.getByTestId("x-legend-stored").getByText("AT", { exact: true })).toBeVisible();
  await expect(page.getByTestId("x-edge-label").first()).toBeVisible();
  await expect(page.getByTestId("x-back")).toBeEnabled();
  await page.getByTestId("x-back").click();
  await expect(page.getByTestId("x-node")).toHaveCount(26);
  await page.getByTestId("x-reset").click();
  await expect(page.getByTestId("x-empty")).toBeVisible();
});
test("relationship inspector, path exploration and layouts keep the selection", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connect(page);
  await openFirst(page, "830016429", "Establishment");
  await page.getByTestId("x-path-start").click();
  // Pick a declaration node adjacent to the site and ask for the path.
  const decl = page.locator('[data-testid="x-node"][data-label="Declaration"]').first();
  await decl.click();
  await page.getByTestId("x-find-path").click();
  await expect(page.getByTestId("x-path")).toContainText("1 stored relationship");
  await expect(page.getByTestId("x-path-step").first()).toContainText("–AT→");
  await page.screenshot({ path: `${SHOTS}/05-path-1440.png` });
  await page.getByTestId("x-path-step").first().click();
  await expect(page.getByTestId("x-edge-direction")).toContainText("→");
  await expect(page.getByTestId("x-edge-inspector")).toContainText("Stored direction");
  await page.screenshot({ path: `${SHOTS}/04-edge-provenance-1440.png` });
  await page.getByRole("button", { name: "Top to bottom" }).click();
  await expect(page.getByRole("button", { name: "Top to bottom" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("x-inspector-empty")).toBeVisible();
});
test("empty search and keyboard focus", async ({ page }) => {
  await connect(page);
  await page.keyboard.press("/");
  await expect(page.getByTestId("x-search")).toBeFocused();
  await page.getByTestId("x-search").fill("zzzznomatch");
  await expect(page.getByTestId("x-results")).toContainText("No entity matches");
});
test("concentration explorer and temporal explorer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await connect(page);
  await page.getByTestId("tab-concentration").click();
  await expect(page.getByTestId("x-conc-row").first()).toBeVisible();
  await expect(page.getByTestId("x-grains")).toContainText("product NDCs");
  await page.getByTestId("x-conc-row").first().click();
  await expect(page.getByTestId("x-open-in-graph")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/06-concentration-1440.png` });
  await page.getByTestId("x-open-in-graph").click();
  await expect(page.getByTestId("x-node").first()).toBeVisible();
  await page.getByTestId("tab-temporal").click();
  await expect(page.getByTestId("x-marker")).toHaveCount(2);
  await expect(page.getByTestId("x-changes")).toContainText("does not say why");
  await page.screenshot({ path: `${SHOTS}/07-temporal-1440.png` });
});
for (const [w, h] of [[1920, 1080], [1280, 720]] as const) {
  test(`layout at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await connect(page);
    await openFirst(page, "830016429", "Establishment");
    await page.screenshot({ path: `${SHOTS}/02-search-selected-${w}.png` });
    const pane = await page.getByTestId("x-canvas").boundingBox();
    expect(pane?.width).toBeGreaterThan(400);
  });
}
