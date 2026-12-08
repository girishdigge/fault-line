// E2E: Guided G1-G4 over HTTP on the real read-only store, with no key and no model. Requirements 1.1-1.5, 14.1, 14.4.
import { expect, test } from "@playwright/test";
import { EXPECTED_SHA256, eventOf, getJson, openRealStore, runInvestigation, startStack, storeHash, type Stack } from "./stack.js";

let stack: Stack;
test.beforeAll(async () => {
  await openRealStore();
  stack = await startStack();
});
test.afterAll(async () => {
  await stack.close();
  expect(storeHash()).toBe(EXPECTED_SHA256);
});

type Panels = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const panelsOf = (list: Parameters<typeof eventOf>[0]): Panels => (eventOf(list, "panel") as { panels: Panels }).panels;

test("health: no key, store hash verified, AI not configured", async () => {
  const h = await getJson<{ store: { sha256: string }; ai: { status: string } }>(stack.base, "/api/health");
  expect(h.store.sha256).toBe(EXPECTED_SHA256);
  expect(h.ai.status).toBe("not-configured");
  const g = await getJson<{ guided: { id: string }[] }>(stack.base, "/api/guided");
  expect(g.guided.map((x) => x.id)).toEqual(["G1", "G2", "G3", "G4"]);
});

test("G1 lights the Fenwal paths and serves an evidence graph of 4 paths, 11 nodes, 13 edges", async () => {
  const run = await runInvestigation(stack, { mode: "guided", guidedId: "G1" });
  expect(run.final["state"]).toBe("COMPLETED");
  const p = panelsOf(run.list);
  expect(p["parties"].find((x: { duns: string }) => x.duns === "794519020")).toMatchObject({ labelVersions: 4, productNdcs: 3 });
  expect(p["inspectedProducts"].map((x: { ndc: string }) => x.ndc).sort()).toEqual(["0942-0641", "0942-9504", "0942-9505"]);
  const g = await getJson<{ nodes: unknown[]; edges: unknown[]; paths: unknown[] }>(stack.base, `/api/investigations/${run.id}/graph`);
  expect([g.paths.length, g.nodes.length, g.edges.length]).toEqual([4, 11, 13]);
});

test("G2 lists 92 products and 2 parties", async () => {
  const run = await runInvestigation(stack, { mode: "guided", guidedId: "G2" });
  expect(run.final["state"]).toBe("COMPLETED");
  const p = panelsOf(run.list);
  expect(p["products"]).toHaveLength(92);
  expect(p["parties"]).toHaveLength(2);
});

test("G3 shows the site-exclusion summary and six UNKNOWN limitations", async () => {
  const run = await runInvestigation(stack, { mode: "guided", guidedId: "G3" });
  const p = panelsOf(run.list);
  expect(p["exclusionSummary"]).toMatchObject({ total: 92, noOther: 35, other: 56, mixed: 1 });
  expect(p["limitations"]).toHaveLength(6);
  expect(p["limitations"].every((l: { status: string }) => l.status === "UNKNOWN")).toBe(true);
});

test("G4 shows 42 compared / 5 no longer declaring, and that the data does not show why", async () => {
  const run = await runInvestigation(stack, { mode: "guided", guidedId: "G4" });
  const p = panelsOf(run.list);
  expect(p["labelVersionChanges"]).toMatchObject({ compared: 42, noLongerDeclaring: 5, note: "the data does not show why" });
});

test("each Guided run is labelled, fast, and uses no model (VOC-01)", async () => {
  for (const guidedId of ["G1", "G2", "G3", "G4"]) {
    const t0 = Date.now();
    const run = await runInvestigation(stack, { mode: "guided", guidedId });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(run.final["state"]).toBe("COMPLETED");
    expect(run.raw).not.toMatch(/simulat|cross-company/i);
    expect(eventOf(run.list, "step")).toBeDefined();
  }
});

test("AI mode without a key ends NO_KEY and Guided stays usable", async () => {
  const run = await runInvestigation(stack, { mode: "ai", question: "Who makes the Baxter products?" });
  expect(run.final["state"]).toBe("NO_KEY");
  const again = await runInvestigation(stack, { mode: "guided", guidedId: "G3" });
  expect(again.final["state"]).toBe("COMPLETED");
});
