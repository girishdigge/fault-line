// DS-T4 Guided re-theme (DS-R1.2, V2-R1.1, V2-R1.8). Mocked API. Visual only: markers, wording and figures are asserted
// elsewhere by the existing Guided specs; this spec checks the theme itself by computed-style sampling.
// Screenshots of G1-G4 go to test-results/ds-t4/<phase>-G<n>.png; set DS_T4_PHASE=before to capture the pre-change state.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { done, mockApi, sse, step } from "./mock-api";
const PHASE = process.env["DS_T4_PHASE"] ?? "after";
const G1 = JSON.parse(readFileSync(new URL("../fixtures/graph-g1.json", import.meta.url), "utf8")) as { nodes: unknown[]; edges: unknown[]; paths: unknown[] };
const IDS = ["01JTESTA0000000000000000A1", "01JTESTA0000000000000000A2", "01JTESTA0000000000000000A3", "01JTESTA0000000000000000A4"];
async function open(page: Page, n: number) {
  const streams = Object.fromEntries(IDS.map((id) => [id, sse(id, [step(0, "resolve_establishment"), done])]));
  await mockApi(page, { ids: [IDS[n - 1] as string], streams, graphs: n === 1 ? { [IDS[0] as string]: G1 as never } : {} });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`G${n}`) }).click();
  await expect(page.getByTestId("run-state")).toBeVisible();
  if (n === 1) await expect(page.getByTestId("graph-node").first()).toBeVisible();
  else await expect(page.getByTestId("graph-graphless")).toBeVisible();
}
for (const n of [1, 2, 3, 4]) {
  test(`G${n}: screenshot (${PHASE})`, async ({ page }) => {
    await open(page, n);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/ds-t4/${PHASE}-G${n}.png` });
  });
}
test("G1 keeps 11 nodes, 13 edges and 4 paths", async ({ page }) => {
  await open(page, 1);
  await expect(page.getByTestId("graph-summary")).toHaveText("11 nodes · 13 edges");
  await expect(page.getByTestId("graph-paths")).toContainText("4 evidence paths");
});
test("Guided panes use the dark tokens, and no Guided surface sits below its contrast threshold", async ({ page }) => {
  await open(page, 1);
  await page.getByTestId("graph-node").first().click(); // selected-node styling is sampled too
  const r = await page.evaluate(() => {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
    const rgba = (c: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = "#000"; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0] as number, d[1] as number, d[2] as number, (d[3] as number) / 255];
    };
    const lum = (c: number[]) => { const f = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0] as number) + 0.7152 * f(c[1] as number) + 0.0722 * f(c[2] as number); };
    const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const over = (top: number[], below: number[]) => { const a = top[3] as number; return [0, 1, 2].map((i) => (top[i] as number) * a + (below[i] as number) * (1 - a)).concat([1]); };
    const backdrop = (el: Element): number[] => {
      const chain: Element[] = []; for (let e: Element | null = el; e; e = e.parentElement) chain.push(e);
      let acc = [255, 255, 255, 1];
      for (const e of chain.reverse()) acc = over(rgba(getComputedStyle(e).backgroundColor), acc);
      return acc;
    };
    const panes = ["left-pane", "center-pane", "right-pane"].map((t) => document.querySelector(`[data-testid="${t}"]`) as HTMLElement);
    const paneBg = panes.map((p) => getComputedStyle(p).backgroundColor);
    const failures: string[] = []; let sampled = 0;
    for (const pane of panes) for (const el of pane.querySelectorAll("*")) {
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && (c.textContent ?? "").trim() !== "");
      if (!own || (el as HTMLButtonElement).disabled || el.closest(":disabled")) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const op = Number(cs.opacity); if (op < 1 && el.closest("[data-lit='false']")) continue; // dimmed by design (unselected path)
      const bg = backdrop(el); const fg = over(rgba(cs.color), bg);
      const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5; const got = ratio(fg, bg); sampled++;
      if (got < need) failures.push(`${el.tagName}.${el.getAttribute("data-testid") ?? ""} "${(el.textContent ?? "").slice(0, 24)}" ${got.toFixed(2)} < ${need}`);
    }
    const surface0 = rgba(getComputedStyle(document.documentElement).getPropertyValue("--surface-0").trim());
    const edge = rgba(getComputedStyle(document.documentElement).getPropertyValue("--guided-graph-muted").trim());
    const node = document.querySelector('[data-testid="graph-node"][data-selected="false"]') as HTMLElement;
    const nodeBorder = rgba(getComputedStyle(node).borderTopColor);
    return { paneBg, sampled, failures, edge: ratio(edge, surface0), nodeBorder: ratio(nodeBorder, backdrop(node.parentElement as Element)) };
  });
  expect(r.paneBg).toEqual(["rgb(11, 17, 24)", "rgb(11, 17, 24)", "rgb(11, 17, 24)"]);
  expect(r.sampled).toBeGreaterThan(20);
  expect(r.failures).toEqual([]);
  expect(r.edge).toBeGreaterThanOrEqual(3);
  expect(r.nodeBorder).toBeGreaterThanOrEqual(3);
});
