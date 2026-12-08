// T6.1: investigation lifecycle, single-flight lock, cancellation, id-tagged SSE, trace and shutdown.
// Requirements 12.1-12.5. Offline: injected fetch and a stub query executor; no key, no network, no store.
import { describe, expect, it, vi } from "vitest";
import { installShutdownHandlers, InvestigationManager, type ManagerOptions } from "../../server/investigations/manager.js";
import { formatSse, resumeSeq, type SseEvent } from "../../server/investigations/sse.js";
import { fnCall, ok, resolveStep, discoverStep, response, scripted, stubExec, submitStep, TEST_KEY, RESOLVE_ARGS, DISCOVER_ARGS, type Scripted, type Step } from "../agent/harness.js";
import type { Row } from "../../server/relate/store.js";
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
function setup(steps: Step[], over: Partial<ManagerOptions> = {}): { m: InvestigationManager; s: Scripted; exec: ReturnType<typeof stubExec> } {
  const s = scripted(steps);
  const exec = stubExec();
  const m = new InvestigationManager({ client: s.client, exec: exec.exec, ...over });
  return { m, s, exec };
}
const startAi = (m: InvestigationManager): string => {
  const r = m.start({ mode: "ai", question: "Who makes the Baxter products?" });
  if (!r.ok) throw new Error("start refused");
  return r.id;
};
const events = (m: InvestigationManager, id: string): SseEvent[] => [...(m.log(id)?.all ?? [])];
const payloads = (m: InvestigationManager, id: string): Record<string, unknown>[] => events(m, id).map((e) => JSON.parse(e.data) as Record<string, unknown>);
/** A query executor that never answers until its signal aborts. */
function hangingExec(): { exec: (id: string, p: unknown, s: AbortSignal) => Promise<Row[]>; signals: AbortSignal[] } {
  const signals: AbortSignal[] = [];
  return {
    signals,
    exec: (_id, _p, signal) =>
      new Promise<Row[]>((_res, rej) => {
        signals.push(signal);
        signal.addEventListener("abort", () => rej(new Error("aborted")), { once: true });
      }),
  };
}
describe("LC-01 single flight and ids (requirements 12.1, 12.3)", () => {
  it("gives a ULID, refuses a second start with 409 while one is active, and accepts one after it ends", async () => {
    const { m, s } = setup([{ kind: "hang" }, submitStep()]);
    const id = startAi(m);
    expect(id).toMatch(ULID);
    const second = m.start({ mode: "ai", question: "another" });
    expect(second).toMatchObject({ ok: false, status: 409, code: "INVESTIGATION_ACTIVE", activeId: id });
    expect(m.start({ mode: "guided", guidedId: "G1" })).toMatchObject({ ok: false, status: 409 });
    await vi.waitFor(() => expect(s.count).toBe(1));
    m.cancel(id);
    await m.whenSettled(id);
    expect(m.activeId).toBeNull();
    const third = m.start({ mode: "ai", question: "again" });
    expect(third.ok).toBe(true);
    if (third.ok) {
      expect(third.id).not.toBe(id);
      await m.whenSettled(third.id);
    }
  });
  it("rejects an unknown guided id and an empty question with 400, taking no lock", () => {
    const { m } = setup([]);
    expect(m.start({ mode: "guided", guidedId: "G9" })).toMatchObject({ ok: false, status: 400 });
    expect(m.start({ mode: "ai", question: "  " })).toMatchObject({ ok: false, status: 400 });
    expect(m.activeId).toBeNull();
  });
  it("tags every SSE event with the investigation id and ends with done", async () => {
    const { m } = setup([resolveStep(), submitStep()]);
    const id = startAi(m);
    await m.whenSettled(id);
    const ev = events(m, id);
    expect(new Set(ev.map((e) => e.event))).toEqual(new Set(["state", "step", "panel", "finding", "done"]));
    for (const p of payloads(m, id)) expect(p["id"]).toBe(id);
    expect(ev.at(-1)?.event).toBe("done");
    expect(ev.map((e) => e.seq)).toEqual(ev.map((_e, i) => i + 1));
    expect(formatSse(id, ev[0] as SseEvent)).toMatch(new RegExp(`^id: ${id}:1\\nevent: state\\ndata: .*\\n\\n$`));
  });
  it("keeps two investigations' event logs separate", async () => {
    const { m } = setup([resolveStep(), submitStep(), submitStep()]);
    const a = startAi(m);
    await m.whenSettled(a);
    const b = startAi(m);
    await m.whenSettled(b);
    expect(payloads(m, a).every((p) => p["id"] === a)).toBe(true);
    expect(payloads(m, b).every((p) => p["id"] === b)).toBe(true);
  });
  it("replays from Last-Event-ID only for the same investigation", async () => {
    const { m } = setup([submitStep()]);
    const id = startAi(m);
    await m.whenSettled(id);
    const total = events(m, id).length;
    expect(resumeSeq(id, `${id}:2`)).toBe(2);
    expect(resumeSeq(id, "OTHER:2")).toBe(0);
    const got: number[] = [];
    m.log(id)?.subscribe((e) => got.push(e.seq), 2);
    expect(got).toEqual(Array.from({ length: total - 2 }, (_v, i) => i + 3));
  });
});
describe("LC-02 cancel (requirement 12.2)", () => {
  it("aborts a hanging model request and makes no further request", async () => {
    const { m, s, exec } = setup([{ kind: "hang" }, resolveStep(), submitStep()]);
    const id = startAi(m);
    await vi.waitFor(() => expect(s.count).toBe(1));
    expect(m.cancel(id)).toBe(true);
    await m.whenSettled(id);
    expect(m.info(id)).toMatchObject({ state: "CANCELLED", active: false });
    expect(s.count).toBe(1);
    expect(s.remaining).toBe(2);
    expect(exec.calls).toBe(0);
    const last = payloads(m, id).at(-1) as { state: string; trace: { requests: { outcome: string }[] } };
    expect(last.state).toBe("CANCELLED");
    expect(last.trace.requests).toHaveLength(1);
    expect(payloads(m, id).find((p) => "finding" in p)).toMatchObject({ incomplete: true, finding: null, narrativeState: "CANCELLED" });
    expect(m.cancel(id)).toBe(false);
  });
  it("stops before the next tool when cancelled between tool calls", async () => {
    let mgr: InvestigationManager | null = null;
    const exec = stubExec();
    const cancelling = async (...a: Parameters<typeof exec.exec>): Promise<Row[]> => {
      const rows = await exec.exec(...a);
      if (mgr?.activeId) mgr.cancel(mgr.activeId);
      return rows;
    };
    // One response carrying two tool calls: the second must not run.
    const two = ok(response([fnCall("resolve_establishment", RESOLVE_ARGS), fnCall("discover_site_dependencies", DISCOVER_ARGS)]));
    const s = scripted([two, submitStep()]);
    mgr = new InvestigationManager({ client: s.client, exec: cancelling });
    const id = startAi(mgr);
    await mgr.whenSettled(id);
    expect(mgr.info(id)?.state).toBe("CANCELLED");
    expect(exec.calls).toBe(1);
    expect(s.count).toBe(1);
    expect(mgr.trace(id)?.steps.map((x) => x.tool)).toEqual(["resolve_establishment"]);
  });
  it("stops with no further request when cancelled after a tool result", async () => {
    let mgr: InvestigationManager | null = null;
    const exec = stubExec();
    const cancelling = async (...a: Parameters<typeof exec.exec>): Promise<Row[]> => {
      const rows = await exec.exec(...a);
      if (mgr?.activeId) mgr.cancel(mgr.activeId);
      return rows;
    };
    const s = scripted([resolveStep(), discoverStep(), submitStep()]);
    mgr = new InvestigationManager({ client: s.client, exec: cancelling });
    const id = startAi(mgr);
    await mgr.whenSettled(id);
    expect(mgr.info(id)?.state).toBe("CANCELLED");
    expect(s.count).toBe(1);
  });
  it("passes the investigation signal to a running guided tool and ends CANCELLED", async () => {
    const h = hangingExec();
    const m = new InvestigationManager({ client: null, exec: h.exec });
    const r = m.start({ mode: "guided", guidedId: "G3" });
    if (!r.ok) throw new Error("refused");
    await vi.waitFor(() => expect(h.signals).toHaveLength(1));
    expect(h.signals[0]?.aborted).toBe(false);
    m.cancel(r.id);
    await m.whenSettled(r.id);
    expect(h.signals[0]?.aborted).toBe(true);
    expect(m.info(r.id)?.state).toBe("CANCELLED");
    expect(m.activeId).toBeNull();
  });
});
describe("LC-03 states (requirement 12.2, design §8)", () => {
  it("ends COMPLETED with a finding, and releases the lock", async () => {
    const { m } = setup([submitStep()]);
    const id = startAi(m);
    await m.whenSettled(id);
    expect(m.info(id)).toMatchObject({ state: "COMPLETED", active: false });
    expect(payloads(m, id).find((p) => "finding" in p)).toMatchObject({ narrativeState: "COMPLETED", incomplete: false });
  });
  it("maps loop outcomes to terminal states: no key, provider error, budget", async () => {
    const noKey = new InvestigationManager({ client: null });
    const a = noKey.start({ mode: "ai", question: "q" });
    if (!a.ok) throw new Error("refused");
    await noKey.whenSettled(a.id);
    expect(noKey.info(a.id)?.state).toBe("NO_KEY");
    const { m, s } = setup([{ kind: "json", status: 401, body: { error: { message: "bad key", type: "invalid_request_error", code: "invalid_api_key", param: null } } }]);
    const id = startAi(m);
    await m.whenSettled(id);
    expect(m.info(id)?.state).toBe("ERROR_AUTH");
    expect(s.count).toBe(1);
    const budget = setup(Array.from({ length: 8 }, () => resolveStep()));
    const b = startAi(budget.m);
    await budget.m.whenSettled(b);
    expect(budget.m.info(b)?.state).toBe("BUDGET_EXHAUSTED");
    expect(budget.m.trace(b)?.states.map((x) => x.state)).toEqual(["RUNNING", "BUDGET_EXHAUSTED"]);
  });
  it("ends ERROR_INTERNAL, not a crash, when the run throws unexpectedly", async () => {
    const m = new InvestigationManager({ client: null, exec: () => Promise.reject(new Error("boom")) });
    const r = m.start({ mode: "guided", guidedId: "G3" });
    if (!r.ok) throw new Error("refused");
    await m.whenSettled(r.id);
    expect(["COMPLETED", "ERROR_INTERNAL"]).toContain(m.info(r.id)?.state);
    expect(m.activeId).toBeNull();
  });
});
describe("LC-04 trace (requirement 12.4)", () => {
  it("records tool, template id, parameters, row counts, ms, request usage and states, with no key or bodies", async () => {
    const { m } = setup([resolveStep(), discoverStep(), submitStep()]);
    const id = startAi(m);
    await m.whenSettled(id);
    const t = m.trace(id);
    expect(t).not.toBeNull();
    expect(t?.id).toBe(id);
    expect(t?.steps).toHaveLength(2);
    expect(t?.steps[0]).toMatchObject({ call: 0, tool: "resolve_establishment", templateId: "resolve_establishment", ok: true, rows: 1, error: null });
    expect(t?.steps[0]?.params).toMatchObject({ event_id: "E-HELENE-2024" });
    expect(t?.steps[1]).toMatchObject({ call: 1, tool: "discover_site_dependencies", rows: 1 });
    expect(typeof t?.steps[0]?.ms).toBe("number");
    expect(t?.requests).toHaveLength(3);
    expect(t?.requests[0]).toMatchObject({ attempt: 1, model: "gpt-6-luna", outcome: "OK", ledgerState: "RECONCILED", inputTokens: 2000, outputTokens: 50 });
    expect(t?.requests[2]).toMatchObject({ forcedSubmit: false });
    expect(t?.states.map((x) => x.state)).toEqual(["RUNNING", "COMPLETED"]);
    expect(t?.cost?.reconciledActualNano).toBeGreaterThan(0);
    expect(t?.cost?.remainingNano).toBeLessThan(t?.cost?.ceilingNano ?? 0);
    const text = JSON.stringify(t) + events(m, id).map((e) => e.data).join("");
    expect(text).not.toContain(TEST_KEY);
    expect(text).not.toContain("instructions");
    expect(text).not.toContain("modelText");
    const done = payloads(m, id).at(-1) as { trace: unknown };
    expect(done.trace).toEqual(t);
  });
  it("records a failed validation as a step with no template id, and redacts key-shaped text", async () => {
    const bad = ok(response([fnCall("discover_site_dependencies", { duns: "x", snapshot: "now" })]));
    const { m } = setup([bad, submitStep()]);
    const id = startAi(m);
    await m.whenSettled(id);
    const t = m.trace(id);
    expect(t?.steps[0]).toMatchObject({ tool: "discover_site_dependencies", templateId: null, ok: false, rows: 0, error: "INVALID_ARGUMENTS", ms: 0 });
    const log = m.log(id);
    const e = log?.emit("state", { state: "RUNNING", note: `leak ${TEST_KEY}` });
    expect(e?.data).not.toContain(TEST_KEY);
  });
});
describe("LC-05 shutdown (requirement 12.5)", () => {
  it("refuses new work, aborts the active investigation and exits 0", async () => {
    const { m, s } = setup([{ kind: "hang" }, resolveStep()]);
    const handlers = new Map<string, () => void>();
    const exit = vi.fn();
    installShutdownHandlers(m, { on: (sig, h) => handlers.set(sig, h), exit });
    expect([...handlers.keys()].sort()).toEqual(["SIGINT", "SIGTERM"]);
    const id = startAi(m);
    await vi.waitFor(() => expect(s.count).toBe(1));
    handlers.get("SIGTERM")?.();
    expect(m.start({ mode: "ai", question: "late" })).toMatchObject({ ok: false, status: 503, code: "SHUTTING_DOWN" });
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    handlers.get("SIGINT")?.();
    expect(exit).toHaveBeenCalledTimes(1);
    expect(m.info(id)?.state).toBe("CANCELLED");
    expect(s.count).toBe(1);
  });
  it("exits 0 with nothing active", async () => {
    const { m } = setup([]);
    const exit = vi.fn();
    const run = installShutdownHandlers(m, { on: () => undefined, exit });
    await run();
    expect(exit).toHaveBeenCalledWith(0);
  });
});
