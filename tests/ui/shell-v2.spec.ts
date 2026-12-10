// DS-T3 app shell, view tabs and responsive panels (DS-R4.1–4.6, V2-R1.2, V2-R8.1, V2-R8.3; design DS-D§4).
// API mocked; no network. Screenshots go to test-results/ds-t3/.
import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mock-api";

const KEY = "fl.layout.v1";
const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const noPageScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.body.scrollWidth <= document.documentElement.clientWidth);
const width = async (page: Page, testId: string) => ((await page.getByTestId(testId).boundingBox())?.width ?? 0);

test.beforeEach(async ({ page }) => { await mockApi(page, { ids: [], streams: {} }); });

for (const vp of VIEWPORTS) {
  test(`no horizontal page scroll in every view at ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.goto("/");
    await expect(page.getByTestId("health")).toContainText("Relate 1.5.0");
    for (const id of ["guided", "explorer", "concentration", "temporal"]) {
      await page.getByTestId(`tab-${id}`).click();
      expect(await noPageScroll(page), `${id} view`).toBe(true);
    }
    await page.getByTestId("tab-explorer").click();
    await expect(page.getByTestId("x-empty")).toBeVisible();
    await page.screenshot({ path: `test-results/ds-t3/shell-${vp.width}x${vp.height}.png` });
  });
}

test("store status shows hash prefix, counts and Relate version; help entry and tabs exist", async ({ page }) => {
  await page.goto("/");
  const health = page.getByTestId("health");
  await expect(health).toContainText("Store cc2b8fb9…");
  await expect(health).toContainText("47,283 nodes");
  await expect(health).toContainText("83,085 relationships");
  await expect(health).toContainText("Relate 1.5.0");
  for (const name of ["Guided investigation", "Network explorer", "Site concentration", "Label versions"]) await expect(page.getByRole("tab", { name })).toBeVisible();
  await page.getByRole("button", { name: "Help" }).click();
  await expect(page.getByRole("dialog", { name: "Help" })).toBeVisible();
});

test("1280x720: left rail starts collapsed and the canvas is at least 60% of the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
  await expect(page.getByTestId("x-grid")).toHaveAttribute("data-left", "rail");
  expect(await width(page, "x-left-rail")).toBeLessThanOrEqual(48);
  const canvas = await page.getByRole("region", { name: "Graph workspace" }).boundingBox();
  expect((canvas?.width ?? 0) / 1280).toBeGreaterThanOrEqual(0.6);
});

test("1440x900: left rail starts expanded", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
  await expect(page.getByTestId("x-grid")).toHaveAttribute("data-left", "open");
  expect(await width(page, "x-left")).toBe(240);
});

test("panels below their minimum width become drawers", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
  const grid = page.getByTestId("x-grid");
  await expect(grid).toHaveAttribute("data-left", "drawer");
  await expect(grid).toHaveAttribute("data-inspector", "open");
  await page.getByTestId("x-left-expand").click();
  await expect(page.getByTestId("x-left-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 800, height: 700 });
  await expect(grid).toHaveAttribute("data-inspector", "drawer");
  expect(await width(page, "x-inspector-rail")).toBeLessThan(48);
  await page.getByTestId("x-inspector-expand").click();
  await expect(page.getByTestId("x-inspector-drawer")).toBeVisible();
  expect(await noPageScroll(page)).toBe(true);
});

test("layout persists under fl.layout.v1 and Reset layout restores the defaults", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
  await page.getByTestId("x-left-collapse").click();
  const sep = page.getByTestId("x-inspector-resize");
  await sep.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft"); // +48 px
  await expect(sep).toHaveAttribute("aria-valuenow", "408");
  expect(JSON.parse(await page.evaluate((k) => localStorage.getItem(k) ?? "", KEY))).toEqual({ leftCollapsed: true, inspectorWidth: 408 });
  await page.reload();
  await page.getByTestId("tab-explorer").click();
  await expect(page.getByTestId("x-grid")).toHaveAttribute("data-left", "rail");
  expect(await width(page, "x-inspector")).toBe(408);
  await sep.focus();
  for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowLeft"); // clamped at the 480 px maximum
  await expect(sep).toHaveAttribute("aria-valuenow", "480");
  await page.getByTestId("x-inspector-collapse").click();
  await expect(page.getByTestId("x-grid")).toHaveAttribute("data-inspector", "rail");
  await page.getByTestId("reset-layout").click();
  await expect(page.getByTestId("x-grid")).toHaveAttribute("data-left", "open");
  await expect(page.getByTestId("x-grid")).toHaveAttribute("data-inspector", "open");
  expect(await width(page, "x-inspector")).toBe(360);
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
});
