// DS-T6 presentation connectors in the live Explorer (DS-R7.4). The explore API is mocked in the browser: no server, no store, no network.
// A drawn group is one the server still holds rows for. Its connector is derived for display and is not a stored relationship.
import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mock-api.js";
/** Waits until the viewport transform is the same in two consecutive animation frames, i.e. no fitView or zoom animation is running. */
const settled = (page: Page) => expect.poll(() => page.evaluate(() => new Promise<boolean>((res) => {
  const t = () => getComputedStyle(document.querySelector(".react-flow__viewport")!).transform;
  const a = t(); requestAnimationFrame(() => requestAnimationFrame(() => res(a === t() && a !== "none")));
})), { intervals: [50, 50, 100, 100, 200] }).toBe(true);
const node = (id: number, label: string, title: string) => ({ key: `n${id}`, label, title, subtitle: "", properties: {} });
const prov = { route: "/api/explore/expand", template: "t", params: {}, requestedAt: "2026-01-01T00:00:00.000Z", ms: 1, storeSha256: "0".repeat(64), versionScope: "ALL_STORED_VERSIONS", registrationBasis: "NOT_INCLUDED", grains: {} };
const ROOT = node(898, "Establishment", "North Cove");
const MEMBERS = [node(1, "Declaration", "Declaration one"), node(2, "Declaration", "Declaration two")];
const EDGES = MEMBERS.map((m, i) => ({ key: `r${i + 1}`, type: "AT", source: m.key, target: ROOT.key, meaning: "", properties: {} }));
const SECOND = [node(11, "Declaration", "Declaration eleven"), node(12, "Declaration", "Declaration twelve")];
const SECOND_EDGES = SECOND.map((m, i) => ({ key: `r${11 + i}`, type: "AT", source: m.key, target: MEMBERS[0]!.key, meaning: "", properties: {} }));
const meta = { template: "ex_expand", ms: 1, store: "data/faultline.rl (read-only)" };
const expansion = (center: unknown, nodes: unknown[], edges: unknown[], total: number) => ({ center, nodes, edges, degree: [], totalMatching: total, offset: 0, returned: edges.length, truncated: total > edges.length, meta, provenance: prov });
/**
 * The real route is called with dir=any, so totalMatching counts every type and both directions (server/explore/service.ts). `total` is that
 * aggregate for the root; the second expansion (n1) has `secondTotal`. These responses are synthetic but have the real response shape.
 */
