/// <reference lib="dom" />
// NX-T2 search e2e: Vite UI, real read-only store behind the loopback stack. A failed preview is simulated by rewriting the
// search response in the browser to the exact shape the server returns when a preview template fails (tests/backend/search-v2.test.ts
// proves that server shape with a real injected executor failure).
import { expect, test, type Page } from "@playwright/test";
import { EXPECTED_SHA256, openRealStore, startStack, storeHash, type Stack } from "./stack.js";
import type { SearchResponse } from "../../shared/explore.js";

let stack: Stack;
let searchUrls: string[] = [];
test.beforeAll(async () => { await openRealStore(); stack = await startStack(); });
test.afterAll(async () => { await stack.close(); expect(storeHash()).toBe(EXPECTED_SHA256); });

type Rewrite = (b: SearchResponse) => SearchResponse;
async function connect(page: Page, rewrite?: Rewrite): Promise<void> {
  searchUrls = [];
  await page.route("**/api/**", async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === "/api/explore/search") searchUrls.push(u.search);
    const response = await route.fetch({ url: `${stack.base}${u.pathname}${u.search}` });
    if (rewrite && u.pathname === "/api/explore/search") await route.fulfill({ response, json: rewrite((await response.json()) as SearchResponse) });
    else await route.fulfill({ response });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
}
/** The Establishment preview failing: FS-30 for that type, nothing contributed to the basis or the template list. */
const failEstablishmentPreview: Rewrite = (b) => {
  const groups = b.groups.map((g) => (g.label === "Establishment" ? { ...g, hits: g.hits.map((h) => ({ ...h, preview: { status: "unavailable" as const, statementId: "FS-30" as const } })) } : g));
  const template = ([] as string[]).concat(b.provenance.template).filter((t) => t !== "nx_preview_establishment");
  const ok = groups.some((g) => g.hits.some((h) => h.preview.status === "ok" && h.preview.includesRegistration));
  return { ...b, groups, provenance: { ...b.provenance, template, registrationBasis: ok ? "DECRS_2026_12_04" : "NOT_INCLUDED" } };
};
const fs = (page: Page, id: string) => page.locator(`[data-testid="x-results"] [data-fixed-statement="${id}"]`);

test("q=059140764: FS-05 once per REGISTERED_BY row, FS-25 beside it;", async ({ page }) => {
  await connect(page);
  await page.getByTestId("x-search").fill("059140764");
  await expect(page.getByTestId("x-result")).toHaveCount(1);
  const row = page.locator('[data-testid="x-preview-row"][data-rel="REGISTERED_BY"]');
  await expect(row).toHaveCount(1);
  await expect(row.locator('[data-fixed-statement="FS-05"]')).toHaveCount(1);
  await expect(row.locator('[data-fixed-statement="FS-25"]')).toHaveCount(1);
  await expect(fs(page, "FS-05")).toHaveCount(1);
  await expect(fs(page, "FS-25")).toHaveCount(1);
  await expect(page.getByTestId("x-preview")).toContainText("all stored label versions");
  await expect(page.getByTestId("x-results")).toContainText("876");
});

test("q=0338-0049: product preview shows no FS-05 or FS-25", async ({ page }) => {
  await connect(page);
  await page.getByTestId("x-search").fill("0338-0049");
  await expect(page.getByTestId("x-result")).toHaveCount(1);
  await expect(page.getByTestId("x-preview-row")).toHaveCount(4);
  await expect(fs(page, "FS-05")).toHaveCount(0);
  await expect(fs(page, "FS-25")).toHaveCount(0);
});

test("a failed Establishment preview shows FS-30 only: no counts, FS-05 or FS-25", async ({ page }) => {
  await connect(page, failEstablishmentPreview);
  await page.getByTestId("x-search").fill("059140764");
  await expect(page.getByTestId("x-result")).toHaveCount(1);
  await expect(fs(page, "FS-30")).toHaveCount(1);
  await expect(page.getByTestId("x-preview-row")).toHaveCount(0);
  await expect(fs(page, "FS-05")).toHaveCount(0);
  await expect(fs(page, "FS-25")).toHaveCount(0);
  await expect(page.getByTestId("x-results")).not.toContainText("876");
});

test("q=fenwal with only the Establishment preview failing keeps the Organization registration rows", async ({ page }) => {
  await connect(page, failEstablishmentPreview);
  await page.getByTestId("x-search").fill("fenwal");
  const org = page.getByTestId("x-result").filter({ hasText: "Fenwal, Inc." }).first();
  await expect(org.locator('[data-testid="x-preview-row"][data-rel="REGISTERED_BY"]')).toHaveCount(1);
  await expect(fs(page, "FS-05")).toHaveCount(await page.locator('[data-testid="x-preview-row"][data-rel="REGISTERED_BY"]').count());
  await expect(fs(page, "FS-25")).toHaveCount(1);
});

test("keyboard: arrows move, Enter opens, Escape closes; presets open stored keys without sending free text", async ({ page }) => {
  await connect(page);
  const input = page.getByTestId("x-search");
  await input.fill("fenwal");
  await expect(page.getByTestId("x-result").first()).toBeVisible();
  await input.press("ArrowDown");
  await expect(page.getByTestId("x-result").first()).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowDown");
  await expect(page.getByTestId("x-result").nth(1)).toHaveAttribute("aria-selected", "true");
  await input.press("Escape");
  await expect(page.getByTestId("x-results")).toHaveCount(0);
  await input.press("ArrowDown");
  await expect(page.getByTestId("x-results")).toBeVisible();
  await input.press("Enter");
  await expect(page.getByTestId("x-node").first()).toBeVisible();
  await expect(page.getByTestId("x-results")).toHaveCount(0);
  // Presets: reset, then open North Cove from the preset. The search route is never called.
  await page.getByTestId("x-reset").click();
  const before = searchUrls.length;
  await page.getByTestId("x-preset").first().click();
  await expect(page.getByTestId("x-selected-title")).toContainText("Baxter Healthcare Corporation");
  expect(searchUrls.length).toBe(before);
});

test("debounce sends one request for fast typing and stale responses are dropped", async ({ page }) => {
  await connect(page);
  const input = page.getByTestId("x-search");
  await input.pressSequentially("fen", { delay: 20 });
  await input.pressSequentially("wal", { delay: 20 });
  await expect(page.getByTestId("x-result").first()).toBeVisible();
  expect(searchUrls).toEqual(["?q=fenwal"]);
  await input.fill("x");
  await expect(page.getByTestId("x-results")).toHaveCount(0);
  expect(searchUrls).toHaveLength(1);
});

test("empty state lists the searched fields and example formats; FS-29 appears once and no numeric more count", async ({ page }) => {
  await connect(page);
  await page.getByTestId("x-search").fill("zzzznomatch");
  const empty = page.getByTestId("x-no-results");
  await expect(empty).toContainText("No entity matches");
  await expect(empty).toContainText("DUNS");
  await expect(empty).toContainText("059140764");
  await expect(empty).toContainText("0006-4175-88");
  await page.getByTestId("x-search").fill("baxter");
  await expect(fs(page, "FS-29")).toHaveCount(1);
  await expect(page.getByTestId("x-results")).not.toContainText(/\d+\s+more/i);
});
