// T7.1 shell: U-01 (empty state, health), U-02 (Guided trace streams step by step), keyboard use, both target viewports.
// Requirements 12.3, 13.2, 14.2. AI mocked; no network.
import { expect, test } from "@playwright/test";
import { done, mockApi, sse, step } from "./mock-api";

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
];

for (const vp of VIEWPORTS) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("U-01: health shown, empty state has no graph, three panes fit without page scroll", async ({ page }) => {
      await mockApi(page, { ids: [], streams: {} });
      await page.goto("/");
      await expect(page.getByTestId("health")).toContainText("Relate 1.5.0");
      await expect(page.getByTestId("health")).toContainText("gpt-6-luna");
      await expect(page.getByTestId("graph-empty")).toBeVisible();
      await expect(page.locator(".react-flow")).toHaveCount(0);
      await expect(page.getByTestId("graph-summary")).toHaveCount(0);
      for (const id of ["left-pane", "center-pane", "right-pane"]) await expect(page.getByTestId(id)).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth || document.documentElement.scrollHeight > window.innerHeight);
      expect(overflow).toBe(false);
      // No key, so the question box is disabled and says so; Guided still works.
      await expect(page.getByRole("textbox", { name: "Question" })).toBeDisabled();
      await expect(page.getByText("AI analyst is not configured")).toBeVisible();
    });

    test("U-02: Guided G1 streams trace steps in order; keyboard only", async ({ page }) => {
      const A = "01JTESTA0000000000000000AA";
      await mockApi(page, {
        ids: [A],
        streams: {
          [A]: sse(A, [
            { event: "state", payload: { state: "RUNNING", reason: null } },
            step(0, "resolve_establishment"),
            step(1, "discover_site_dependencies"),
            step(2, "inspect_product_declaration"),
            done,
          ]),
        },
      });
      await page.goto("/");
      const g1 = page.getByRole("button", { name: /G1/ });
      await expect(g1).toBeVisible();
      await g1.focus();
      await page.keyboard.press("Enter");
      const steps = page.getByTestId("trace-step");
      await expect(steps).toHaveCount(3);
      await expect(steps.nth(0)).toContainText("resolve_establishment");
      await expect(steps.nth(1)).toContainText("discover_site_dependencies");
      await expect(steps.nth(2)).toContainText("inspect_product_declaration");
      await expect(page.getByTestId("run-state")).toContainText("COMPLETED");
      // Done: the graph query runs under this investigation's key; an empty registry shows the graphless explanation, not a broken graph.
      await expect(page.getByTestId("graph-graphless")).toContainText("No evidence graph for this investigation");
      await expect(page.getByTestId("graph-summary")).toHaveCount(0);
    });
  });
}

test("U-02: resize separators are keyboard focusable", async ({ page }) => {
  await mockApi(page, { ids: [], streams: {} });
  await page.goto("/");
  const sep = page.getByRole("separator").first();
  await sep.focus();
  await expect(sep).toBeFocused();
});

test("reduced motion is respected", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const A = "01JTESTA0000000000000000AA";
  await mockApi(page, { ids: [A], streams: { [A]: sse(A, [step(0, "resolve_establishment"), done]) } });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("run-state")).toBeVisible();
  const opacity = await page.getByTestId("run-state").evaluate((el) => getComputedStyle(el.parentElement as HTMLElement).opacity);
  expect(opacity).toBe("1");
});
