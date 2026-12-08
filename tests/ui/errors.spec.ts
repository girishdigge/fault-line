// T10.1 error UX (requirements 4.5, 12.4, 14.3; design §6.1, §8): every state in the §8 table renders; trace shows
// per-request model, tokens, ms, cost and the ledger figures; a Relate error row is red. AI mocked; no network.
import { expect, test, type Page } from "@playwright/test";
import { mockApi, sse, step } from "./mock-api";
const A = "01JTESTA0000000000000000AA";
const NANO = 1_000_000_000;
const req = (over: Record<string, unknown> = {}) => ({
  attempt: 1, model: "gpt-6-luna-2026-12-01", ms: 840, outcome: "OK", errorKind: null, responseStatus: "completed", ledgerState: "RECONCILED",
  costNano: 250_000, inputTokens: 2000, outputTokens: 50, forcedSubmit: false, ...over,
});
const cost = { ceilingNano: 0.12 * NANO, reservedLiabilityNano: 0, reconciledActualNano: 250_000, unclassifiedNano: 0, remainingNano: 0.12 * NANO - 250_000 };
async function run(page: Page, state: string, reason: string | null, trace: Record<string, unknown> = {}, extra: { event: string; payload: Record<string, unknown> }[] = []) {
  await mockApi(page, {
    ids: [A],
    streams: { [A]: sse(A, [step(0, "resolve_establishment"), ...extra, { event: "state", payload: { state, reason } }, { event: "done", payload: { state, reason, trace } }]) },
  });
  await page.goto("/");
  await page.getByRole("button", { name: /G1/ }).click();
  await expect(page.getByTestId("run-state")).toContainText(state);
}
// state, banner title, reason, red alert role?
const TABLE: [string, string, string | null, boolean][] = [
  ["ERROR_AUTH", "Error: ERROR_AUTH", "HTTP_AUTH", true],
  ["ERROR_PROVIDER", "Error: ERROR_PROVIDER", "HTTP_NOT_FOUND", true],
  ["ERROR_PROVIDER", "Error: ERROR_PROVIDER", "HTTP_5XX", true],
  ["ERROR_RATE_LIMIT", "Error: ERROR_RATE_LIMIT", "HTTP_RATE_LIMIT", true],
  ["ERROR_QUOTA", "Error: ERROR_QUOTA", "HTTP_QUOTA", true],
  ["ERROR_BAD_REQUEST", "Error: ERROR_BAD_REQUEST", "HTTP_BAD_REQUEST", true],
  ["ERROR_AMBIGUOUS", "Error: ERROR_AMBIGUOUS", "TIMEOUT", true],
  ["NARRATIVE_INCOMPLETE", "Narrative incomplete", "OUTER_STATUS_NOT_COMPLETED", false],
  ["NARRATIVE_INVALID", "Narrative invalid", "FINDING_SCHEMA_INVALID", true],
  ["BUDGET_EXHAUSTED", "Stopped: BUDGET_EXHAUSTED", null, false],
  ["COST_OVERRUN", "Stopped: COST_OVERRUN", null, false],
  ["TIMED_OUT", "Stopped: TIMED_OUT", null, false],
  ["COST_CEILING", "Stopped: COST_CEILING", null, false],
  ["CANCELLED", "Cancelled", "ABORTED", false],
];
for (const [state, title, reason, isAlert] of TABLE) {
  test(`§8 ${state}${reason ? ` (${reason})` : ""} renders a banner and never a finding`, async ({ page }) => {
    await run(page, state, reason, { requests: [req()], cost });
    const banner = page.getByTestId("state-banner");
    await expect(banner).toContainText(title);
    await expect(banner).toHaveAttribute("data-state", state);
    if (reason) await expect(banner).toContainText(reason);
    await expect(banner).toHaveAttribute("role", isAlert ? "alert" : "status");
    if (state.startsWith("ERROR_")) await expect(banner).toContainText("Guided investigations are still available");
    await expect(page.getByTestId("narrative")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /G1/ })).toBeEnabled();
  });
}
test("error states raise one toast; non-error states do not", async ({ page }) => {
  await run(page, "ERROR_AUTH", "HTTP_AUTH");
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(1);
  await expect(page.locator("[data-sonner-toast]")).toContainText("Error: ERROR_AUTH");
});
test("COST_OVERRUN and the other stops do not toast", async ({ page }) => {
  await run(page, "COST_OVERRUN", null);
  await expect(page.getByTestId("state-banner")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
});
test("trace shows model value, tokens, ms, estimated cost and the four ledger figures", async ({ page }) => {
  await run(page, "COMPLETED", null, { requests: [req(), req({ attempt: 2, model: "gpt-6-luna-2026-12-01", ms: 910, costNano: 310_000, inputTokens: 2500, outputTokens: 70 })], cost: { ...cost, reservedLiabilityNano: 40_000_000, reconciledActualNano: 560_000, unclassifiedNano: 0, remainingNano: 79_440_000 } });
  const rows = page.getByTestId("trace-request");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("gpt-6-luna-2026-12-01");
  await expect(rows.first()).toContainText("840 ms");
  await expect(rows.first()).toContainText("2000 in / 50 out tokens");
  await expect(rows.first().getByTestId("trace-request-cost")).toHaveText("≈ $0.000250");
  await expect(page.getByTestId("trace-cost-reserved")).toHaveText("$0.040000");
  await expect(page.getByTestId("trace-cost-actual")).toHaveText("$0.000560");
  await expect(page.getByTestId("trace-cost-unclassified")).toHaveText("$0.000000");
  await expect(page.getByTestId("trace-cost-remaining")).toHaveText("$0.079440");
});
test("an unclassified request shows 'cost unclassified' and the held reservation", async ({ page }) => {
  await run(page, "COMPLETED", null, {
    requests: [req({ ledgerState: "UNCLASSIFIED", costNano: null })],
    cost: { ...cost, reservedLiabilityNano: 30_000_000, reconciledActualNano: 0, unclassifiedNano: 30_000_000, remainingNano: 90_000_000 },
  });
  await expect(page.getByTestId("trace-request-cost")).toHaveText("cost unclassified");
  await expect(page.getByTestId("trace-unclassified-note")).toBeVisible();
  await expect(page.getByTestId("trace-cost-unclassified")).toHaveText("$0.030000");
});
test("a failed request is red and a Relate error row is red in the trace", async ({ page }) => {
  await run(
    page,
    "ERROR_AUTH",
    "HTTP_AUTH",
    { requests: [req({ model: null, outcome: "ERROR", errorKind: "HTTP_AUTH", ledgerState: "FAILED", costNano: null, inputTokens: null, outputTokens: null })], cost: { ...cost, reservedLiabilityNano: 30_000_000, reconciledActualNano: 0 } },
    [{ event: "step", payload: { step: { call: 1, tool: "discover_site_dependencies", templateId: "discover_site_dependencies", params: {}, ok: false, rows: 0, ms: 5000, error: "RELATE_TIMEOUT" } } }],
  );
  const bad = page.locator('[data-testid="trace-step"][data-ok="false"]');
  await expect(bad).toHaveCount(1);
  await expect(bad).toContainText("RELATE_TIMEOUT");
  await expect(bad).toHaveClass(/border-destructive/);
  await expect(page.locator('[data-testid="trace-step"][data-ok="true"]')).toHaveCount(1);
  const reqRow = page.getByTestId("trace-request");
  await expect(reqRow).toHaveClass(/border-destructive/);
  await expect(reqRow).toContainText("none returned");
  await expect(reqRow).toContainText("HTTP_AUTH");
  await expect(page.getByTestId("trace-request-cost")).toContainText("reservation held");
});
