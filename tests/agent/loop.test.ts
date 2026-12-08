// T4.3: bounded Luna loop, error classes, budgets, usage reconciliation and ledger. Offline: injected fetch, no key, no network.
// Requirements 4.1, 4.3-4.6, 4.8-4.12, 8.2, 8.4, 8.5. Reference arithmetic: usage-reconciliation.py (ADR-015 §3.8).
import { describe, expect, it, vi } from "vitest";
import { createClientFromEnv, FORBIDDEN_BODY_KEYS } from "../../server/agent/client.js";
import { inputBound, loadPrices, s2Schedule, usdToNano } from "../../server/agent/cost.js";
import { classifyError } from "../../server/agent/errors.js";
import { CostLedger } from "../../server/agent/ledger.js";
import { runLoop, type LoopDeps, type LoopResult } from "../../server/agent/loop.js";
import { TOOL_DEFS } from "../../server/agent/tool-defs.js";
import { reconcileUsage } from "../../server/agent/usage.js";
import { FindingV2 } from "../../shared/finding-v2.js";
import {
  badArgsStep, discoverStep, fnCall, httpError, ok, resolveStep, response, scripted, stubExec, submitStep, TEST_KEY, USAGE, validFinding,
  type Scripted, type Step,
} from "./harness.js";

const prices = loadPrices();

async function run(steps: Step[], over: Partial<LoopDeps> = {}): Promise<{ r: LoopResult; s: Scripted; exec: ReturnType<typeof stubExec> }> {
  const s = scripted(steps);
  const exec = stubExec();
  const r = await runLoop("Who makes the Baxter products?", { client: s.client, exec: exec.exec, ...over });
  return { r, s, exec };
}
const toolChoice = (b: Record<string, unknown>) => b["tool_choice"];

describe("O-01 happy path and body (requirement 4.1)", () => {
  it("runs tools, sends function_call_output back, and ends on submit_finding with no later dispatch", async () => {
    const { r, s, exec } = await run([resolveStep(), discoverStep(), submitStep()]);
    expect(r.state).toBe("COMPLETED");
    expect(FindingV2.safeParse(r.finding).success).toBe(true);
    expect(s.count).toBe(3);
    expect(exec.calls).toBe(2);
    expect(r.counters).toEqual({ attempts: 3, retries: 0, tools: 2, repairs: 0, submits: 1 });
    const second = s.bodies[1] as { input: { type?: string; call_id?: string }[] };
    expect(second.input.filter((i) => i.type === "function_call_output")).toHaveLength(1);
    const b = s.bodies[0] as Record<string, unknown>;
    expect(b).toMatchObject({
      model: "gpt-6-luna", store: false, parallel_tool_calls: false, include: ["reasoning.encrypted_content"],
      reasoning: { effort: "low" }, max_output_tokens: 2000, tool_choice: "auto",
    });
    expect((b["tools"] as unknown[]).length).toBe(6);
    expect(r.requests.map((q) => q.model)).toEqual(["gpt-6-luna", "gpt-6-luna", "gpt-6-luna"]);
    expect(r.registry.calls.map((c) => c.tool)).toEqual(["resolve_establishment", "discover_site_dependencies"]);
  });
});

describe("O-07 adapted: no sticky fallback because there is no fallback", () => {
  it("every request in a multi-turn run names gpt-6-luna", async () => {
    const { s } = await run([resolveStep(), discoverStep(), submitStep()]);
    expect(new Set(s.bodies.map((b) => b["model"]))).toEqual(new Set(["gpt-6-luna"]));
  });
});

