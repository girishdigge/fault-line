// T7.2 panels: REG-C11-a/b, REG-C10-c, banners, UNKNOWN claims with reasons, six limitations. Requirements 6.1-6.3, 8.2, 8.3, 9.1, 9.4.
// AI mocked; no network.
import { expect, test } from "@playwright/test";
import { mockApi, sse, step } from "./mock-api";
import { LIMITATION_KEYS } from "../../shared/panels";

const A = "01JTESTA0000000000000000AA";
const prov = { tool: "discover_site_dependencies", call: 1, row: 0, field: "labeler_duns", element: null };
const limitations = LIMITATION_KEYS.map((key) => ({ key, status: "UNKNOWN", evidenceNeeded: `needs ${key} records` }));

const subject = {
  establishment: { duns: "059140764", fei: "0001025114", name: "Baxter Healthcare Corporation (North Cove)", address: "North Cove, NC", identityBasis: "FEI + DUNS", eventId: "EV1", impactPeriod: "2024-09", closureAnnounced: null, snapshotCutoff: "2024-09-25" },
  currentRegistrant: { name: "Baxter Healthcare Corporation", duns: "005083209" },
  provenance: { call: 0, row: 0 },
};
const panels = {
  subject,
  subjectMessage: null,
  parties: [
    { duns: "005083209", name: "Baxter Healthcare Corporation", roles: [{ role: "labeler", provenance: [prov] }, { role: "current_registrant", provenance: [prov] }], labelVersions: 10, productNdcs: 5 },
    { duns: "794519020", name: "Fenwal, Inc.", roles: [{ role: "labeler", provenance: [prov] }], labelVersions: 2, productNdcs: 1 },
  ],
  products: [], duplicateProductsDropped: 0, inspectedProducts: [], versionRows: null,
  exclusionSummary: { total: 92, noOther: 35, other: 57, mixed: 0, withAlternative: 57, registrantSame: 48, registrantDifferent: 9, basis: "manufacture" },
  labelVersionChanges: null, facts: [], limitations,
};
const unresolved = { ...panels, subject: null, subjectMessage: "No establishment matched that identifier.", parties: [], exclusionSummary: null };

const panelEvt = (p: unknown, incomplete: boolean) => ({ event: "panel", payload: { panels: p, incomplete } });
const stateEvt = (state: string, reason: string | null) => ({ event: "state", payload: { state, reason } });
const doneEvt = (state: string, reason: string | null) => ({ event: "done", payload: { state, reason, trace: {} } });

async function run(page: import("@playwright/test").Page, events: { event: string; payload: Record<string, unknown> }[]) {
  await mockApi(page, { ids: [A], streams: { [A]: sse(A, events) } });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("run-state")).toBeVisible();
}

test("REG-C11-a: subject shown while the narrative is incomplete; banner and limitations", async ({ page }) => {
  await run(page, [
    step(0, "resolve_establishment"),
    panelEvt(panels, true),
    { event: "finding", payload: { narrativeState: "NARRATIVE_INCOMPLETE", incomplete: true, finding: null, summary: null } },
    stateEvt("NARRATIVE_INCOMPLETE", "OUTER_STATUS_NOT_COMPLETED"),
    doneEvt("NARRATIVE_INCOMPLETE", "OUTER_STATUS_NOT_COMPLETED"),
  ]);
  const s = page.getByTestId("subject");
  await expect(s).toContainText("059140764");
  await expect(s).toContainText("0001025114");
  await expect(s).toContainText("current registration, not ownership");
  await expect(page.getByTestId("state-banner")).toContainText("Narrative incomplete");
  await expect(page.getByTestId("narrative")).toHaveCount(0);
  await expect(page.getByTestId("limitation")).toHaveCount(6);
  for (const k of LIMITATION_KEYS) await expect(page.locator(`[data-testid=limitation][data-key=${k}]`)).toContainText(`needs ${k} records`);
});

test("REG-C11-b: no subject shows 'Establishment not resolved' and no declared-network facts", async ({ page }) => {
  await run(page, [panelEvt(unresolved, true), stateEvt("NARRATIVE_INCOMPLETE", null), doneEvt("NARRATIVE_INCOMPLETE", null)]);
  await expect(page.getByTestId("subject-unresolved")).toContainText("Establishment not resolved");
  await expect(page.getByTestId("subject")).toHaveCount(0);
  await expect(page.getByTestId("parties")).toHaveCount(0);
  await expect(page.getByTestId("exclusion-summary")).toHaveCount(0);
  await expect(page.getByTestId("limitation")).toHaveCount(6);
});

