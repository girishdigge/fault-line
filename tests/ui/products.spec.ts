// T8.1 product table and version rows: REG-B07-a UI, U-17, 38 never labelled as products. Requirements 7.1-7.4, 7.6.
// AI mocked; no network.
import { expect, test, type Page } from "@playwright/test";
import { mockApi, sse } from "./mock-api";
import { LIMITATION_KEYS } from "../../shared/panels";

const A = "01JTESTA0000000000000000AA";
const MIXED = "0338-0047";
const MULTI = "0942-0641";
const SET_X = "05dee566-0000-4000-8000-000000000001";
const SET_Y = "886f889b-0000-4000-8000-000000000002";

const ndcOf = (i: number) => `0${100 + i}-${1000 + i}`;
type State = "NO_OTHER_DECLARED_SITE" | "OTHER_DECLARED_SITE" | "MIXED_ACROSS_VERSIONS";
type Klass = "SAME_AS_SITE_REGISTRANT" | "DIFFERENT_CURRENT_REGISTRANT" | "NO_CURRENT_REGISTRANT";

const version = (setid: string, v: number) => ({ setid, version: v, published: "2024-05-01", effective: "2024-06-01", labelerDuns: "005083209", declarationId: null, provenance: { tool: "inspect_product_declaration", call: 2, row: 0 } });
const products = Array.from({ length: 92 }, (_, i) => {
  let ndc = ndcOf(i);
  let state: State = i < 35 ? "NO_OTHER_DECLARED_SITE" : "OTHER_DECLARED_SITE";
  let registrantClass: Klass = i < 47 ? "SAME_AS_SITE_REGISTRANT" : i < 56 ? "DIFFERENT_CURRENT_REGISTRANT" : "NO_CURRENT_REGISTRANT";
  let versions = [version(`aaaaaaa${i % 10}-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`, 1)];
  if (i === 40) {
    ndc = MIXED;
    state = "MIXED_ACROSS_VERSIONS";
    registrantClass = "SAME_AS_SITE_REGISTRANT";
    versions = [version(SET_X, 10), version(SET_Y, 10)];
  }
  if (i === 41) {
    ndc = MULTI;
    versions = [version("0942aaaa-0000-4000-8000-000000000001", 3), version("0942bbbb-0000-4000-8000-000000000002", 4)];
  }
  return { ndc, state, registrantClass, provenance: { tool: "analyze_site_exclusion", call: 1, row: i < 35 ? 1 : 0, field: "members", element: i }, name: null, versions };
});
const prov = { tool: "analyze_site_exclusion", call: 1, row: 4 };
const versionRows = {
  totalRows: 95,
  noAlternativeRows: 38,
  noAlternativeDistinctProducts: 36,
  aggregates: [
    { registrantClass: "SAME_AS_SITE_REGISTRANT", rows: 48, distinctProducts: 40, provenance: prov },
    { registrantClass: "DIFFERENT_CURRENT_REGISTRANT", rows: 9, distinctProducts: 9, provenance: { ...prov, row: 5 } },
  ],
};
const panels = {
  subject: { establishment: { duns: "059140764", fei: "0001025114", name: "North Cove", address: null, identityBasis: null, eventId: null, impactPeriod: null, closureAnnounced: null, snapshotCutoff: null }, currentRegistrant: null, provenance: { call: 0, row: 0 } },
  subjectMessage: null,
  parties: [],
  products,
  duplicateProductsDropped: 0,
  inspectedProducts: [],
  versionRows,
  exclusionSummary: { total: 92, noOther: 35, other: 56, mixed: 1, withAlternative: 57, registrantSame: 48, registrantDifferent: 9, basis: "manufacture" },
  labelVersionChanges: null,
  facts: [],
  limitations: LIMITATION_KEYS.map((key) => ({ key, status: "UNKNOWN", evidenceNeeded: `needs ${key}` })),
};

const panelEvt = { event: "panel", payload: { panels, incomplete: true } };
const incompleteState = [
  { event: "finding", payload: { narrativeState: "NARRATIVE_INCOMPLETE", incomplete: true, finding: null, summary: null } },
  { event: "state", payload: { state: "NARRATIVE_INCOMPLETE", reason: "OUTER_STATUS_NOT_COMPLETED" } },
  { event: "done", payload: { state: "NARRATIVE_INCOMPLETE", reason: "OUTER_STATUS_NOT_COMPLETED", trace: {} } },
];

