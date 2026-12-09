/// <reference lib="dom" />
// S7-03 on the real read-only store (no key, no model): G1 explains its own graph and shows the Fenwal products;
// G2 to G4 stay graphless; G4 keeps its dates separate. Browser /api calls are forwarded to the loopback stack.
import { expect, test, type Page } from "@playwright/test";
import { EXPECTED_SHA256, openRealStore, startStack, storeHash, type Stack } from "./stack.js";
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
    await route.fulfill({ response: await route.fetch({ url: `${stack.base}${u.pathname}${u.search}` }) });
  });
}
test("real G1: 4 paths, 11 nodes, 13 edges, the legend, the Fenwal products and three distinct roles", async ({ page }) => {
  await connect(page);
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("graph-summary")).toHaveText("11 nodes · 13 edges");
  await expect(page.getByTestId("graph-paths")).toContainText("4 evidence paths");
  await expect(page.getByTestId("legend-row")).toHaveCount(4);
  const ndcs = await page.getByTestId("inspected-product").evaluateAll((els) => els.map((e) => e.getAttribute("data-ndc")));
  expect(ndcs.sort()).toEqual(["0942-0641", "0942-9504", "0942-9505"]);
  await expect(page.getByTestId("inspected-products")).toContainText("Fenwal, Inc.");
  await expect(page.getByTestId("subject-role")).toContainText("Physical manufacturing establishment");
  await expect(page.getByTestId("subject-registrant")).toContainText("Current registrant: Baxter Healthcare Corporation");
  const roles = await page.locator("[data-testid=graph-node]").evaluateAll((els) => els.map((e) => e.getAttribute("data-role")));
  expect(roles.filter((r) => r === "labeler")).toHaveLength(1);
  expect(roles.filter((r) => r === "registrant")).toHaveLength(1);
  expect(roles.filter((r) => r === "Establishment")).toHaveLength(1);
});
for (const [g, label] of [["G2", /G2/], ["G3", /G3/], ["G4", /G4/]] as const) {
  test(`real ${g}: graphless, no legend, no nodes`, async ({ page }) => {
    await connect(page);
    await page.goto("/");
    await page.getByRole("button", { name: label }).click();
    await expect(page.getByTestId("graph-graphless")).toBeVisible();
    await expect(page.getByTestId("graph-legend")).toHaveCount(0);
    await expect(page.getByTestId("graph-node")).toHaveCount(0);
  });
}
test("real G4: 42 compared, 5 no longer declaring, publication dates stated, UNKNOWN only in the limitations", async ({ page }) => {
  await connect(page);
  await page.goto("/");
  await page.getByRole("button", { name: /G4/ }).click();
  await expect(page.getByTestId("lvc-summary")).toHaveText("42 compared · 5 no longer declaring");
  await expect(page.getByTestId("lvc-dates-note")).toContainText("publication dates");
  await expect(page.getByTestId("lvc-note")).toHaveText("The data does not show why.");
  await expect(page.getByTestId("limitation")).toHaveCount(6);
});
// S7-04 judge-readiness checks on the real store.
test("real G4: the 42 / 5 result is in the Finding pane, not hidden under the inspector", async ({ page }) => {
  await connect(page);
  await page.goto("/");
  await page.getByRole("button", { name: /G4/ }).click();
  await expect(page.getByTestId("center-pane").getByTestId("label-version-changes")).toBeVisible();
  await expect(page.getByTestId("right-pane").getByTestId("label-version-changes")).toHaveCount(0);
});
for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
  test(`real G2 at ${vp.width}x${vp.height}: columns are readable and the 36-versus-35 gap is explained`, async ({ page }) => {
    await page.setViewportSize(vp);
    await connect(page);
    await page.goto("/");
    await page.getByRole("button", { name: /G2/ }).click();
    const first = page.getByTestId("product-row").first();
    await expect(first).toBeVisible();
    const name = await first.getByTestId("product-name").boundingBox();
    expect(name?.width ?? 0).toBeGreaterThanOrEqual(90);
    await expect(first.getByTestId("product-versions")).toHaveText("not loaded");
    await expect(page.getByTestId("vr-gap-note")).toContainText("36 distinct products here, against 35 with no other declared site at product grain");
    await expect(page.getByTestId("vr-gap-note")).toContainText("includes the 1 mixed product");
  });
}
test("real G1: an edge's direction names the roles at both ends", async ({ page }) => {
  await connect(page);
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("graph-node")).toHaveCount(11);
  await page.getByTestId("edge-label").filter({ hasText: "REGISTERED_BY" }).click();
  await expect(page.getByTestId("edge-direction")).toHaveText(/^Establishment: Baxter Healthcare Corporation · DUNS 059140764 → Current registrant: Baxter Healthcare Corporation$/);
  await page.getByTestId("edge-label").filter({ hasText: "LABELED_BY" }).first().click();
  await expect(page.getByTestId("edge-direction")).toHaveText(/^Label version: .* → Labeler: Fenwal, Inc\.$/);
});