describe("error classes (O-04, O-05, O-06, O-08, NF-01; requirements 4.3, 4.4)", () => {
  it("NF-01 model_not_found gives ERROR_PROVIDER and exactly one request, with no second model", async () => {
    const { r, s } = await run([httpError(404, "model_not_found", "The model `gpt-6-luna` does not exist"), submitStep()]);
    expect(r.state).toBe("ERROR_PROVIDER");
    expect(s.count).toBe(1);
    expect(s.remaining).toBe(1);
    expect(s.bodies.every((b) => b["model"] === "gpt-6-luna")).toBe(true);
  });
  it("O-04 429 rate limit: ERROR_RATE_LIMIT, one request", async () => {
    const { r, s } = await run([httpError(429, "rate_limit_exceeded"), submitStep()]);
    expect([r.state, s.count]).toEqual(["ERROR_RATE_LIMIT", 1]);
  });
  it("O-05 insufficient_quota: ERROR_QUOTA, one request", async () => {
    const { r, s } = await run([httpError(429, "insufficient_quota"), submitStep()]);
    expect([r.state, s.count]).toEqual(["ERROR_QUOTA", 1]);
  });
  it("O-06 invalid key: ERROR_AUTH, one request, and a key-shaped string in the message is redacted", async () => {
    const { r, s } = await run([httpError(401, "invalid_api_key", "Incorrect API key provided: sk-test-abc123xyz."), submitStep()]);
    expect([r.state, s.count]).toEqual(["ERROR_AUTH", 1]);
    expect(JSON.stringify(r)).not.toMatch(/sk-test-abc123xyz/);
  });
  it("O-08 request timeout: ERROR_AMBIGUOUS, not retried, the reservation is kept", async () => {
    const { r, s } = await run([{ kind: "hang" }, submitStep()], { requestTimeoutMs: 30 });
    expect([r.state, s.count]).toEqual(["ERROR_AMBIGUOUS", 1]);
    expect(r.error?.kind).toBe("TIMEOUT");
    expect(r.ledger.requests[0]?.state).toBe("AMBIGUOUS");
    expect(r.ledger.committedNano).toBe(r.ledger.requests[0]?.reservedNano);
  });
  it("classifies non-SDK throwables as an ambiguous network error", () => {
    expect(classifyError(new Error("x"))).toMatchObject({ state: "ERROR_AMBIGUOUS", retryable: false, ambiguous: true });
  });
});

describe("SDK-01 / SDK-02 retries are ours, never the SDK's", () => {
  it("SDK-01 client.maxRetries is 0 and every request carries maxRetries 0", async () => {
    const s = scripted([resolveStep(), submitStep()]);
    expect(s.client.maxRetries).toBe(0);
    expect(s.client.timeout).toBe(60000);
    const spy = vi.spyOn(s.client.responses, "create");
    await runLoop("q", { client: s.client, exec: stubExec().exec });
    expect(spy).toHaveBeenCalledTimes(2);
    for (const call of spy.mock.calls) {
      expect(call[1]).toMatchObject({ maxRetries: 0, timeout: 60000 });
      expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
    }
  });
  it("SDK-02 500 x2 gives 2 fetches then ERROR_PROVIDER", async () => {
    const { r, s } = await run([httpError(500), httpError(500), submitStep()]);
    expect([r.state, s.count, r.counters.retries]).toEqual(["ERROR_PROVIDER", 2, 1]);
  });
  it("SDK-02 500 then 200 gives 2 fetches and continues", async () => {
    const { r, s } = await run([httpError(503), resolveStep(), submitStep()]);
    expect([r.state, s.count]).toEqual(["COMPLETED", 3]);
    expect(r.counters.retries).toBe(1);
  });
  it.each([
    [408, "ERROR_PROVIDER"],
    [409, "ERROR_PROVIDER"],
    [429, "ERROR_RATE_LIMIT"],
    [401, "ERROR_AUTH"],
    [403, "ERROR_AUTH"],
    [404, "ERROR_PROVIDER"],
    [400, "ERROR_BAD_REQUEST"],
  ])("SDK-02 HTTP %i gives exactly 1 fetch (%s)", async (status, state) => {
    const { r, s } = await run([httpError(status), submitStep()]);
    expect([r.state, s.count]).toEqual([state, 1]);
  });
  it("SDK-02 connection error gives 1 fetch", async () => {
    const { r, s } = await run([{ kind: "network" }, submitStep()]);
    expect([r.state, s.count, r.error?.kind]).toEqual(["ERROR_AMBIGUOUS", 1, "NETWORK"]);
  });
});