async function run(page: Page, events: { event: string; payload: Record<string, unknown> }[]) {
  await mockApi(page, { ids: [A], streams: { [A]: sse(A, events) } });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("product-table")).toBeVisible();
}

/** Scrolls the virtual list to the end, collecting every NDC that was ever rendered. */
async function collectNdcs(page: Page): Promise<string[]> {
  return page.getByTestId("product-scroller").evaluate(async (el) => {
    const seen = new Set<string>();
    const grab = () => el.querySelectorAll("[data-testid=product-row]").forEach((r) => seen.add((r as HTMLElement).dataset["ndc"] ?? ""));
    for (let top = 0; top <= el.scrollHeight; top += 100) {
      el.scrollTop = top;
      await new Promise((r) => setTimeout(r, 30));
      grab();
    }
    return [...seen];
  });
}

test("REG-B07-a: all 92 products render while the narrative is incomplete, virtualised, with provenance", async ({ page }) => {
  await run(page, [panelEvt, ...incompleteState]);
  await expect(page.getByTestId("state-banner")).toContainText("Narrative incomplete");
  await expect(page.getByTestId("product-table")).toHaveAttribute("data-total", "92");
  await expect(page.getByTestId("product-count")).toHaveText("Showing 92 of 92 products");
  expect(await page.getByTestId("product-row").count()).toBeLessThan(40); // windowed, not 92 DOM rows
  const seen = await collectNdcs(page);
  expect(new Set(seen).size).toBe(92);
  expect(seen).toContain(MIXED);
  await page.getByTestId("product-scroller").evaluate((el) => (el.scrollTop = 0));
  await page.locator(`[data-testid=product-row][data-ndc="${ndcOf(0)}"]`).click();
  await expect(page.getByTestId("detail-provenance")).toHaveText("analyze_site_exclusion · call 1 · row 1 · members[0]");
  await expect(page.getByTestId("product-name").first()).toHaveText("name not loaded");
  expect(await page.evaluate(() => (window as unknown as { __faultLine: { state(): { selection: unknown } } }).__faultLine.state().selection)).toEqual({ kind: "product", ndc: ndcOf(0) });
});

test("state and registrant-class filters narrow the table", async ({ page }) => {
  await run(page, [panelEvt, ...incompleteState]);
  await page.getByLabel("State filter").selectOption("NO_OTHER_DECLARED_SITE");
  await expect(page.getByTestId("product-count")).toHaveText("Showing 35 of 92 products");
  await page.getByLabel("State filter").selectOption("ALL");
  await page.getByLabel("Registrant class filter").selectOption("DIFFERENT_CURRENT_REGISTRANT");
  await expect(page.getByTestId("product-count")).toHaveText("Showing 9 of 92 products");
});

test("version rows are separate aggregates; 38 is never labelled as products", async ({ page }) => {
  await run(page, [panelEvt, ...incompleteState]);
  const vr = page.getByTestId("version-rows");
  await expect(vr.getByTestId("vr-total")).toHaveText("95");
  await expect(vr.getByTestId("vr-no-alt-rows")).toHaveText("38");
  await expect(vr.getByTestId("vr-no-alt-distinct")).toHaveText("36");
  await expect(vr).toContainText("48 / 40");
  // The label that sits with 38 names version rows, never products; products are counted only as 92 / 36 distinct.
  const label = await vr.getByTestId("vr-no-alt-rows").evaluate((dd) => dd.previousElementSibling?.textContent ?? "");
  expect(label).toBe("No-alternative version rows");
  await expect(page.getByTestId("product-count")).toHaveText("Showing 92 of 92 products");
  await expect(page.getByTestId("exclusion-summary")).not.toContainText("38");
});

