// DS-T1 tokens and cascade layering (DS-R1.1, DS-R3.3; design DS-D§2). Mocked API; no server, no network.
// F-04 reproduction: temporal document rows are `.fl-btn` elements with `h-auto`. While `.fl-btn` was unlayered, its fixed
// height beat the utility and every two-line row overflowed. Screenshots go to test-results/ds-t1/ (ignored test output).
import { expect, test, type Page } from "@playwright/test";
import { DS_TOKENS } from "../design/ds-tokens";
import { readFileSync } from "node:fs";
import { done, mockApi, sse, step } from "./mock-api";

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const ACCENT_RGB = "rgb(45, 212, 191)"; // --accent #2dd4bf
const GUIDED_RING_RGB = "rgb(37, 99, 235)"; // --guided-ring #2563eb (Guided palette, unchanged until DS-T4)

const PRODUCTS = [
  "Heparin Sodium in 0.45% Sodium Chloride Injection",
  "Sodium Chloride 0.9% Injection, USP in Plastic Container",
  "Dextrose 5% in Water",
  "Lactated Ringer's and 5% Dextrose Injection, USP",
  null,
  "Potassium Chloride in Dextrose and Sodium Chloride Injection",
  "Cefazolin for Injection USP and Dextrose Injection USP in Duplex Container",
];
const LABELERS = ["Fresenius Kabi USA, LLC", "Hospira, Inc.", "Baxter Healthcare Corporation", "B. Braun Medical Inc.", null];
const setid = (i: number) => `${i.toString(16).padStart(8, "0")}-2ed7-4dbb-af17-78bf96d10c1f`;
/** 50 rows, as the view requests (temporalDocuments(0, 50)). */
const DOCUMENTS = Array.from({ length: 50 }, (_, i) => ({
  setid: setid(i), versions: 2, labeler: LABELERS[i % LABELERS.length] ?? null, product: PRODUCTS[i % PRODUCTS.length] ?? null, key: `doc-${i}`,
}));
const META = { ms: 4, rows: 2, truncated: false };
function temporal(id: string) {
  const site = (n: number) => ({ key: `site-${n}`, name: `Example manufacturing site ${n}`, duns: String(100000000 + n), productNdcs: 3 });
  return {
    setid: id, documentKey: `doc-${id}`,
    versions: [
      { key: `lv-${id}-1`, version: 1, published: "2022-12-12", effective: "2020-10-29", isCurrent: false, labeler: "Hospira, Inc.", sites: [site(1), site(2)] },
      { key: `lv-${id}-2`, version: 2, published: "2026-06-29", effective: "2025-10-31", isCurrent: true, labeler: "Hospira, Inc.", sites: [site(2)] },
    ],
    changes: { appearedInLater: [], absentFromLater: ["100000001"], unchanged: ["100000002"] },
    caveats: ["Publication and effective dates are separate source fields. Neither is a production date."],
    meta: META, provenance: {},
  };
}
async function mockTemporal(page: Page): Promise<void> {
  await mockApi(page, { ids: [], streams: {} });
  await page.route(/\/api\/explore\/temporal\/documents\?/, (r) => r.fulfill({ json: { documents: DOCUMENTS, offset: 0, meta: META, provenance: {} } }));
  await page.route(/\/api\/explore\/temporal\?/, (r) => r.fulfill({ json: temporal(new URL(r.request().url()).searchParams.get("setid") ?? "") }));
}
async function openTemporal(page: Page): Promise<void> {
  await mockTemporal(page);
  await page.goto("/");
  await page.getByTestId("tab-temporal").click();
  await expect(page.getByTestId("x-doc")).toHaveCount(50);
  await expect(page.getByTestId("x-version")).toHaveCount(2);
}

test("DS-D§2 tokens are live custom properties on :root", async ({ page }) => {
  await mockApi(page, { ids: [], streams: {} });
  await page.goto("/");
  const live = await page.evaluate((names) => {
    const cs = getComputedStyle(document.documentElement);
    return Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()]));
  }, Object.keys(DS_TOKENS));
  expect(live).toEqual(DS_TOKENS);
});

for (const vp of VIEWPORTS) {
  test(`F-04 ${vp.width}x${vp.height}: every temporal document row holds its two lines without overflow`, async ({ page }) => {
    await page.setViewportSize(vp);
    await openTemporal(page);
    const list = page.getByRole("complementary", { name: "Label documents with more than one stored version" });
    await list.screenshot({ path: `test-results/ds-t1/temporal-list-${vp.width}x${vp.height}.png` });
    const rows = await page.getByTestId("x-doc").evaluateAll((els) => els.map((el) => ({ scroll: el.scrollHeight, client: el.clientHeight })));
    expect(rows).toHaveLength(50);
    const overflowing = rows.filter((r) => r.scroll > r.client);
    expect(overflowing, "rows with scrollHeight > clientHeight").toEqual([]);
  });
}