describe("INC completeness gate (requirements 4.9; design §6, §8)", () => {
  const lastBodyHasOutput = (s: Scripted) => s.rawBodies.some((b) => b.includes("function_call_output"));
  it("INC-01 outer incomplete + item completed: terminal, nothing sent back", async () => {
    const { r, s } = await run([ok(response([fnCall("resolve_establishment", {})], { status: "incomplete" })), submitStep()]);
    expect([r.state, r.reason, s.count]).toEqual(["NARRATIVE_INCOMPLETE", "OUTER_STATUS_NOT_COMPLETED", 1]);
    expect(lastBodyHasOutput(s)).toBe(false);
  });
  it("INC-02 outer completed + item incomplete: terminal", async () => {
    const { r, s } = await run([ok(response([fnCall("resolve_establishment", {}, { status: "incomplete" })])), submitStep()]);
    expect([r.state, r.reason, s.count]).toEqual(["NARRATIVE_INCOMPLETE", "ITEM_STATUS_NOT_COMPLETED", 1]);
  });
  it("INC-03 outer completed + item status missing: terminal", async () => {
    const item = fnCall("resolve_establishment", {});
    delete item["status"];
    const { r, s } = await run([ok(response([item])), submitStep()]);
    expect([r.state, r.reason, s.count]).toEqual(["NARRATIVE_INCOMPLETE", "ITEM_STATUS_NOT_COMPLETED", 1]);
  });
  it("INC-04 completed graph-tool call with unparseable arguments: terminal ARGUMENTS_UNPARSEABLE, no repair, nothing executed", async () => {
    const { r, s, exec } = await run([ok(response([fnCall("resolve_establishment", '{"event_id": "E-HELENE')])), submitStep()]);
    expect([r.state, r.reason, s.count, r.counters.repairs, exec.calls]).toEqual(["NARRATIVE_INCOMPLETE", "ARGUMENTS_UNPARSEABLE", 1, 0, 0]);
    expect(lastBodyHasOutput(s)).toBe(false);
  });
  it("INC-05 submit_finding unparseable / schema-invalid / valid", async () => {
    const unparse = await run([ok(response([fnCall("submit_finding", '{"headline": "x')])), submitStep()]);
    expect([unparse.r.state, unparse.s.count]).toEqual(["NARRATIVE_INCOMPLETE", 1]);
    const invalid = await run([ok(response([fnCall("submit_finding", { headline: "only" })])), submitStep()]);
    expect([invalid.r.state, invalid.r.reason, invalid.s.count]).toEqual(["NARRATIVE_INVALID", "FINDING_SCHEMA_INVALID", 1]);
    const valid = await run([submitStep(), submitStep()]);
    expect([valid.r.state, valid.s.count, valid.r.counters.submits]).toEqual(["COMPLETED", 1, 1]);
  });
  it("a response with no function call is NARRATIVE_INVALID", async () => {
    const { r, s } = await run([ok(response([{ type: "message", role: "assistant", content: [] }])), submitStep()]);
    expect([r.state, r.reason, s.count]).toEqual(["NARRATIVE_INVALID", "NO_FINDING", 1]);
  });
});

describe("tool handling (O-10..O-14)", () => {
  it("O-10 invalid arguments: error returned to the model as data, loop continues, repair counted", async () => {
    const { r, s, exec } = await run([badArgsStep(), submitStep()]);
    expect([r.state, r.counters.repairs, exec.calls, s.count]).toEqual(["COMPLETED", 1, 0, 2]);
    const out = (s.bodies[1] as { input: { type?: string; output?: string }[] }).input.find((i) => i.type === "function_call_output");
    expect(out?.output).toMatch(/INVALID_ARGUMENTS/);
  });
  it("O-11 unknown tool write_cypher: rejected, nothing executed, loop continues, no repair spent", async () => {
    const { r, exec } = await run([ok(response([fnCall("write_cypher", { q: "CREATE (n)" })])), submitStep()]);
    expect([r.state, exec.calls, r.counters.repairs, r.counters.tools]).toEqual(["COMPLETED", 0, 0, 0]);
    expect(r.registry.calls[0]?.error?.code).toBe("UNKNOWN_TOOL");
  });
  it("O-12 tool error: a Relate failure goes back to the model as data", async () => {
    const s = scripted([resolveStep(), submitStep()]);
    const r = await runLoop("q", { client: s.client, exec: async () => Promise.reject(new Error("statement timeout")) });
    expect(r.state).toBe("COMPLETED");
    expect(r.registry.calls[0]?.error?.code).toBe("QUERY_FAILED");
    expect(JSON.stringify(s.bodies[1])).toMatch(/statement timeout/);
  });
  it("O-13 a finding that fails the schema is NARRATIVE_INVALID with no repair dispatch", async () => {
    const { r, s } = await run([submitStep({ ...validFinding(), answer_scope: "EVERYTHING" }), submitStep()]);
    expect([r.state, s.count]).toEqual(["NARRATIVE_INVALID", 1]);
  });
  it("O-14 the 7th graph call is refused with 'submit now'; the 8th request is forced to submit_finding", async () => {
    const calls = [1, 2, 3, 4, 5, 6, 7].map(() => resolveStep());
    const { r, s, exec } = await run([...calls, submitStep()]);
    expect([r.state, exec.calls, r.counters.tools, s.count]).toEqual(["COMPLETED", 6, 6, 8]);
    expect(r.registry.calls[6]?.error?.code).toBe("TOOL_BUDGET_EXHAUSTED");
    expect(JSON.stringify(s.bodies[7])).toMatch(/call submit_finding now/);
    expect(toolChoice(s.bodies[7] as Record<string, unknown>)).toEqual({ type: "function", name: "submit_finding" });
    expect(s.bodies.slice(0, 7).every((b) => toolChoice(b) === "auto")).toBe(true);
  });
});