test("U-17: 0338-0047 is mixed across versions, with both versions, counted among the 57", async ({ page }) => {
  await run(page, [panelEvt, ...incompleteState]);
  await page.getByTestId("product-scroller").evaluate((el) => (el.scrollTop = 40 * 32 - 64));
  const row = page.locator(`[data-testid=product-row][data-ndc="${MIXED}"]`);
  await expect(row).toHaveAttribute("data-state", "MIXED_ACROSS_VERSIONS");
  await expect(row.getByTestId("product-state")).toContainText("Mixed across versions");
  await expect(row.getByTestId("mixed-badge")).toBeVisible();
  await row.click();
  await expect(page.getByTestId("detail-version")).toHaveCount(2);
  await expect(page.getByTestId("detail-versions")).toContainText(`${SET_X}@10`);
  await expect(page.getByTestId("detail-versions")).toContainText(`${SET_Y}@10`);
  await expect(page.getByTestId("detail-versions")).toContainText("published 2024-05-01 · effective 2024-06-01");
  await expect(page.getByTestId("mixed-note")).toContainText("Counted among the products with an alternative declared site");
  await expect(page.getByTestId("ex-With an alternative declared site")).toHaveText("57");
});

test("a product with several label versions appears once, with its versions as children", async ({ page }) => {
  await run(page, [panelEvt, ...incompleteState]);
  await page.getByTestId("product-scroller").evaluate((el) => (el.scrollTop = 41 * 32 - 64));
  await expect(page.locator(`[data-testid=product-row][data-ndc="${MULTI}"]`)).toHaveCount(1);
  await page.locator(`[data-testid=product-row][data-ndc="${MULTI}"]`).click();
  await expect(page.getByTestId("detail-version")).toHaveCount(2);
});

test("valid highlights are marked; dropped ones show their reason", async ({ page }) => {
  const finding = {
    narrativeState: "COMPLETED",
    incomplete: false,
    finding: {
      validated: {
        headline: "H",
        claims: [],
        highlights: { valid: [{ ndc: ndcOf(2) }], dropped: [{ ndc: "9999-9999", reason: "NDC is not a members element of a product-grain row" }] },
      },
      guarded: { claims: [] },
      summary: "S",
      caveats: [],
    },
  };
  await run(page, [{ event: "panel", payload: { panels, incomplete: false } }, { event: "finding", payload: finding }, { event: "state", payload: { state: "COMPLETED", reason: null } }, { event: "done", payload: { state: "COMPLETED", reason: null, trace: {} } }]);
  await expect(page.locator(`[data-testid=product-row][data-ndc="${ndcOf(2)}"]`)).toHaveAttribute("data-highlighted", "true");
  await expect(page.locator(`[data-testid=product-row][data-ndc="${ndcOf(3)}"]`)).toHaveAttribute("data-highlighted", "false");
  await expect(page.getByTestId("dropped-highlights")).toContainText("9999-9999 dropped: NDC is not a members element");
});

test("Load names calls the deterministic names route and shows only returned product names", async ({ page }) => {
  const calls: string[] = [];
  await page.route(/\/api\/investigations\/[^/]+\/products\/[^/]+\/names$/, (r) => {
    const ndc = /products\/([^/]+)\/names/.exec(r.request().url())?.[1] ?? "";
    calls.push(ndc);
    if (ndc === ndcOf(1)) return r.fulfill({ json: { id: A, ndc, call: 9, rows: [{ product: null }], totalRows: 1 } });
    return r.fulfill({ json: { id: A, ndc, call: 9, rows: [{ product: `Product ${ndc}` }], totalRows: 1 } });
  });
  await run(page, [{ event: "panel", payload: { panels, incomplete: false } }, { event: "state", payload: { state: "COMPLETED", reason: null } }, { event: "done", payload: { state: "COMPLETED", reason: null, trace: {} } }]);
  await page.getByLabel("State filter").selectOption("MIXED_ACROSS_VERSIONS");
  await page.getByRole("button", { name: "Load names" }).click();
  await expect(page.getByTestId("product-name").first()).toHaveText(`Product ${MIXED}`);
  expect(calls).toEqual([MIXED]);
  await page.getByLabel("State filter").selectOption("ALL");
  await page.locator(`[data-testid=product-row][data-ndc="${ndcOf(1)}"]`).waitFor();
  await page.getByRole("button", { name: "Load names" }).click();
  await expect(page.getByTestId("names-failed")).toHaveText("1 names could not be loaded");
  await expect(page.locator(`[data-testid=product-row][data-ndc="${ndcOf(1)}"]`).getByTestId("product-name")).toHaveText("name not loaded");
  expect(calls.length).toBe(92); // MIXED once, then every other product once
});
