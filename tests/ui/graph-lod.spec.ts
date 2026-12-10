// DS-T5 node grammar and level of detail (DS-R5, DS-R6, DS-R2.2; design DS-D§5, DS-D§6). Runs against the dev-only node gallery
// at #/design/nodes: 10 entity nodes, a second LabelVersion and a group node on a real React Flow canvas. No API is called.
// Screenshots go to test-results/ds-t5/ (ignored test output).
import { expect, test, type Page } from "@playwright/test";
async function open(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/#/design/nodes");
  await expect(page.getByTestId("x-node")).toHaveCount(11);
}
async function zoomTo(page: Page, z: number): Promise<void> {
  await page.evaluate((v) => window.__flSetZoom!(v), z);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector(".react-flow__viewport")!).transform)).toContain(`matrix(${z},`);
  await page.waitForTimeout(50);
}
const renders = (page: Page, id: string) => page.evaluate((i) => window.__flRenders?.[i] ?? 0, id);
const lods = (page: Page) => page.locator("[data-testid=x-node],[data-testid=x-group]").evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("data-lod")))]);
declare global { interface Window { __flSetZoom?: (z: number) => void; __flRenders?: Record<string, number> } }
test("LOD switches at 0.75 and 0.40; screenshots at three zoom levels", async ({ page }) => {
  await open(page);
  for (const [z, lod] of [[1, "card"], [0.75, "card"], [0.74, "pill"], [0.5, "pill"], [0.4, "pill"], [0.39, "dot"], [0.2, "dot"]] as const) {
    await zoomTo(page, z);
    expect(await lods(page), `zoom ${z}`).toEqual([lod]);
  }
  for (const [z, name] of [[1, "card"], [0.55, "pill"], [0.2, "dot"]] as const) {
    await zoomTo(page, z);
    await page.getByTestId("node-gallery-canvas").screenshot({ path: `test-results/ds-t5/graph-${name}-zoom-${z}.png` });
  }
});
test("positions and box sizes do not change at an LOD switch", async ({ page }) => {
  await open(page);
  const boxes = () => page.evaluate(() => [...document.querySelectorAll(".react-flow__node")].map((w) => {
    const f = w.firstElementChild as HTMLElement;
    return { id: w.getAttribute("data-id"), transform: (w as HTMLElement).style.transform, w: f.offsetWidth, h: f.offsetHeight };
  }));
  await zoomTo(page, 0.8);
  const card = await boxes();
  await zoomTo(page, 0.75); // same transform scale family: the wrapper transform is per node, not per zoom
  for (const z of [0.7, 0.45, 0.3]) { await zoomTo(page, z); expect(await boxes(), `zoom ${z}`).toEqual(card); }
  expect(card).toHaveLength(12);
  expect(card.every((b) => b.w === 208 && b.h === 58)).toBe(true);
});
test("text sizes: card elements ≥ 9 px on screen at 0.75, pill title ≥ 9 px at 0.40", async ({ page }) => {
  await open(page);
  await zoomTo(page, 0.75);
  const sizes = await page.locator("[data-text]").evaluateAll((els) => els.map((e) => ({ t: e.getAttribute("data-text"), px: parseFloat(getComputedStyle(e).fontSize) * 0.75 })));
  expect(sizes.length).toBeGreaterThan(30);
  for (const s of sizes) expect(s.px, s.t ?? "").toBeGreaterThanOrEqual(9);
  expect([...new Set(sizes.map((s) => s.t))].sort()).toEqual(["badge", "id", "title", "type"]);
  await zoomTo(page, 0.4);
  const pill = await page.locator("[data-text=title]").evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize) * 0.4));
  expect(pill).toHaveLength(12);
  for (const px of pill) expect(px).toBeGreaterThanOrEqual(9);
});
test("a node re-renders at most once per threshold crossing", async ({ page }) => {
  await open(page);
  const id = "n3";
  expect(await renders(page, id), "dev render counter is live").toBeGreaterThan(0);
  const steps: [number, number][] = [[0.95, 0], [0.8, 0], [0.76, 0], [0.7, 1], [0.6, 0], [0.45, 0], [0.41, 0], [0.39, 1], [0.3, 0], [0.1, 0], [0.5, 1], [0.9, 1]];
  for (const [z, max] of steps) {
    const before = await renders(page, id);
    await zoomTo(page, z);
    const delta = (await renders(page, id)) - before;
    expect(delta, `zoom ${z}`).toBeLessThanOrEqual(max);
  }
});
test("group node: dashed, GROUP, stack icon, no solid accent stripe", async ({ page }) => {
  await open(page);
  const g = page.getByTestId("x-group");
  await expect(g).toContainText("GROUP");
  await expect(g).toContainText("165 declarations");
  await expect(g).toContainText("AT ← · manufacture");
  await expect(g).toContainText("25/165");
  const b = await g.evaluate((el) => { const cs = getComputedStyle(el); return { t: cs.borderTopStyle, l: cs.borderLeftStyle, lw: cs.borderLeftWidth }; });
  expect(b.t).toBe("dashed");
  expect(b.l).toBe("dashed");
  expect(parseFloat(b.lw)).toBeLessThan(4); // entity nodes carry a 4 px solid stripe
  const entity = await page.locator("[data-testid=x-node][data-key=n2]").evaluate((el) => { const cs = getComputedStyle(el); return { l: cs.borderLeftStyle, lw: cs.borderLeftWidth }; });
  expect(entity).toEqual({ l: "solid", lw: "4px" });
});
test("Declaration card shows operation and labeler → product; LabelVersion cards show current or earlier stored version", async ({ page }) => {
  await open(page);
  const d = page.locator("[data-testid=x-node][data-label=Declaration]");
  await expect(d.locator("[data-text=title]")).toHaveText("manufacture");
  await expect(d.locator("[data-text=id]")).toHaveText("Example Pharma, Inc. → Heparin Sodium");
  await expect(d).not.toContainText("Example manufacturing site A");
  const lv = page.locator("[data-testid=x-node][data-label=LabelVersion] [data-text=id]");
  await expect(lv.nth(0)).toContainText("current");
  await expect(lv.nth(1)).toContainText("earlier stored version");
});
test("selected and path nodes keep a readable label at the dot level; others do not", async ({ page }) => {
  await open(page);
  await zoomTo(page, 0.2);
  const labels = page.getByTestId("x-node-label");
  await expect(labels).toHaveCount(2); // n1 selected, n3 on path
  const px = await labels.first().evaluate((el) => { const r = el.getBoundingClientRect(); return r.height; });
  expect(px).toBeGreaterThanOrEqual(14); // 14 px text plus padding and border, at a constant screen size
  expect(px).toBeLessThan(26);
  await zoomTo(page, 0.1);
  const px2 = await labels.first().evaluate((el) => el.getBoundingClientRect().height);
  expect(Math.abs(px2 - px)).toBeLessThan(1);
});