describe("O-15 usage logging and secrets", () => {
  it("records model, tokens, latency and cost per request; the key is in no body and no result", async () => {
    const { r, s } = await run([ok(response([fnCall("resolve_establishment", { event_id: "E-HELENE-2024", duns: null, fei: null, address_contains: null })], { usage: USAGE(10000, 1000) })), submitStep()]);
    expect(r.requests[0]).toMatchObject({ model: "gpt-6-luna", inputTokens: 10000, outputTokens: 1000, costNano: 1_500_000, ledgerState: "RECONCILED" });
    expect(typeof r.requests[0]?.ms).toBe("number");
    expect(s.rawBodies.join("")).not.toContain(TEST_KEY);
    expect(JSON.stringify(r)).not.toContain(TEST_KEY);
    expect(s.headers[0]?.get("authorization")).toBe(`Bearer ${TEST_KEY}`);
  });
});

describe("O-16 strict tool schemas", () => {
  it("every tool is strict, closed, with all properties required", () => {
    expect(TOOL_DEFS).toHaveLength(6);
    for (const t of TOOL_DEFS) {
      const p = t.parameters as { additionalProperties: boolean; properties: object; required: string[] };
      expect(t.strict).toBe(true);
      expect(p.additionalProperties).toBe(false);
      expect([...p.required].sort()).toEqual(Object.keys(p.properties).sort());
    }
  });
});

describe("O-09 / O-17 key and cancel", () => {
  it("O-09 no key: NO_KEY with zero requests; the environment helper returns null", async () => {
    expect(createClientFromEnv({})).toBeNull();
    expect(createClientFromEnv({ OPENAI_API_KEY: "  " })).toBeNull();
    const r = await runLoop("q", { client: null });
    expect([r.state, r.requests.length]).toEqual(["NO_KEY", 0]);
  });
  it("O-17 cancel mid-request: CANCELLED, no further request", async () => {
    const s = scripted([{ kind: "hang" }, submitStep()]);
    const ac = new AbortController();
    const p = runLoop("q", { client: s.client, exec: stubExec().exec, signal: ac.signal });
    await new Promise((res) => setTimeout(res, 20));
    ac.abort();
    const r = await p;
    expect([r.state, s.count]).toEqual(["CANCELLED", 1]);
    expect(r.ledger.requests[0]?.state).toBe("AMBIGUOUS");
  });
  it("an already-aborted signal makes no request", async () => {
    const s = scripted([submitStep()]);
    const ac = new AbortController();
    ac.abort();
    const r = await runLoop("q", { client: s.client, signal: ac.signal });
    expect([r.state, s.count]).toEqual(["CANCELLED", 0]);
  });
});

