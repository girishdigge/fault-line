// T10.3 SMK-01..04: the guarded live smoke script, verified offline. The model is an injected `fetch` replaying the
// recorded Plan B fixtures; no key, no network. Requirements 2.5, 4.5, 4.12, 9.1, 13.2, 14.4.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { EXPECTED_SHA256 } from "../../server/relate/store.js";
// @ts-expect-error plain .mjs script without declarations
import { EXIT, runSmoke as runSmokeUntyped, TASKS } from "../../scripts/smoke-luna.mjs";

interface Report {
  dispatches: number;
  sharedLedger: { maxUsd: number; committedUsd: number; stoppedBecause: string | null };
  runs: {
    task: string;
    narrativeState: string;
    validator?: { claims: unknown[] } | null;
    ledger?: { committedUsd: number };
    requests?: { inputTokens: number | null; costUsd: number | null }[];
    narrativeIncomplete?: boolean;
  }[];
}
type Result = { code: number; report: Report | null };
const runSmoke = runSmokeUntyped as (o: Record<string, unknown>) => Promise<Result>;

const root = fileURLToPath(new URL("../..", import.meta.url));
const DUMMY_KEY = "sk-test-SMOKE-DUMMY-KEY-0123456789";
const IDS = ["R1", "B07", "C10", "C11"];
const fixture = (task: string): { responses: Record<string, unknown>[] } =>
  JSON.parse(readFileSync(new URL(`../fixtures/openai/luna-planb-${task}.json`, import.meta.url), "utf8")) as { responses: Record<string, unknown>[] };

function replayFetch(responses: Record<string, unknown>[]): { fetch: typeof fetch; readonly count: number } {
  let n = 0;
  const f: typeof fetch = async () => {
    const body = responses[n++];
    if (!body) throw new TypeError("script exhausted");
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  };
  return {
    fetch: f,
    get count() {
      return n;
    },
  };
}
const allResponses = (): Record<string, unknown>[] => IDS.flatMap((t) => fixture(t).responses);
const failStore = async (): Promise<never> => {
  throw new Error("store must not be opened when the script refuses");
};
const good = ["--confirm-live", "--max-usd", "0.50"];

afterAll(() => {
  expect(createHash("sha256").update(readFileSync(`${root}data/faultline.rl`)).digest("hex")).toBe(EXPECTED_SHA256);
});

describe("SMK-02 refusals make zero dispatches", () => {
  const cases: [string, string[], Record<string, string>][] = [
    ["--confirm-live missing", ["--max-usd", "0.50"], { OPENAI_API_KEY: DUMMY_KEY }],
    ["--max-usd missing", ["--confirm-live"], { OPENAI_API_KEY: DUMMY_KEY }],
    ["--max-usd below the bound", ["--confirm-live", "--max-usd", "0.418815"], { OPENAI_API_KEY: DUMMY_KEY }],
    ["--max-usd not a number", ["--confirm-live", "--max-usd", "lots"], { OPENAI_API_KEY: DUMMY_KEY }],
    ["key absent", good, {}],
    ["key blank", good, { OPENAI_API_KEY: "  " }],
  ];
  it.each(cases)("%s", async (_name, argv, env) => {
    const script = replayFetch(allResponses());
    const r = await runSmoke({ argv, env, fetch: script.fetch, openStoreFn: failStore });
    expect(r.code).toBe(EXIT.REFUSED);
    expect(r.code).not.toBe(0);
    expect(r.report).toBeNull();
    expect(script.count).toBe(0);
  });
  it("accepts exactly the four-run bound", async () => {
    const script = replayFetch([]);
    const r = await runSmoke({ argv: ["--confirm-live", "--max-usd", "0.418816"], env: { OPENAI_API_KEY: DUMMY_KEY }, fetch: script.fetch });
    expect(r.code).not.toBe(EXIT.REFUSED);
  });
});

describe("SMK-01 and SMK-04 replay of the four recorded runs", () => {
  it("lists all four runs with state, validator outcome and ledger; incomplete runs appear; no key in the report", async () => {
    const script = replayFetch(allResponses());
    let written = "";
    const r = await runSmoke({ argv: good, env: { OPENAI_API_KEY: DUMMY_KEY }, fetch: script.fetch, writeReport: (t: string) => (written = t) });
    expect(r.report).not.toBeNull();
    const report = r.report as Report;
    expect(report.runs.map((x) => x.task)).toEqual(TASKS.map((t: { id: string }) => t.id));
    const state = Object.fromEntries(report.runs.map((x) => [x.task, x.narrativeState]));
    expect(state).toEqual({ R1: "NARRATIVE_INVALID", B07: "NARRATIVE_INCOMPLETE", C10: "NARRATIVE_INCOMPLETE", C11: "NARRATIVE_INCOMPLETE" });
    for (const run of report.runs) {
      expect(run.ledger?.committedUsd).toBeGreaterThan(0);
      expect(run.requests?.length).toBeGreaterThan(0);
      expect(run.requests?.every((q) => q.inputTokens !== null && q.costUsd !== null)).toBe(true);
    }
    expect(report.runs.filter((x) => x.narrativeIncomplete).map((x) => x.task)).toEqual(["B07", "C10", "C11"]);
    expect(report.dispatches).toBe(script.count);
    expect(report.sharedLedger.committedUsd).toBeLessThan(report.sharedLedger.maxUsd);
    expect(report.sharedLedger.stoppedBecause).toBeNull();
    expect(r.code).toBe(EXIT.OK);
    expect(written).not.toContain(DUMMY_KEY);
    expect(JSON.stringify(r.report)).not.toContain(DUMMY_KEY);
  });
});

describe("SMK-03 shared ledger stops before the next dispatch", () => {
  it("a usage overrun in the first run stops every later dispatch", async () => {
    const responses = allResponses();
    const first = { ...(responses[0] as Record<string, unknown>) };
    first["usage"] = { ...(first["usage"] as object), input_tokens: 3_000_000 };
    responses[0] = first;
    const script = replayFetch(responses);
    const r = await runSmoke({ argv: good, env: { OPENAI_API_KEY: DUMMY_KEY }, fetch: script.fetch });
    const report = r.report as Report;
    expect(script.count).toBe(1);
    expect(r.code).toBe(EXIT.COST_STOP);
    expect(report.runs.map((x) => x.narrativeState)).toEqual(["COST_OVERRUN", "NOT_RUN", "NOT_RUN", "NOT_RUN"]);
    expect(report.sharedLedger.stoppedBecause).toBe("COST_OVERRUN");
  });
});
