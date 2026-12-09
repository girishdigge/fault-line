// S7-03 Relate clarity: the G1 evidence path is explained from the returned graph, products reached through the
// inspected declarations are visible, the site is labelled as a physical establishment, and G4 keeps publication
// dates apart from effective dates. AI mocked; no network. Nothing here creates a graph element.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { done, mockApi, sse, step } from "./mock-api";
import { LIMITATION_KEYS } from "../../shared/panels";
type El = { elementId: string; type?: string; properties: Record<string, unknown> };
const G1 = JSON.parse(readFileSync(new URL("../fixtures/graph-g1.json", import.meta.url), "utf8")) as { nodes: El[]; edges: El[]; paths: (string | null)[][] };
const A = "01JTESTA0000000000000000AA";
const FEN = "794519020";
const BAX = "005083209";
const prov = { tool: "inspect_product_declaration", call: 2, row: 0 };
const v = (setid: string, version: number) => ({ setid, version, published: "2022-02-14", effective: "2022-02-11", labelerDuns: FEN, declarationId: `${setid}@${version}#0`, provenance: prov });
const limitations = LIMITATION_KEYS.map((key) => ({ key, status: "UNKNOWN", evidenceNeeded: `needs ${key}` }));
const panels = {
  subject: {
    establishment: { duns: "059140764", fei: "0001025114", name: "Baxter Healthcare Corporation", address: "Marion, NC", identityBasis: "DECRS by DUNS", eventId: "E-HELENE-2024", impactPeriod: "late September 2024", closureAnnounced: "2024-09-29", snapshotCutoff: "2024-09-25" },
    currentRegistrant: { name: "Baxter Healthcare Corporation", duns: BAX },
    provenance: { call: 0, row: 0 },
  },
  subjectMessage: null,
  parties: [
    { duns: BAX, name: "Baxter Healthcare Corporation", roles: [{ role: "current_registrant", provenance: [] }], labelVersions: 38, productNdcs: 89 },
    { duns: FEN, name: "Fenwal, Inc.", roles: [{ role: "labeler", provenance: [] }], labelVersions: 4, productNdcs: 3 },
  ],
  products: [],
  duplicateProductsDropped: 0,
  inspectedProducts: [
    { ndc: "0942-0641", name: "ACD-A", versions: [v("22805f0d-ba58-41ea-b245-19980abcda22", 6)] },
    { ndc: "0942-9504", name: "Sodium Citrate Blood-Pack Units", versions: [v("ac8971a9-36d0-43c9-9121-ba5e58c28bed", 5)] },
  ],
  versionRows: null,
  exclusionSummary: null,
  labelVersionChanges: null,
  facts: [],
  limitations,
};
const panelEvt = (p: unknown) => ({ event: "panel", payload: { panels: p, incomplete: false } });
async function open(page: Page, p: unknown, graph: { nodes: unknown[]; edges: unknown[]; paths?: unknown[] }, button: RegExp) {
  await mockApi(page, { ids: [A], streams: { [A]: sse(A, [step(0, "resolve_establishment"), panelEvt(p), done]) }, graphs: { [A]: graph } });
  await page.goto("/");
  await page.getByRole("button", { name: button }).click();
  await expect(page.getByTestId("subject")).toBeVisible();
}
test("G1 legend: 4 evidence paths, per-type counts from the payload, explanations, and the summary is unchanged", async ({ page }) => {
  await open(page, panels, G1, /G1/);
  await expect(page.getByTestId("graph-summary")).toHaveText("11 nodes · 13 edges");
  await expect(page.getByTestId("graph-paths")).toContainText("4 evidence paths");
  const rows = await page.getByTestId("legend-row").evaluateAll((els) => els.map((e) => `${e.getAttribute("data-type")}:${(e.textContent ?? "").replace(/\s+/g, " ").trim()}`));
  expect(rows.sort()).toEqual([
    "AT:AT × 4 · declaration → physical establishment (the site)",
    "DECLARES:DECLARES × 4 · label version → manufacturing declaration",
    "LABELED_BY:LABELED_BY × 4 · label version → labeler (the company named on the label)",
    "REGISTERED_BY:REGISTERED_BY × 1 · establishment → current registrant (current registration, not ownership)",
  ]);
  const dir = page.getByTestId("graph-direction");
  await expect(dir).toContainText("stored direction");
  await expect(dir).toContainText("do not all point the same way");
  await expect(dir).toContainText("label version → labeler (arrow drawn pointing left)");
  await expect(dir).toContainText("establishment → current registrant (dashed)");
  await expect(page.getByTestId("graph-legend")).not.toContainText("read left to right");
  const text = (await page.getByTestId("graph-legend").innerText()).toLowerCase();
  expect(text).not.toContain("simulate");
  expect(text).not.toContain("cross-company");
});
test("legend lists only the relationship types that were drawn", async ({ page }) => {
  const ids = new Set(G1.edges.filter((e) => e.type !== "REGISTERED_BY").map((e) => e.elementId));
  await open(page, panels, { ...G1, edges: G1.edges.filter((e) => ids.has(e.elementId)) }, /G1/);
  await expect(page.getByTestId("legend-row")).toHaveCount(3);
  await expect(page.locator("[data-testid=legend-row][data-type=REGISTERED_BY]")).toHaveCount(0);
});
test("graphless result shows no legend", async ({ page }) => {
  await open(page, panels, { nodes: [], edges: [], paths: [] }, /G1/);
  await expect(page.getByTestId("graph-graphless")).toBeVisible();
  await expect(page.getByTestId("graph-legend")).toHaveCount(0);
});
test("the site is labelled a physical establishment, apart from the registrant and the labeler", async ({ page }) => {
  await open(page, panels, G1, /G1/);
  await expect(page.getByTestId("subject-role")).toHaveText("Physical manufacturing establishment (the site)");
  await expect(page.getByTestId("subject-registrant")).toContainText("Current registrant: Baxter Healthcare Corporation");
  await expect(page.getByTestId("party").filter({ hasText: "Fenwal" }).getByTestId("role-chip")).toHaveText(["Labeler"]);
});
test("G1 lists products on the inspected declarations with separate published and effective dates", async ({ page }) => {
  await open(page, panels, G1, /G1/);
  const card = page.getByTestId("inspected-products");
  await expect(card.getByTestId("inspected-product")).toHaveCount(2);
  await expect(card.locator("[data-ndc='0942-0641']")).toContainText("labeler Fenwal, Inc. · published 2022-02-14 · effective 2022-02-11");
  await card.locator("[data-ndc='0942-0641'] button").click();
  await expect(page.getByTestId("inspector").getByTestId("date-published")).toHaveText("2022-02-14");
  await expect(page.getByTestId("inspector").getByTestId("date-effective")).toHaveText("2022-02-11");
});
test("no inspected-products card when none were inspected", async ({ page }) => {
  await open(page, { ...panels, inspectedProducts: [] }, G1, /G1/);
  await expect(page.getByTestId("inspected-products")).toHaveCount(0);
});
test("G4 states that its dates are publication dates and its rows are not dead-end links", async ({ page }) => {
  const rows = [{ setid: "9afdcc3e-0d06-47f4-86ca-40da48b2b02b", asofVersion: 10, asofPublished: "2024-03-15", currentVersion: 12, currentPublished: "2026-05-11", currentLabelerDuns: BAX, currentStillDeclares: false, provenance: { tool: "compare_label_versions", call: 1, row: 0 } }];
  await open(page, { ...panels, inspectedProducts: [], labelVersionChanges: { compared: 42, noLongerDeclaring: 5, rows, note: "the data does not show why" } }, { nodes: [], edges: [], paths: [] }, /G4/);
  const v4 = page.getByTestId("label-version-changes");
  await expect(v4.getByTestId("lvc-dates-note")).toContainText("publication dates");
  await expect(v4.getByTestId("lvc-dates-note")).toContainText("does not use effective dates");
  await expect(v4.getByTestId("lvc-row").getByRole("button")).toHaveCount(0);
  await expect(v4.getByTestId("lvc-row")).toContainText("published 2024-03-15");
});
test("UNKNOWN appears only as the six fixed limitations", async ({ page }) => {
  await open(page, panels, G1, /G1/);
  await expect(page.getByTestId("limitation")).toHaveCount(6);
  const outside = await page.getByTestId("center-pane").evaluate((el) => {
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelector("[data-testid=limitations]")?.remove();
    return clone.textContent ?? "";
  });
  expect(outside).not.toContain("UNKNOWN");
});