describe("BUD budgets (requirement 4.6)", () => {
  it("BUD-01 a 5xx retry consumes an attempt and re-reserves the same body", async () => {
    const { r, s } = await run([httpError(502), resolveStep(), submitStep()]);
    expect(r.counters.attempts).toBe(3);
    expect(s.rawBodies[0]).toBe(s.rawBodies[1]);
    expect(r.ledger.requests[0]?.reservedNano).toBe(r.ledger.requests[1]?.reservedNano);
    expect(r.ledger.requests[0]?.state).toBe("FAILED");
  });
  it("BUD-02 an argument repair consumes an attempt", async () => {
    const { r } = await run([badArgsStep(), submitStep()]);
    expect([r.counters.attempts, r.counters.repairs]).toEqual([2, 1]);
  });
  it("BUD-03 two repairs plus six requested tool calls cannot all fit: 5 tools execute, the 8th attempt is the forced submit", async () => {
    const steps = [badArgsStep(), badArgsStep(), resolveStep(), resolveStep(), resolveStep(), resolveStep(), resolveStep(), submitStep()];
    const { r, s, exec } = await run(steps);
    expect([r.state, exec.calls, r.counters.repairs, s.count]).toEqual(["COMPLETED", 5, 2, 8]);
    expect(toolChoice(s.bodies[7] as Record<string, unknown>)).toEqual({ type: "function", name: "submit_finding" });
  });
  it("BUD-03b forced 8th attempt returns a non-submit call: BUDGET_EXHAUSTED, panels kept, no ninth dispatch", async () => {
    const { r, s } = await run([...[1, 2, 3, 4, 5, 6, 7].map(() => resolveStep()), resolveStep(), submitStep()]);
    expect([r.state, r.reason, s.count]).toEqual(["BUDGET_EXHAUSTED", "ATTEMPTS_EXHAUSTED", 8]);
    expect(r.registry.calls.length).toBeGreaterThan(0);
  });
  it("BUD-03b forced 8th attempt hits a 5xx with the retry already used: ERROR_PROVIDER, no ninth dispatch", async () => {
    const { r, s } = await run([httpError(500), ...[1, 2, 3, 4, 5, 6].map(() => resolveStep()), httpError(500), submitStep()]);
    expect(s.count).toBe(8);
    expect(r.state).toBe("ERROR_PROVIDER");
    expect(r.counters.retries).toBe(1);
  });
  it("BUD-03b 5xx on the 7th attempt retries into the 8th slot, which is forced and is the last", async () => {
    const { r, s } = await run([...[1, 2, 3, 4, 5, 6].map(() => resolveStep()), httpError(500), submitStep()]);
    expect([r.state, s.count]).toEqual(["COMPLETED", 8]);
    expect(toolChoice(s.bodies[7] as Record<string, unknown>)).toEqual({ type: "function", name: "submit_finding" });
  });
  it("BUD-05 a third argument error is NARRATIVE_INVALID(ARGUMENT_REPAIRS_EXHAUSTED)", async () => {
    const { r, s } = await run([badArgsStep(), badArgsStep(), badArgsStep(), submitStep()]);
    expect([r.state, r.reason, r.counters.repairs, s.count]).toEqual(["NARRATIVE_INVALID", "ARGUMENT_REPAIRS_EXHAUSTED", 2, 3]);
  });
  it("BODY-01 no request body contains prompt_cache_options, prompt_cache_retention, service_tier or background", async () => {
    const { s } = await run([httpError(500), ...[1, 2, 3, 4, 5, 6, 7].map(() => resolveStep()), submitStep()]);
    expect(s.count).toBe(8);
    for (const raw of s.rawBodies) for (const k of FORBIDDEN_BODY_KEYS) expect(raw).not.toContain(`"${k}"`);
  });
  it("BUD-04 property: no ninth dispatch, and no counter exceeds its limit, under random 5xx / repair / tool sequences", async () => {
    let seed = 0x9e3779b9;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const makers: (() => Step)[] = [
      () => httpError(500), () => resolveStep(), () => resolveStep(), () => resolveStep(), () => discoverStep(), () => badArgsStep(),
      () => ok(response([fnCall("write_cypher", {})])), () => submitStep(),
    ];
    let completed = 0;
    for (let i = 0; i < 150; i++) {
      const steps = Array.from({ length: 14 }, () => (makers[Math.floor(rnd() * makers.length)] as () => Step)());
      const { r, s } = await run(steps);
      expect(s.count).toBeLessThanOrEqual(8);
      expect(r.counters.attempts).toBe(s.count);
      expect(r.counters.tools).toBeLessThanOrEqual(6);
      expect(r.counters.repairs).toBeLessThanOrEqual(2);
      expect(r.counters.retries).toBeLessThanOrEqual(1);
      expect(r.counters.submits).toBeLessThanOrEqual(1);
      const l = r.ledger;
      expect(l.committedNano).toBe(l.reservedLiabilityNano + l.reconciledActualNano);
      if (r.state === "COMPLETED") completed++;
    }
    expect(completed).toBeGreaterThan(0);
  }, 60_000);
});