async function open(page: Page, total: number, secondTotal = 30): Promise<void> {
  await mockApi(page, { ids: [], streams: {} });
  await page.route(/\/api\/explore\/node\/n898/, (r) => r.fulfill({ json: ROOT }));
  await page.route(/\/api\/explore\/expand\?/, (r) => {
    const id = new URL(r.request().url()).searchParams.get("id");
    return r.fulfill({ json: id === "n1" ? expansion(MEMBERS[0], SECOND, SECOND_EDGES, secondTotal) : expansion(ROOT, MEMBERS, EDGES, total) });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
  await page.getByTestId("x-preset").first().click();
  await expect(page.getByTestId("x-node")).toHaveCount(3);
}
test("a drawn expand group has one mixed presentation connector: parent → group, double-dash, no type or arrowhead, counted", async ({ page }) => {
  await open(page, 40);
  await expect(page.getByTestId("x-group")).toHaveCount(1);
  const c = page.getByTestId("x-connector");
  await expect(c).toHaveCount(1);
  await expect(c).toHaveAttribute("aria-label", /presentation connector/);
  // Real route: dir=any returns every type and both directions, so the 40 is an aggregate and no single type or direction applies.
  await expect(c).toHaveAttribute("data-type", "mixed");
  await expect(c).toHaveAttribute("data-count", "40");
  await expect(c).toHaveAttribute("aria-label", /all types and directions/);
  const groupKey = await page.getByTestId("x-group").getAttribute("data-key");
  await expect(c).toHaveAttribute("data-source", "n898");
  await expect(c).toHaveAttribute("data-target", groupKey!);
  await expect(c.locator("path.react-flow__edge-path")).toHaveCSS("stroke-dasharray", "12px, 3px, 3px, 3px");
  await expect(c.locator("path.react-flow__edge-path")).not.toHaveAttribute("marker-end", /.+/);
  await expect(page.getByTestId("x-connector-label")).toHaveText("relationships ×40");
});
test("connectors are not stored relationships: the stored edge count and labels are unchanged", async ({ page }) => {
  await open(page, 40);
  await expect(page.getByTestId("x-connector")).toHaveCount(1);
  await expect(page.getByTestId("x-edge")).toHaveCount(2);
  await expect(page.getByTestId("x-status")).toContainText("3 nodes · 2 relationships shown");
  await expect(page.getByTestId("x-legend-stored")).toHaveCount(1);
  await expect(page.getByTestId("x-legend-stored")).toContainText("2");
});
test("a fully loaded neighbourhood has no group and no connector", async ({ page }) => {
  await open(page, 2);
  await expect(page.getByTestId("x-group")).toHaveCount(0);
  await expect(page.getByTestId("x-connector")).toHaveCount(0);
  await expect(page.getByTestId("x-edge")).toHaveCount(2);
});

const groupBoxes = (page: Page) => page.getByTestId("x-group").evaluateAll((els) => els.map((e) => ({ key: e.getAttribute("data-key"), t: (e.closest(".react-flow__node") as HTMLElement).style.transform })));
test("a second expansion adds a second connector, keeps the first group in place, and no node overlaps another", async ({ page }) => {
  await open(page, 40, 30);
  const before = await groupBoxes(page);
  expect(before).toHaveLength(1);
  await page.locator("[data-testid=x-node][data-key=n1]").click();
  await expect(page.getByTestId("x-selected-title")).toContainText("Declaration one");
  await page.getByTestId("x-expand").click();
  await expect(page.getByTestId("x-node")).toHaveCount(5);
  await expect(page.getByTestId("x-group")).toHaveCount(2);
  await expect(page.getByTestId("x-connector")).toHaveCount(2);
  const after = await groupBoxes(page);
  expect(after.find((g) => g.key === before[0]!.key)).toEqual(before[0]);
  const sources = await page.getByTestId("x-connector").evaluateAll((els) => els.map((e) => `${e.getAttribute("data-source")}>${e.getAttribute("data-count")}`).sort());
  expect(sources).toEqual(["n1>30", "n898>40"]);
  await expect(page.getByTestId("x-edge")).toHaveCount(4);
  const boxes = await page.locator(".react-flow__node").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]!, b = boxes[j]!;
    expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b, `nodes ${i} and ${j} overlap`).toBe(false);
  }
});
test("clicking a connector does not select anything; stored edges stay selectable", async ({ page }) => {
  await open(page, 40);
  await expect(page.getByTestId("x-selected-title")).toContainText("North Cove");
  await page.getByTestId("x-connector").locator("path.react-flow__edge-interaction").click({ force: true });
  await expect(page.getByTestId("x-selected-title")).toContainText("North Cove");
  await settled(page); // screen coordinates are read after fitView settles
  // The centre of a curved path's bounding box is not on the path: click a real point of it.
  const pt = await page.getByTestId("x-edge").first().locator("path.react-flow__edge-interaction").evaluate((el) => {
    const p = el as unknown as SVGPathElement, q = p.getPointAtLength(p.getTotalLength() * 0.3), m = p.getScreenCTM()!;
    return { x: q.x * m.a + q.y * m.c + m.e, y: q.x * m.b + q.y * m.d + m.f };
  });
  await page.mouse.click(pt.x, pt.y);
  await expect(page.getByTestId("x-edge-inspector")).toBeVisible();
});

