// E2E: cancellation, stale results, read-only enforcement, tool-call limits and timeouts, over the real HTTP stack.
// Requirements 4.6, 4.7, 11.1, 12.1-12.5, 13.3, 14.4. Offline: scripted model, real read-only store.
import { expect, test } from "@playwright/test";
import { fnCall, ok, resolveStep, response, submitStep, type Step } from "../agent/harness.js";
import { runTemplate, STATEMENT_TIMEOUT_MS } from "../../server/relate/store.js";
import { EXPECTED_SHA256, events, getJson, openRealStore, post, runInvestigation, startStack, storeHash, WRITE_PROBE } from "./stack.js";

test.beforeAll(openRealStore);
test.afterAll(() => expect(storeHash()).toBe(EXPECTED_SHA256));

const until = async (cond: () => boolean, ms = 5000): Promise<void> => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("condition not reached");
    await new Promise((r) => setTimeout(r, 10));
  }
};

test.describe("cancellation and stale results", () => {
  test("cancel aborts a hanging model request, sends nothing more, and frees the lock", async () => {
    const stack = await startStack([{ kind: "hang" }, resolveStep(), submitStep()]);
    try {
      const started = await post(stack.base, "/api/investigations", { mode: "ai", question: "q" });
      const id = started.json["id"] as string;
      await until(() => (stack.script?.count ?? 0) === 1);
      expect((await post(stack.base, "/api/investigations", { mode: "guided", guidedId: "G1" })).status).toBe(409);
      expect((await post(stack.base, `/api/investigations/${id}/cancel`)).status).toBe(202);
      await stack.manager.whenSettled(id);
      const e = await events(stack.base, id);
      expect(e.list.at(-1)?.event).toBe("done");
      expect(e.list.at(-1)?.data["state"]).toBe("CANCELLED");
      expect(stack.script?.count).toBe(1);
      expect(stack.script?.remaining).toBe(2);
      expect(stack.manager.activeId).toBeNull();
    } finally {
      await stack.close();
    }
  });

  test("results of a cancelled investigation never appear in the next one (stale guard, server side)", async () => {
    const stack = await startStack([{ kind: "hang" }]);
    try {
      const a = (await post(stack.base, "/api/investigations", { mode: "ai", question: "A" })).json["id"] as string;
      await until(() => (stack.script?.count ?? 0) === 1);
      await post(stack.base, `/api/investigations/${a}/cancel`);
      await stack.manager.whenSettled(a);
      const b = await runInvestigation(stack, { mode: "guided", guidedId: "G1" });
      const aEvents = await events(stack.base, a);
      expect(b.id).not.toBe(a);
      expect(aEvents.list.every((x) => x.data["id"] === a)).toBe(true);
      expect(b.list.every((x) => x.data["id"] === b.id)).toBe(true);
      expect(aEvents.raw).not.toContain(b.id);
      expect(b.raw).not.toContain(a);
      // A cursor from A means nothing for B: B replays in full.
      const replay = await events(stack.base, b.id, `${a}:999`);
      expect(replay.list.length).toBe(b.list.length);
      // A's graph stays empty; B's carries the Fenwal evidence.
      expect((await getJson<{ nodes: unknown[] }>(stack.base, `/api/investigations/${a}/graph`)).nodes).toHaveLength(0);
      expect((await getJson<{ nodes: unknown[] }>(stack.base, `/api/investigations/${b.id}/graph`)).nodes).toHaveLength(11);
    } finally {
      await stack.close();
    }
  });
});

test.describe("read-only enforcement", () => {
  test("the open store rejects a write statement and stays byte-identical", async () => {
    const before = storeHash();
    await expect(runTemplate(WRITE_PROBE, {}, new AbortController().signal)).rejects.toThrow();
    expect(storeHash()).toBe(before);
    expect(before).toBe(EXPECTED_SHA256);
  });

  test("the API has no mutating route other than start and cancel", async () => {
    const stack = await startStack();
    try {
      for (const [method, path] of [["PUT", "/api/investigations"], ["DELETE", "/api/investigations"], ["PATCH", "/api/health"], ["POST", "/api/query"], ["POST", "/api/cypher"]] as const) {
        const r = await fetch(`${stack.base}${path}`, { method, headers: { "content-type": "application/json" }, body: "{}" });
        expect([404, 405], `${method} ${path}`).toContain(r.status);
      }
      const health = await getJson<{ store: { sha256: string; nodes: number; relationships: number } }>(stack.base, "/api/health");
      expect(health.store).toMatchObject({ sha256: EXPECTED_SHA256, nodes: 47283, relationships: 83085 });
    } finally {
      await stack.close();
    }
  });
});

test.describe("tool-call limits and timeouts", () => {
  test("the 7th graph call is refused and the 8th request is forced to submit_finding", async () => {
    const steps: Step[] = [...Array.from({ length: 7 }, () => resolveStep()), submitStep()];
    const stack = await startStack(steps);
    try {
      const run = await runInvestigation(stack, { mode: "ai", question: "q" });
      expect(run.final["state"]).toBe("COMPLETED");
      expect(stack.script?.count).toBe(8);
      const toolSteps = run.list.filter((x) => x.event === "step");
      expect(toolSteps.filter((s) => (s.data["step"] as { ok: boolean }).ok)).toHaveLength(6);
      expect(JSON.stringify(stack.script?.bodies[7])).toContain("submit_finding");
      expect((stack.script?.bodies[7] as { tool_choice: unknown }).tool_choice).toEqual({ type: "function", name: "submit_finding" });
    } finally {
      await stack.close();
    }
  });

  test("a model that never submits ends BUDGET_EXHAUSTED after 8 requests and no ninth", async () => {
    const stack = await startStack(Array.from({ length: 9 }, () => resolveStep()));
    try {
      const run = await runInvestigation(stack, { mode: "ai", question: "q" });
      expect(stack.script?.count).toBe(8);
      expect(run.final["state"]).toBe("BUDGET_EXHAUSTED");
    } finally {
      await stack.close();
    }
  });

  test("the 120 s investigation deadline ends TIMED_OUT with no further request", async () => {
    let t = 1_000;
    const resolve = { event_id: "E-HELENE-2024", duns: null, fei: null, address_contains: null };
    const stack = await startStack([ok(response([fnCall("resolve_establishment", resolve)]), 121_000), submitStep()], { loop: { now: () => t } }, (ms) => (t += ms));
    try {
      const run = await runInvestigation(stack, { mode: "ai", question: "q" });
      expect(run.final["state"]).toBe("TIMED_OUT");
      expect(stack.script?.count).toBe(1);
    } finally {
      await stack.close();
    }
  });

  test("a provider request timeout is not retried, and the store statement timeout is 5 s", async () => {
    expect(STATEMENT_TIMEOUT_MS).toBe(5000);
    const stack = await startStack([{ kind: "json", status: 408, body: { error: { message: "timeout", type: "timeout", code: null, param: null } } }, submitStep()]);
    try {
      const run = await runInvestigation(stack, { mode: "ai", question: "q" });
      expect(run.final["state"]).toMatch(/^ERROR_/);
      expect(stack.script?.count).toBe(1);
    } finally {
      await stack.close();
    }
  });
});