describe("cost, overrun and deadline paths", () => {
  it("refuses before any dispatch when the ceiling cannot admit the first reservation", async () => {
    const { r, s } = await run([submitStep()], { ceilingNano: 1000 });
    expect([r.state, s.count]).toEqual(["COST_CEILING", 0]);
  });
  it("COST-04 a 5xx retry is refused when its reservation would exceed the ceiling", async () => {
    const probe = await run([httpError(404)]);
    const one = probe.r.ledger.requests[0]?.reservedNano ?? 0;
    const { r, s } = await run([httpError(500), resolveStep()], { ceilingNano: Math.floor(one * 1.5) });
    expect([r.state, s.count, r.counters.retries]).toEqual(["COST_CEILING", 1, 1]);
  });
  it("the default 0.12 ceiling admits a whole 8-attempt run", async () => {
    const { r } = await run([...[1, 2, 3, 4, 5, 6, 7].map(() => resolveStep()), submitStep()], { ceilingNano: usdToNano(0.12) });
    expect(r.state).toBe("COMPLETED");
  });
  it("an actual cost above the reservation records an overrun and stops dispatch", async () => {
    const huge = { ...USAGE(5_000_000, 10) };
    const { r, s } = await run([ok(response([fnCall("resolve_establishment", {})], { usage: huge })), submitStep()]);
    expect([r.state, s.count, r.ledger.requests[0]?.state]).toEqual(["COST_OVERRUN", 1, "OVERRUN"]);
  });
  it("unclassified usage keeps the reservation and the investigation continues while the ledger admits it", async () => {
    const { r, s } = await run([ok(response([fnCall("resolve_establishment", RESOLVE)], { usage: undefined })), submitStep()]);
    expect([r.state, s.count, r.ledger.requests[0]?.state]).toEqual(["COMPLETED", 2, "UNCLASSIFIED"]);
    expect(r.ledger.unclassifiedNano).toBe(r.ledger.requests[0]?.reservedNano);
  });
  it("the 120 s deadline ends the investigation with TIMED_OUT and no further dispatch", async () => {
    let t = 1_000;
    const s = scripted([ok(response([fnCall("resolve_establishment", RESOLVE)]), 121_000), submitStep()], (ms) => (t += ms));
    const r = await runLoop("q", { client: s.client, exec: stubExec().exec, now: () => t });
    expect([r.state, s.count]).toEqual(["TIMED_OUT", 1]);
  });
  it("passes min(60 s, remaining deadline) as the request timeout", async () => {
    const s = scripted([submitStep()]);
    const spy = vi.spyOn(s.client.responses, "create");
    await runLoop("q", { client: s.client, now: () => 0 });
    expect(spy.mock.calls[0]?.[1]?.timeout).toBe(60000);
  });
});
const RESOLVE = { event_id: "E-HELENE-2024", duns: null, fei: null, address_contains: null };

