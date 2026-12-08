// T8.2 inspector: properties, provenance, semantics notes, separate dates, snapshot badge, G4 changes, U-24.
// AI mocked; no network. Requirements 1.4, 9.4, 9.5.
import { expect, test, type Page } from "@playwright/test";
import { mockApi, sse } from "./mock-api";
import { LIMITATION_KEYS } from "../../shared/panels";
const A = "01JTESTA0000000000000000AA";
const SET = "05dee566-0000-4000-8000-000000000001";
const DECL = "decl-0001";
const BAXTER = "005083209";
const ver = { setid: SET, version: 10, published: "2024-05-01", effective: "2024-06-15", labelerDuns: BAXTER, declarationId: DECL, provenance: { tool: "inspect_product_declaration", call: 2, row: 3 } };
const products = [
  { ndc: "0338-0047", state: "MIXED_ACROSS_VERSIONS", registrantClass: "DIFFERENT_CURRENT_REGISTRANT", provenance: { tool: "analyze_site_exclusion", call: 1, row: 0, field: "members", element: 0 }, name: null, versions: [ver] },
];
const provRole = (field: string) => [{ tool: "inspect_site_exclusion", call: 1, row: 2, field, element: null }];
const changeRows = Array.from({ length: 5 }, (_, i) => ({ setid: `0000000${i}-0000-4000-8000-000000000000`, asofVersion: 3, asofPublished: "2024-04-01", currentVersion: null, currentPublished: null, currentLabelerDuns: null, currentStillDeclares: false, provenance: { tool: "compare_label_versions", call: 4, row: i } }));
const panels = {
  subject: { establishment: { duns: "059140764", fei: "0001025114", name: "North Cove", address: null, identityBasis: null, eventId: null, impactPeriod: null, closureAnnounced: null, snapshotCutoff: null }, currentRegistrant: null, provenance: { call: 0, row: 0 } },
  subjectMessage: null,
  parties: [{ duns: BAXTER, name: "Baxter", roles: [{ role: "labeler", provenance: provRole("labeler_duns") }, { role: "current_registrant", provenance: provRole("registrant_duns") }], labelVersions: 12, productNdcs: 5 }],
  products,
  duplicateProductsDropped: 0,
  inspectedProducts: [],
  versionRows: null,
  exclusionSummary: null,
  labelVersionChanges: { compared: 42, noLongerDeclaring: 5, rows: changeRows, note: "the data does not show why" },
  facts: [],
  limitations: LIMITATION_KEYS.map((key) => ({ key, status: "UNKNOWN", evidenceNeeded: `needs ${key}` })),
};
const events = [
  { event: "panel", payload: { panels, incomplete: false } },
  { event: "state", payload: { state: "COMPLETED", reason: null } },
  { event: "done", payload: { state: "COMPLETED", reason: null, trace: {} } },
];
async function run(page: Page) {
  await mockApi(page, { ids: [A], streams: { [A]: sse(A, events) } });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("product-table")).toBeVisible();
}
const inspector = (page: Page) => page.getByTestId("inspector");
test("snapshot badge defaults to asof_2024_09_25, with an empty state before selection", async ({ page }) => {
  await run(page);
  await expect(inspector(page).getByTestId("snapshot-badge")).toHaveText("Snapshot asof_2024_09_25");
  await expect(inspector(page).getByTestId("inspector-empty")).toBeVisible();
});
test("U-24: label version shows published and effective separately, provenance and no stored_date", async ({ page }) => {
  await run(page);
  await page.locator("[data-testid=product-row][data-ndc='0338-0047']").click();
  await expect(inspector(page)).toContainText("Product");
  await expect(inspector(page).getByTestId("inspector-provenance")).toHaveText("analyze_site_exclusion · call 1 · row 0 · members[0]");
  await expect(inspector(page)).toContainText(SEMANTICS.alt);
  await inspector(page).getByTestId("open-version").click();
  await expect(inspector(page).getByTestId("date-published")).toHaveText("2024-05-01");
  await expect(inspector(page).getByTestId("date-effective")).toHaveText("2024-06-15");
  await expect(inspector(page).getByTestId("inspector-provenance")).toHaveText("inspect_product_declaration · call 2 · row 3");
  await expect(page.locator("body")).not.toContainText("2024-09-26");
  await expect(page.locator("body")).not.toContainText("stored_date");
});
test("declaration view resolves from the label version", async ({ page }) => {
  await run(page);
  await page.locator("[data-testid=product-row][data-ndc='0338-0047']").click();
  await inspector(page).getByTestId("open-version").click();
  await inspector(page).getByTestId("open-declaration").click();
  await expect(inspector(page)).toContainText("Declaration");
  await expect(inspector(page)).toContainText(`${SET}@10`);
  await expect(inspector(page).getByTestId("date-effective")).toHaveText("2024-06-15");
});
test("U-24: registrant organisation carries 'current registration, not ownership' and both roles", async ({ page }) => {
  await run(page);
  await page.locator("[data-testid=product-row][data-ndc='0338-0047']").click();
  await inspector(page).getByTestId("open-version").click();
  await inspector(page).getByTestId("open-org").click();
  await expect(inspector(page).getByTestId("org-role")).toHaveCount(2);
  await expect(inspector(page)).toContainText("current registration, not ownership");
  await expect(inspector(page).getByTestId("inspector-provenance")).toHaveCount(2);
});
test("G4 view: 42 compared, 5 no longer declaring, and the data does not show why", async ({ page }) => {
  await run(page);
  const v = page.getByTestId("label-version-changes");
  await expect(v.getByTestId("lvc-summary")).toHaveText("42 compared · 5 no longer declaring");
  await expect(v.getByTestId("lvc-note")).toHaveText("The data does not show why.");
  await expect(v.getByTestId("lvc-row")).toHaveCount(5);
  await expect(v).not.toContainText("2024-09-26");
});
test("frozen vocabulary: no 'simulate' or 'cross-company' in the inspector", async ({ page }) => {
  await run(page);
  await page.locator("[data-testid=product-row][data-ndc='0338-0047']").click();
  const text = (await page.getByTestId("right-pane").innerText()).toLowerCase();
  expect(text).not.toContain("simulate");
  expect(text).not.toContain("cross-company");
});
const SEMANTICS = { alt: "an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability" };
