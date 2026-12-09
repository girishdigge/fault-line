// T9.1 graph from registry elements: U-18..U-23 plus the REGISTERED_BY inspector note. Requirements 10.1-10.4.
// The graph payload is tests/fixtures/graph-g1.json, the live G1 graph from the real store (asserted equal by
// tests/backend/graph.test.ts). AI mocked; no network.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { done, mockApi, sse, step } from "./mock-api";
type El = { elementId: string; type?: string; labels?: string[]; startElementId?: string; endElementId?: string; properties: Record<string, unknown> };
const G1 = JSON.parse(readFileSync(new URL("../fixtures/graph-g1.json", import.meta.url), "utf8")) as { nodes: El[]; edges: El[]; paths: (string | null)[][] };
const A = "01JTESTA0000000000000000AA";
const byDuns = (duns: string) => G1.nodes.find((n) => n.properties["duns_s"] === duns && n.labels?.[0] === "Organization")?.elementId ?? "";
const FENWAL = byDuns("794519020");
const BAXTER = byDuns("005083209");
const LV = G1.nodes.find((n) => n.properties["lvid"] === "22805f0d-ba58-41ea-b245-19980abcda22@6")?.elementId ?? "";
const REG_EDGE = G1.edges.find((e) => e.type === "REGISTERED_BY")?.elementId ?? "";
async function open(page: Page, graph: { nodes: unknown[]; edges: unknown[]; paths?: unknown[] } = G1, extra: { event: string; payload: Record<string, unknown> }[] = []) {
  await mockApi(page, { ids: [A], streams: { [A]: sse(A, [step(0, "resolve_establishment"), ...extra, done]) }, graphs: { [A]: graph } });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("graph-node").first()).toBeVisible();
}
const nodeSel = (id: string) => `[data-testid=graph-node][data-element-id="${id}"]`;
const edgeSel = (id: string) => `[data-testid=edge-label][data-element-id="${id}"]`;
test("draws exactly the 11 registry nodes and 13 registry relationships (G1, S6R6)", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("graph-summary")).toHaveText("11 nodes · 13 edges");
  const nodeIds = await page.getByTestId("graph-node").evaluateAll((els) => els.map((e) => e.getAttribute("data-element-id")));
  const edgeIds = await page.getByTestId("edge-label").evaluateAll((els) => els.map((e) => e.getAttribute("data-element-id")));
  expect(nodeIds.sort()).toEqual(G1.nodes.map((n) => n.elementId).sort());
  expect(edgeIds.sort()).toEqual(G1.edges.map((e) => e.elementId).sort());
  const types = await page.getByTestId("edge-label").evaluateAll((els) => els.map((e) => e.getAttribute("data-type")));
  expect(types.sort()).toEqual([...Array(4).fill("AT"), ...Array(4).fill("DECLARES"), ...Array(4).fill("LABELED_BY"), "REGISTERED_BY"]);
});
test("a model-supplied edge or id is not drawn, and there is no Fenwal–Baxter edge", async ({ page }) => {
  const forged = { kind: "relationship", elementId: "model:OWNED_BY", type: "OWNED_BY", startElementId: FENWAL, endElementId: "model:baxter-parent", properties: {} };
  const finding = { event: "finding", payload: { narrativeState: "COMPLETED", incomplete: false, finding: { validated: { ids: [forged.elementId] } } } };
  await open(page, { ...G1, edges: [...G1.edges, forged], paths: [...G1.paths, [FENWAL, "model:OWNED_BY", "model:baxter-parent"]] }, [finding]);
  await expect(page.getByTestId("edge-label")).toHaveCount(13);
  await expect(page.locator('[data-element-id^="model:"]')).toHaveCount(0);
  const pairs = await page.getByTestId("edge-label").evaluateAll((els) => els.map((e) => [e.getAttribute("data-start"), e.getAttribute("data-end")].sort().join("|")));
  expect(pairs).not.toContain([FENWAL, BAXTER].sort().join("|"));
});
test("U-18/U-19: every arrow runs from startElementId to endElementId, leaving the side that faces its end node", async ({ page }) => {
  await open(page);
  for (const e of G1.edges) {
    await expect(page.locator(edgeSel(e.elementId))).toHaveAttribute("data-start", e.startElementId ?? "");
    await expect(page.locator(edgeSel(e.elementId))).toHaveAttribute("data-end", e.endElementId ?? "");
  }
  const geo = await page.evaluate((edges) => {
    const rect = (id: string) => document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)!.getBoundingClientRect();
    return edges.map((e) => {
      const g = document.querySelector(`[data-testid="rf__edge-${CSS.escape(e.id)}"]`)!;
      const path = g.querySelector("path.react-flow__edge-path") as SVGPathElement;
      const m = path.getScreenCTM()!;
      const at = (l: number) => {
        const p = new DOMPoint(path.getPointAtLength(l).x, path.getPointAtLength(l).y).matrixTransform(m);
        return { x: p.x, y: p.y };
      };
      const s = rect(e.start);
      const t = rect(e.end);
      return { id: e.id, p0: at(0), p1: at(path.getTotalLength()), s: { l: s.left, r: s.right, cx: s.left + s.width / 2 }, t: { l: t.left, r: t.right, cx: t.left + t.width / 2 }, marker: path.getAttribute("marker-end"), markerStart: path.getAttribute("marker-start") };
    });
  }, G1.edges.map((e) => ({ id: e.elementId, start: e.startElementId ?? "", end: e.endElementId ?? "" })));
  for (const g of geo) {
    expect(g.marker, g.id).toMatch(/url\(/);
    expect(g.markerStart, g.id).toBeNull();
    const towardsLeft = g.t.cx < g.s.cx;
    // The path starts on the start node's facing side and ends on the end node's facing side (arrowhead at the end).
    expect(Math.abs(g.p0.x - (towardsLeft ? g.s.l : g.s.r)), g.id).toBeLessThan(6);
    expect(Math.abs(g.p1.x - (towardsLeft ? g.t.r : g.t.l)), g.id).toBeLessThan(12);
  }
  // LABELED_BY points into the labeler from the right; REGISTERED_BY points into the registrant from the left.
  const lab = geo.find((g) => G1.edges.find((e) => e.elementId === g.id)?.type === "LABELED_BY")!;
  expect(lab.t.cx).toBeLessThan(lab.s.cx);
  const reg = geo.find((g) => g.id === REG_EDGE)!;
  expect(reg.t.cx).toBeGreaterThan(reg.s.cx);
});
for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });
    test("U-20/U-21/U-22: all nodes and labels inside the pane after fit view; no node or label overlap", async ({ page }) => {
      await open(page);
      await page.waitForTimeout(300);
      const box = await page.evaluate(() => {
        const r = (e: Element) => {
          const b = e.getBoundingClientRect();
          return { l: b.left, t: b.top, r: b.right, b: b.bottom };
        };
        return {
          pane: r(document.querySelector("[data-testid=graph]")!),
          nodes: [...document.querySelectorAll("[data-testid=graph-node]")].map(r),
          labels: [...document.querySelectorAll("[data-testid=edge-label]")].map((e) => ({ type: e.getAttribute("data-type"), ...r(e) })),
        };
      });
      type B = { l: number; t: number; r: number; b: number };
      const inside = (x: B) => x.l >= box.pane.l && x.r <= box.pane.r && x.t >= box.pane.t && x.b <= box.pane.b;
      const hit = (a: B, b: B) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      expect(box.nodes).toHaveLength(11);
      expect(box.labels).toHaveLength(13);
      for (const n of box.nodes) expect(inside(n)).toBe(true);
      for (const l of box.labels) expect(inside(l), l.type ?? "").toBe(true);
      for (let i = 0; i < box.nodes.length; i++) for (let j = i + 1; j < box.nodes.length; j++) expect(hit(box.nodes[i]!, box.nodes[j]!)).toBe(false);
      for (const l of box.labels) for (const n of box.nodes) expect(hit(l, n), `${l.type} over a node`).toBe(false);
      await expect(page.locator(edgeSel(REG_EDGE))).toBeVisible();
    });
  });
}
test("U-23: Fenwal lights 4 paths; a label version lights 1 path (6 of 11 dimmed); the registrant lights only REGISTERED_BY", async ({ page }) => {
  await open(page);
  const lit = (kind: "graph-node" | "edge-label") => page.locator(`[data-testid=${kind}][data-lit=true]`);
  await page.locator(nodeSel(FENWAL)).click();
  await expect(lit("graph-node")).toHaveCount(11);
  await expect(lit("edge-label")).toHaveCount(13);
  await expect(page.locator(`[data-testid=graph-node][data-role=LabelVersion][data-lit=true]`)).toHaveCount(4);
  await page.locator(nodeSel(LV)).click();
  await expect(lit("graph-node")).toHaveCount(5);
  await expect(page.locator("[data-testid=graph-node][data-lit=false]")).toHaveCount(6);
  await expect(page.locator(nodeSel(LV))).toHaveAttribute("data-selected", "true");
  await page.locator(nodeSel(BAXTER)).click();
  const litTypes = await lit("edge-label").evaluateAll((els) => els.map((e) => e.getAttribute("data-type")));
  expect(litTypes).toEqual(["REGISTERED_BY"]);
});
test("node and edge clicks open the inspector; REGISTERED_BY is labelled 'current registration, not ownership'", async ({ page }) => {
  await open(page);
  const inspector = page.getByTestId("inspector");
  await page.locator(edgeSel(REG_EDGE)).click();
  await expect(inspector.getByTestId("edge-type")).toHaveText("REGISTERED_BY");
  await expect(inspector.getByTestId("edge-direction")).toHaveText(/Establishment: .*DUNS 059140764 → Current registrant: Baxter Healthcare Corporation$/);
  await expect(inspector).toContainText("DECRS 2026-12-04");
  await expect(inspector.getByTestId("semantics-note")).toHaveText("current registration, not ownership");
  await page.locator(nodeSel(LV)).click();
  await expect(inspector).toContainText("Inspector · Label version");
  await expect(inspector.getByTestId("date-published")).toHaveText("2022-02-14");
  await expect(inspector.getByTestId("date-effective")).toHaveText("2022-02-11");
  await expect(page.locator("body")).not.toContainText("stored_date");
  await page.locator(nodeSel(FENWAL)).click();
  await expect(inspector).toContainText("Fenwal, Inc.");
  await expect(inspector.getByTestId("semantics-note")).toHaveCount(0);
});