// Mocked scenarios: the shapes are the real response shapes, but the server is not involved.
test("legend: stored types from the visible graph; the mixed connector is listed apart, with no type", async ({ page }) => {
  await open(page, 40);
  const legend = page.getByTestId("x-legend");
  await expect(legend).toBeVisible();
  await expect(legend.getByTestId("x-legend-stored")).toHaveCount(1);
  await expect(legend.getByTestId("x-legend-stored")).toContainText("AT");
  await expect(legend.getByTestId("x-legend-stored")).toContainText("2");
  const c = legend.getByTestId("x-legend-connector");
  await expect(c).toHaveCount(1);
  await expect(c).toHaveAttribute("data-type", "mixed");
  await expect(c).toHaveText("all types ×40");
  await expect(legend.getByTestId("x-legend-connectors")).toContainText("not stored relationships");
  await expect(legend.getByTestId("x-legend-connectors")).toContainText("already drawn");
  await expect(legend.getByTestId("x-legend-connectors")).not.toContainText("remaining");
  await expect(legend.getByTestId("x-legend-connectors")).not.toContainText("not drawn yet");
  // The connector is not in the stored list, and stored counts did not change.
  await expect(page.getByTestId("x-edge")).toHaveCount(2);
});
test("legend: hiding a relationship type moves it to Hidden and removes it from the visible list; connectors stay", async ({ page }) => {
  await open(page, 40);
  const legend = page.getByTestId("x-legend");
  await legend.getByTestId("x-legend-stored").getByRole("checkbox").click();
  await expect(legend.getByTestId("x-legend-stored")).toHaveCount(0);
  await expect(legend.getByTestId("x-legend-hidden-type")).toHaveCount(1);
  await expect(legend.getByTestId("x-legend-hidden-type")).toContainText("AT");
  await expect(page.getByTestId("x-edge")).toHaveCount(0);
  await expect(legend.getByTestId("x-legend-connector")).toHaveCount(1);
  await legend.getByTestId("x-legend-hidden-type").getByRole("checkbox").click();
  await expect(legend.getByTestId("x-legend-stored")).toHaveCount(1);
  await expect(legend.getByTestId("x-legend-hidden")).toHaveCount(0);
  await expect(page.getByTestId("x-edge")).toHaveCount(2);
});
test("legend: two mixed connectors are one row that says how many, and the legend stays inside the left panel", async ({ page }) => {
  await open(page, 40, 30);
  await page.locator("[data-testid=x-node][data-key=n1]").click();
  await page.getByTestId("x-expand").click();
  await expect(page.getByTestId("x-connector")).toHaveCount(2);
  const c = page.getByTestId("x-legend").getByTestId("x-legend-connector");
  await expect(c).toHaveCount(1);
  await expect(c).toHaveText("all types · 2 connectors");
  await expect(page.getByTestId("x-legend-stored")).toContainText("4");
  const inside = await page.getByTestId("x-legend").evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= 360 && r.right <= window.innerWidth; });
  expect(inside).toBe(true);
});
// Edge labels on a dense mocked graph (DS-R7.3, DS-R2.2). Mocked: n898 with `members` declarations, one stored AT edge each (r1..rN).
// `total` > members adds a mixed group. fitView of a dense graph is below zoom 0.75; the zoom buttons bring it above, and every assertion reads the real zoom.
const dense = (n: number) => Array.from({ length: n }, (_, i) => node(i + 1, "Declaration", `Declaration ${i + 1}`));
async function openDense(page: Page, members: number, total: number): Promise<void> {
  const ms = dense(members), es = ms.map((m, i) => ({ key: `r${i + 1}`, type: "AT", source: m.key, target: ROOT.key, meaning: "", properties: {} }));
  await mockApi(page, { ids: [], streams: {} });
  await page.route(/\/api\/explore\/node\/n898/, (r) => r.fulfill({ json: ROOT }));
  await page.route(/\/api\/explore\/expand\?/, (r) => r.fulfill({ json: expansion(ROOT, ms, es, total) }));
  await page.route(/\/api\/explore\/path\?/, (r) => r.fulfill({
    json: { from: ms[0], to: ms[1], found: true, nodes: [ms[0], ROOT, ms[1]], edges: [es[0], es[1]], maxHops: 6, allowedTypes: ["AT"], note: "", meta, provenance: prov },
  }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("tab-explorer").click();
  await page.getByTestId("x-preset").first().click();
  await expect(page.getByTestId("x-node")).toHaveCount(members + 1);
  await settled(page);
}
const zoomOf = (page: Page) => page.evaluate(() => parseFloat(/matrix\(([^,]+),/.exec(getComputedStyle(document.querySelector(".react-flow__viewport")!).transform)?.[1] ?? "NaN"));
async function zoomTo(page: Page, side: "above" | "below"): Promise<void> {
  const btn = page.locator(side === "above" ? ".react-flow__controls-zoomin" : ".react-flow__controls-zoomout");
  for (let i = 0; i < 12; i++) {
    const z = await zoomOf(page);
    if (side === "above" ? z >= 0.8 : z < 0.7) return;
    await btn.click();
    await expect.poll(() => zoomOf(page)).not.toBe(z);
    await settled(page);
  }
}
const labelKeys = (page: Page) => page.getByTestId("x-edge-label").evaluateAll((els) => els.map((e) => e.getAttribute("data-key")).sort());
/** A point on the stored edge's path in page coordinates. */
const edgePoint = (page: Page, key: string) => page.locator(`[data-testid=x-edge][data-key=${key}] path.react-flow__edge-interaction`).evaluate((el) => {
  const p = el as unknown as SVGPathElement, q = p.getPointAtLength(p.getTotalLength() * 0.3), m = p.getScreenCTM()!;
  return { x: q.x * m.a + q.y * m.c + m.e, y: q.x * m.b + q.y * m.d + m.f };
});
test("(d)(e) 30 edges: all labels at zoom ≥ 0.75, none below it", async ({ page }) => {
  await openDense(page, 30, 30);
  await expect(page.getByTestId("x-edge")).toHaveCount(30);
  expect(await zoomOf(page)).toBeLessThan(0.75);
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
  await zoomTo(page, "above");
  expect(await zoomOf(page)).toBeGreaterThanOrEqual(0.75);
  await expect(page.getByTestId("x-edge-label")).toHaveCount(30);
  await zoomTo(page, "below");
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
});
test("(d) 31 edges: no ordinary label at any zoom; the connector label follows its own rule", async ({ page }) => {
  await openDense(page, 31, 100);
  await expect(page.getByTestId("x-edge")).toHaveCount(31);
  await expect(page.getByTestId("x-connector")).toHaveCount(1);
  // Opening selects the root, and every edge touches it, so all 31 are adjacent. Clear the selection to see ordinary edges.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("x-inspector-empty")).toBeVisible();
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
  await expect(page.getByTestId("x-connector-label")).toHaveCount(0); // below 0.75
  await zoomTo(page, "above");
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
  // 31 stored edges are over the limit, but the connector is not a stored edge: its label still shows at this zoom.
  await expect(page.getByTestId("x-connector-label")).toHaveText("relationships ×100");
});
test("(d)(e) an edge adjacent to the selected node is labelled at zoom ≥ 0.75 only", async ({ page }) => {
  await openDense(page, 31, 31);
  await page.locator("[data-testid=x-node][data-key=n1]").click();
  await expect(page.getByTestId("x-selected-title")).toContainText("Declaration 1");
  expect(await zoomOf(page)).toBeLessThan(0.75);
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
  await zoomTo(page, "above");
  expect(await labelKeys(page)).toEqual(["r1"]);
  await zoomTo(page, "below");
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
});
test("(e) a selected edge keeps its label below zoom 0.75", async ({ page }) => {
  await openDense(page, 31, 31);
  expect(await zoomOf(page)).toBeLessThan(0.75);
  const p = await edgePoint(page, "r5");
  await page.mouse.click(p.x, p.y);
  await expect(page.getByTestId("x-edge-inspector")).toBeVisible();
  await page.mouse.move(2, 2); // not hovering it any more: the label stays because the edge is selected
  expect(await labelKeys(page)).toEqual(["r5"]);
});
test("(e) a hovered edge shows its label below zoom 0.75 and loses it when the pointer leaves", async ({ page }) => {
  await openDense(page, 31, 31);
  expect(await zoomOf(page)).toBeLessThan(0.75);
  const p = await edgePoint(page, "r7");
  await page.mouse.move(p.x, p.y);
  await expect.poll(() => labelKeys(page)).toEqual(["r7"]);
  await page.mouse.move(2, 2);
  await expect(page.getByTestId("x-edge-label")).toHaveCount(0);
});
test("(e) path edges keep their labels below zoom 0.75", async ({ page }) => {
  await openDense(page, 31, 31);
  await page.locator("[data-testid=x-node][data-key=n1]").click();
  await page.getByTestId("x-path-start").click();
  await page.locator("[data-testid=x-node][data-key=n2]").click();
  await page.getByTestId("x-find-path").click();
  await expect(page.getByTestId("x-path-step").first()).toBeVisible();
  await settled(page);
  expect(await zoomOf(page)).toBeLessThan(0.75);
  expect(await labelKeys(page)).toEqual(["r1", "r2"]);
});
// Responsive legend (DS-D§4 breakpoints in web/src/app/layout.ts: left panel inline at ≥ 1100 px, a drawer below; inspector a drawer below 900 px). Mocked API.
for (const vp of [{ width: 1440, height: 900, left: "inline" }, { width: 1024, height: 768, left: "drawer" }, { width: 768, height: 1024, left: "drawer" }] as const) {
  test(`legend at ${vp.width}x${vp.height}: ${vp.left}, no overflow or clipping, hidden types usable, connectors apart`, async ({ page }) => {
    await open(page, 40);
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await expect(page.getByTestId("x-grid")).toHaveAttribute("data-left", vp.left === "inline" ? /^(?!drawer$).*/ : "drawer");
    if (vp.left === "drawer") {
      await expect(page.getByTestId("x-legend")).toHaveCount(0);
      await page.getByTestId("x-left-expand").click();
      await expect(page.getByTestId("x-left-drawer")).toBeVisible();
    }
    const legend = page.getByTestId("x-legend");
    await expect(legend).toBeVisible();
    const fits = () => legend.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const rows = [...el.querySelectorAll("[data-testid^=x-legend-]")].filter((e) => e.matches("label,div"));
      return {
        page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        inViewport: r.left >= 0 && r.right <= window.innerWidth,
        rows: rows.length,
        clipped: rows.filter((e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().right > r.right + 0.5).map((e) => e.textContent),
      };
    });
    const a = await fits();
    expect(a).toMatchObject({ page: true, inViewport: true, clipped: [] });
    expect(a.rows).toBeGreaterThanOrEqual(2);
    // Stored and connector rows are in separate groups with different swatches.
    const dashes = async (id: string) => legend.getByTestId(id).locator("line").getAttribute("stroke-dasharray");
    expect(await dashes("x-legend-stored")).toBeNull(); // AT: solid
    expect(await dashes("x-legend-connector")).toBe("12 3 3 3");
    await expect(legend.getByTestId("x-legend-connectors")).toBeVisible();
    // Hidden types can be shown again from here.
    await legend.getByTestId("x-legend-stored").getByRole("checkbox").click();
    await expect(legend.getByTestId("x-legend-hidden-type")).toBeVisible();
    expect((await fits()).clipped).toEqual([]);
    await legend.getByTestId("x-legend-hidden-type").getByRole("checkbox").click();
    await expect(legend.getByTestId("x-legend-stored")).toHaveCount(1);
    if (vp.left === "inline") {
      // The inline legend does not cover the graph controls or the inspector.
      const box = await legend.boundingBox(), controls = await page.locator(".react-flow__controls").boundingBox(), insp = await page.locator("[data-testid=x-inspector],[data-testid=x-inspector-rail]").first().boundingBox();
      for (const o of [controls, insp]) expect(o && box && box.x + box.width <= o.x).toBe(true);
    }
  });
}