describe("usage reconciliation (USG; requirements 4.10, 4.11)", () => {
  const U = (it: number, o: { cr?: number; w30?: number; w12?: number; ot?: number; cw?: unknown } = {}) => {
    const { cr = 0, w30 = 0, w12 = 0, ot = 0 } = o;
    return {
      input_tokens: it,
      output_tokens: ot,
      input_tokens_details: {
        cached_tokens: cr,
        cache_write_tokens: "cw" in o ? o.cw : w30 + w12,
        cache_write_tokens_details: { ttl_30m_tokens: w30, ttl_12h_tokens: w12 },
      },
    };
  };
  const cost = (u: unknown) => {
    const r = reconcileUsage(u, prices);
    if (r.kind !== "OK") throw new Error(`unclassified: ${r.reasons.join(",")}`);
    return r;
  };
  it("USG-01 all ordinary: $0.0015", () => expect(cost(U(10000, { ot: 1000 })).costNano).toBe(1_500_000));
  it("USG-02 all cached reads: $0.0006", () => expect(cost(U(10000, { cr: 10000, ot: 1000 })).costNano).toBe(600_000));
  it("USG-03 all 30-minute writes: $0.00175", () => expect(cost(U(10000, { w30: 10000, ot: 1000 })).costNano).toBe(1_750_000));
  it("USG-04 mixed: $0.001165", () => {
    const r = cost(U(12000, { cr: 4000, w30: 3000, ot: 500 }));
    expect([r.ordinary, r.costNano]).toEqual([5000, 1_165_000]);
  });
  it("USG-05 12-hour writes priced at $0.25/M and flagged CONFIG_ANOMALY_12H", () => {
    const r = cost(U(12000, { cr: 4000, w30: 3000, w12: 4000 }));
    expect([r.ordinary, r.anomaly12h, r.flag]).toEqual([1000, true, "CONFIG_ANOMALY_12H"]);
    expect(r.costNano).toBe(1000 * 100 + 4000 * 10 + 3000 * 125 + 4000 * 250);
  });
  it("USG-06 long context (300,000 in): categories x2, output x1.5 = $0.046; exactly 272,000 stays short", () => {
    const r = cost(U(300000, { cr: 100000, w30: 50000, ot: 2000 }));
    expect([r.tier, r.costNano]).toEqual(["LONG", 46_000_000]);
    const edge = cost(U(272000));
    expect([edge.tier, edge.costNano]).toEqual(["SHORT", 27_200_000]);
  });
  it.each([
    ["no usage", undefined],
    ["no input_tokens_details", { input_tokens: 10, output_tokens: 1 }],
    ["no cache_write_tokens_details", { input_tokens: 10, output_tokens: 1, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 } }],
    ["ttl_12h missing", { input_tokens: 10, output_tokens: 1, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0, cache_write_tokens_details: { ttl_30m_tokens: 0 } } }],
    ["output_tokens missing", { input_tokens: 10, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0, cache_write_tokens_details: { ttl_30m_tokens: 0, ttl_12h_tokens: 0 } } }],
  ])("USG-07 %s is UNCLASSIFIED, never ordinary", (_n, u) => {
    expect(reconcileUsage(u, prices).kind).toBe("UNCLASSIFIED");
  });
  it.each([
    ["negative cached", U(100, { cr: -1 })],
    ["negative output", U(100, { ot: -5 })],
    ["float tokens", U(100.5)],
    ["categories exceed input", U(100, { cr: 60, w30: 50 })],
    ["ttl sum != cache_write_tokens", U(100, { w30: 10, cw: 20 })],
    ["boolean count", U(true as unknown as number)],
  ])("USG-08 %s is UNCLASSIFIED", (_n, u) => {
    expect(reconcileUsage(u, prices).kind).toBe("UNCLASSIFIED");
  });
  it.each([
    ["absent", undefined],
    ["null", null],
    ["negative", -1],
    ["non-integer", 0.5],
  ])("USG-09 cache_write_tokens %s is UNCLASSIFIED even with valid TTL fields", (_n, cw) => {
    const u = U(1000, { ot: 10 });
    const d = u.input_tokens_details as Record<string, unknown>;
    if (cw === undefined) delete d["cache_write_tokens"];
    else d["cache_write_tokens"] = cw;
    const r = reconcileUsage(u, prices);
    expect(r.kind).toBe("UNCLASSIFIED");
    expect(r.kind === "UNCLASSIFIED" && r.reasons.some((w) => w.includes("cache_write_tokens"))).toBe(true);
  });
  it("USG-09b cache_write_tokens equal to the TTL sum (including 0 = 0 + 0) reconciles", () => {
    expect(reconcileUsage(U(1000, { ot: 10 }), prices).kind).toBe("OK");
    expect(reconcileUsage(U(1000, { w30: 200, w12: 0, ot: 10 }), prices).kind).toBe("OK");
  });
});