test("a utility on a component element overrides the component default; elsewhere the default stays", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTemporal(page);
  // The document row carries `fl-btn h-auto py-1.5 items-start`: the utilities must win over `.fl-btn`.
  const row = await page.getByTestId("x-doc").first().evaluate((el) => {
    const cs = getComputedStyle(el);
    return { height: cs.height, paddingTop: cs.paddingTop, paddingLeft: cs.paddingLeft, alignItems: cs.alignItems };
  });
  expect(row.height).not.toBe("28px");
  expect(row.paddingTop).toBe("6px"); // py-1.5
  expect(row.paddingLeft).toBe("8.8px"); // .fl-btn horizontal padding (.55rem), not overridden
  expect(["flex-start", "flow-start"]).toContain(row.alignItems); // items-start (Chrome 159 serialises flex-start as flow-start)
  // A plain `.fl-btn` keeps the component height.
  const plain = await page.getByRole("button", { name: "Open version in graph" }).first().evaluate((el) => getComputedStyle(el).height);
  expect(plain).toBe("28px");
  // The explorer search input carries `fl-input pl-7`: the utility sets the left padding without a compound override rule.
  await page.getByTestId("tab-explorer").click();
  const search = await page.getByTestId("x-search").evaluate((el) => {
    const cs = getComputedStyle(el);
    return { paddingLeft: cs.paddingLeft, paddingRight: cs.paddingRight, height: cs.height };
  });
  expect(search).toEqual({ paddingLeft: "28px", paddingRight: "8px", height: "32px" });
});

test("focus rings: accent inside the explorer workspace, Guided ring elsewhere", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { ids: [], streams: {} });
  await page.goto("/");
  const ring = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const cs = getComputedStyle(el);
    return { testid: el.dataset["testid"] ?? el.textContent?.trim() ?? "", style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor, offset: cs.outlineOffset };
  });
  // Header tabs sit outside `.fl-dark`: the global focus rule applies.
  await page.getByTestId("tab-guided").focus();
  await page.keyboard.press("Tab");
  expect(await ring()).toEqual({ testid: "tab-explorer", style: "solid", width: "2px", color: GUIDED_RING_RGB, offset: "2px" });
  // Explorer workspace: `.fl-dark *:focus-visible` (components layer) beats the global rule (base layer).
  await page.keyboard.press("Enter");
  await page.getByTestId("x-search").focus();
  await page.keyboard.press("Tab");
  expect(await ring()).toEqual({ testid: "Radial", style: "solid", width: "2px", color: ACCENT_RGB, offset: "1px" });
});

// DS-T1(f): the Guided view keeps its palette and its graph markers. AI mocked; fixture graph G1 (11 nodes, 13 edges).
const GUIDED_PALETTE = {
  "--guided-background": "#ffffff", "--guided-foreground": "#0f172a", "--guided-muted": "#f1f5f9", "--guided-muted-foreground": "#475569",
  "--guided-border": "#cbd5e1", "--guided-primary": "#1e293b", "--guided-primary-foreground": "#f8fafc", "--guided-destructive": "#b91c1c",
  "--guided-ring": "#2563eb",
};
test("Guided palette values are unchanged", async ({ page }) => {
  await mockApi(page, { ids: [], streams: {} });
  await page.goto("/");
  const live = await page.evaluate((names) => {
    const cs = getComputedStyle(document.documentElement);
    return Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim().toLowerCase()]));
  }, Object.keys(GUIDED_PALETTE));
  expect(live).toEqual(GUIDED_PALETTE);
});

test("Guided graph renders, and its React Flow markers resolve to the unchanged ACCENT and MUTED colours", async ({ page }) => {
  const G1 = JSON.parse(readFileSync(new URL("../fixtures/graph-g1.json", import.meta.url), "utf8")) as unknown;
  const id = "01JTESTA0000000000000000AA";
  await mockApi(page, { ids: [id], streams: { [id]: sse(id, [step(0, "resolve_establishment"), done]) }, graphs: { [id]: G1 as never } });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("graph-node").first()).toBeVisible();
  await expect(page.getByTestId("graph-summary")).toHaveText("11 nodes · 13 edges");
  const result = await page.evaluate(() => {
    const paths = [...document.querySelectorAll("path.react-flow__edge-path")] as SVGPathElement[];
    const fills = new Set<string>();
    const missing: string[] = [];
    for (const p of paths) {
      const m = /^url\(["']?#(.+?)["']?\)$/.exec(p.getAttribute("marker-end") ?? "");
      const marker = m ? [...document.querySelectorAll("marker")].find((x) => x.id === m[1]) ?? null : null;
      const shape = marker?.querySelector("polyline, path");
      if (!shape) { missing.push(p.getAttribute("marker-end") ?? "none"); continue; }
      const cs = getComputedStyle(shape);
      fills.add(cs.stroke !== "none" && cs.stroke !== "" ? cs.stroke : cs.fill);
    }
    return { edges: paths.length, missing, colours: [...fills].sort() };
  });
  expect(result.edges).toBe(13);
  expect(result.missing).toEqual([]);
  expect(result.colours.every((c) => c === "rgb(15, 118, 110)" || c === "rgb(148, 163, 184)"), JSON.stringify(result.colours)).toBe(true);
  expect(result.colours).toContain("rgb(148, 163, 184)");
});
