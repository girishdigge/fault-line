// E2E: AI flows over HTTP from replayed fixtures: the 4 Luna regressions plus one synthetic valid FindingV2.
// The model is a scripted fetch inside the real SDK client; tools run on the real read-only store. Requirements 4.9, 4.11, 6-11, 14.4.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { discoverStep, ok, resolveStep, submitStep, TEST_KEY, type Step } from "../agent/harness.js";
import { EXPECTED_SHA256, eventOf, openRealStore, runInvestigation, startStack, storeHash } from "./stack.js";

interface Fixture {
  responses: unknown[];
}
const steps = (task: string): Step[] =>
  (JSON.parse(readFileSync(new URL(`../fixtures/openai/luna-planb-${task}.json`, import.meta.url), "utf8")) as Fixture).responses.map((r) => ok(r));

test.beforeAll(openRealStore);
test.afterAll(() => expect(storeHash()).toBe(EXPECTED_SHA256));

const panelCount = (list: Parameters<typeof eventOf>[0], key: string): number => {
  const p = (eventOf(list, "panel") as { panels: Record<string, unknown[]> }).panels;
  return p[key]?.length ?? 0;
};

for (const task of ["B07", "C10", "C11"]) {
  test(`Luna ${task}: truncated narrative ends NARRATIVE_INCOMPLETE and keeps the deterministic panels`, async () => {
    const stack = await startStack(steps(task));
    try {
      const run = await runInvestigation(stack, { mode: "ai", question: `replay ${task}` });
      expect(run.final["state"]).toBe("NARRATIVE_INCOMPLETE");
      expect(eventOf(run.list, "finding")).toMatchObject({ finding: null, incomplete: true });
      expect(panelCount(run.list, "products")).toBe(92);
      expect(stack.script?.remaining).toBe(0);
      expect(run.raw).not.toContain(TEST_KEY);
    } finally {
      await stack.close();
    }
  });
}

test("Luna R1: a completed submit_finding in the retired v4 shape is NARRATIVE_INVALID, panels kept", async () => {
  const stack = await startStack(steps("R1"));
  try {
    const run = await runInvestigation(stack, { mode: "ai", question: "replay R1" });
    expect(run.final["state"]).toBe("NARRATIVE_INVALID");
    expect(eventOf(run.list, "finding")).toMatchObject({ finding: null });
    expect(panelCount(run.list, "parties")).toBeGreaterThan(0);
    expect(stack.script?.count).toBe(4);
  } finally {
    await stack.close();
  }
});

test("synthetic valid FindingV2 completes, passes validation, and is delivered with the panels", async () => {
  const stack = await startStack([resolveStep(), discoverStep(), submitStep()]);
  try {
    const run = await runInvestigation(stack, { mode: "ai", question: "Who makes the Baxter products?" });
    expect(run.final["state"]).toBe("COMPLETED");
    const f = eventOf(run.list, "finding") as { finding: { headline: string } | null; incomplete: boolean };
    expect(f.incomplete).toBe(false);
    expect(f.finding).toMatchObject({ headline: "Declared network only" });
    expect(stack.script?.count).toBe(3);
    expect(panelCount(run.list, "parties")).toBeGreaterThan(0);
    // The trace records model usage per request, with no key.
    const trace = (run.final["trace"] as { requests: { model: string }[] }).requests;
    expect(trace.map((r) => r.model)).toEqual(["gpt-6-luna", "gpt-6-luna", "gpt-6-luna"]);
    expect(run.raw + stack.logs.join("\n")).not.toContain(TEST_KEY);
  } finally {
    await stack.close();
  }
});