describe("cost ledger (LED; requirements 4.11, 4.12)", () => {
  const B = s2Schedule();
  const U = (it: number, o: { cr?: number; w30?: number; w12?: number; ot?: number } = {}) => {
    const { cr = 0, w30 = 0, w12 = 0, ot = 0 } = o;
    return {
      input_tokens: it,
      output_tokens: ot,
      input_tokens_details: { cached_tokens: cr, cache_write_tokens: w30 + w12, cache_write_tokens_details: { ttl_30m_tokens: w30, ttl_12h_tokens: w12 } },
    };
  };
  const ident = (l: CostLedger) => expect(l.committedNano).toBe(l.reservedLiabilityNano + l.reconciledActualNano);
  const ledger = (usd = 0.12) => new CostLedger(usdToNano(usd), prices);

  it("LED-01 .. LED-04 open, reconcile, unclassified, failed and ambiguous", () => {
    const L = ledger();
    L.open(1, B[0] as number);
    const r0 = L.entry(1)?.reservedNano as number;
    expect([L.reservedLiabilityNano, L.committedNano, L.reconciledActualNano]).toEqual([r0, r0, 0]); // LED-01
    ident(L);
    L.complete(1, U(3000, { cr: 1024, w30: 1000, ot: 300 }));
    const a = L.entry(1)?.actualNano as number;
    expect([L.committedNano, L.reservedLiabilityNano, L.reconciledActualNano, L.remainingNano]).toEqual([a, 0, a, L.ceilingNano - a]); // LED-02
    ident(L);
    L.open(2, B[1] as number);
    L.complete(2, { input_tokens: 4000, output_tokens: 200 });
    const r1 = L.entry(2)?.reservedNano as number;
    expect([L.entry(2)?.state, L.unclassifiedNano, L.committedNano]).toEqual(["UNCLASSIFIED", r1, a + r1]); // LED-03
    L.open(3, B[2] as number);
    L.fail(3);
    L.open(4, B[3] as number);
    L.fail(4, true);
    const rest = [2, 3, 4].reduce((n, k) => n + (L.entry(k)?.reservedNano as number), 0);
    expect([L.entry(3)?.state, L.entry(4)?.state, L.committedNano]).toEqual(["FAILED", "AMBIGUOUS", a + rest]); // LED-04
    ident(L);
  });
  it("LED-05 / LED-06 actual above the reservation is an overrun ($0.00225 reserved, $0.0035 actual) and stops dispatch", () => {
    const M = ledger();
    M.open(1, 10000, 2000);
    expect(M.entry(1)?.reservedNano).toBe(2_250_000);
    expect(M.complete(1, U(10000, { w12: 10000, ot: 2000 }))).toBe("OVERRUN");
    expect([M.entry(1)?.actualNano, M.entry(1)?.overrunNano, M.committedNano]).toEqual([3_500_000, 1_250_000, 3_500_000]);
    const next = M.open(2, B[0] as number);
    expect(next).toMatchObject({ ok: false, reason: "STOPPED", stoppedBy: "RESERVATION_OVERRUN" });
    expect(M.entry(2)).toBeUndefined();
    ident(M);
  });
  it("LED-07 usage above the input bound stops dispatch even within cost", () => {
    const N = ledger();
    N.open(1, 10000, 2000);
    expect(N.complete(1, U(10001, { ot: 10 }))).toBe("OVERRUN");
    expect(N.open(2, B[0] as number)).toMatchObject({ ok: false, reason: "STOPPED", stoppedBy: "BOUND_VIOLATED" });
    ident(N);
  });
  it("LED-08 all 8 requests unclassified: committed $0.104704, still within 0.12", () => {
    const W = ledger();
    const admitted = B.map((b, i) => W.open(i + 1, b).ok);
    B.forEach((_b, i) => W.complete(i + 1, { input_tokens: 1 }));
    expect(admitted.every(Boolean)).toBe(true);
    expect(W.committedNano).toBe(104_704_000);
    expect(W.unclassifiedNano).toBe(W.committedNano);
    expect(W.remainingNano).toBeGreaterThan(0);
    ident(W);
  });
  it("LED-09 ceiling 0.10 refuses the 8th unreconciled reservation", () => {
    const V = ledger(0.1);
    expect(B.map((b, i) => V.open(i + 1, b).ok)).toEqual([true, true, true, true, true, true, true, false]);
  });
  it("LED-10 reconciled usage frees budget for later dispatches under the same ceiling", () => {
    const X = ledger(0.1);
    B.slice(0, 7).forEach((b, i) => {
      X.open(i + 1, b);
      X.complete(i + 1, U(5000, { cr: 1024, ot: 200 }));
    });
    expect(X.open(8, B[7] as number).ok).toBe(true);
    expect(X.remainingNano).toBeGreaterThanOrEqual(0);
    ident(X);
  });
  it("LED-11 the identity committed = reserved liability + reconciled actual holds after every transition", () => {
    const L = ledger();
    const seq: (() => void)[] = [
      () => L.open(1, B[0] as number),
      () => L.open(2, B[1] as number),
      () => L.complete(1, U(2000, { ot: 50 })),
      () => L.fail(2, true),
      () => L.open(3, B[2] as number),
      () => L.complete(3, { input_tokens: 1 }),
      () => L.open(4, B[3] as number),
      () => L.complete(4, U(2000, { w30: 500, ot: 50 })),
    ];
    for (const step of seq) {
      step();
      ident(L);
    }
  });
  it("sanity: the bound helper matches the body bound the loop reserves", () => {
    expect(inputBound({ bytes: 1, items: 1, tools: 6 })).toBe(1 + 1024 + 32 + 192);
  });
});