test("REG-C10-c: Baxter shows two role chips; exclusion summary carries semantics notes", async ({ page }) => {
  await run(page, [panelEvt(panels, false), stateEvt("COMPLETED", null), doneEvt("COMPLETED", null)]);
  const baxter = page.locator('[data-testid=party][data-duns="005083209"]');
  await expect(baxter.getByTestId("role-chip")).toHaveText(["Labeler", "Current registrant"]);
  await expect(page.locator('[data-testid=party][data-duns="794519020"]').getByTestId("role-chip")).toHaveCount(1);
  const x = page.getByTestId("exclusion-summary");
  await expect(x).toContainText("35");
  await expect(x).toContainText("a different current registrant is not proof of independent ownership or supply");
  await expect(x).toContainText("an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability");
  await expect(page.getByTestId("state-banner")).toHaveCount(0);
});

test("UNKNOWN claims show reasons; accepted claims show status and citation chips", async ({ page }) => {
  const cite = { call: 1, row: 0, field: "members", element: 3, ok: true };
  const finding = {
    narrativeState: "COMPLETED",
    incomplete: false,
    finding: {
      validated: {
        headline: "Finding needs review", headlineReplaced: true,
        claims: [
          { index: 0, text: "Site declares 92 products.", kind: "fact", evidenceStatus: "DECLARED", status: "accepted", reasons: [], citations: [cite] },
          { index: 1, text: "Fenwal is independent.", kind: "inference", evidenceStatus: "DECLARED", status: "unknown", reasons: ["identifier not in cited rows"], citations: [] },
        ],
      },
      guarded: {
        claims: [
          { index: 0, text: "Site declares 92 products.", status: "accepted", evidenceStatus: "DECLARED", reasons: [], evidenceNeeded: null },
          { index: 1, text: "Fenwal is independent.", status: "unknown", evidenceStatus: "UNKNOWN", reasons: ["independence is not established"], evidenceNeeded: "Evidence of independent ownership." },
        ],
        answerability: { declared_network: { status: "ANSWERABLE", reason: "declared rows" } },
        limitations: Object.fromEntries(LIMITATION_KEYS.map((k) => [k, { status: "UNKNOWN", evidence_needed: `server ${k}` }])),
      },
      headline: "Raw", summary: "A summary.", caveats: ["Declared only."], factRefs: [],
    },
  };
  await run(page, [{ event: "finding", payload: finding }, stateEvt("COMPLETED", null), doneEvt("COMPLETED", null)]);
  const claims = page.getByTestId("claim");
  await expect(claims).toHaveCount(2);
  await expect(claims.nth(0).getByTestId("claim-status")).toHaveText("DECLARED");
  await expect(claims.nth(0).getByTestId("citation-chip")).toHaveText("call 1 · row 0 · members[3]");
  await expect(claims.nth(1).getByTestId("claim-status")).toHaveText("UNKNOWN");
  await expect(claims.nth(1).getByTestId("claim-reasons")).toContainText("identifier not in cited rows");
  await expect(claims.nth(1)).toContainText("independence is not established");
  await expect(page.getByTestId("headline")).toHaveText("Finding needs review");
  // No panel event: limitations still show all six, from the finding's server text.
  await expect(page.getByTestId("limitation")).toHaveCount(6);
  await expect(page.locator("[data-testid=limitation][data-key=capacity]")).toContainText("server capacity");
});

test("NARRATIVE_INVALID and error states show banners, never a finding", async ({ page }) => {
  await run(page, [panelEvt(panels, true), { event: "finding", payload: { narrativeState: "NARRATIVE_INVALID", incomplete: true, finding: null, summary: null } }, stateEvt("NARRATIVE_INVALID", "FINDING_SCHEMA_INVALID"), doneEvt("NARRATIVE_INVALID", "FINDING_SCHEMA_INVALID")]);
  await expect(page.getByTestId("state-banner")).toContainText("Narrative invalid");
  await expect(page.getByTestId("state-banner")).toContainText("FINDING_SCHEMA_INVALID");
  await expect(page.getByTestId("narrative")).toHaveCount(0);
  await expect(page.getByTestId("subject")).toBeVisible();
});

test("error state shows an alert banner", async ({ page }) => {
  await run(page, [stateEvt("ERROR_PROVIDER", "PROVIDER"), doneEvt("ERROR_PROVIDER", "PROVIDER")]);
  await expect(page.getByRole("alert")).toContainText("ERROR_PROVIDER");
});
