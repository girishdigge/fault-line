// T10.1 structured logs (requirements 12.4, 14.3; design §12; S-04). Offline: scripted fetch, stub executor, dummy key.
import { describe, expect, it } from "vitest";
import { InvestigationManager } from "../../server/investigations/manager.js";
import { attachInvestigationLogging, createLogger, nanoToUsd, stripForbidden } from "../../server/log.js";
import { discoverStep, httpError, resolveStep, scripted, stubExec, submitStep, TEST_KEY } from "../agent/harness.js";
function harness() {
  const lines: string[] = [];
  const logger = createLogger({ secrets: [TEST_KEY], write: (l) => lines.push(l) });
  return { lines, logger, parsed: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>) };
}
async function runAi(steps: Parameters<typeof scripted>[0], exec = stubExec().exec) {
  const h = harness();
  const s = scripted(steps);
  const manager = new InvestigationManager({ client: s.client, exec });
  const r = manager.start({ mode: "ai", question: `question mentioning ${TEST_KEY}` });
  if (!r.ok) throw new Error("start failed");
  const events = manager.log(r.id);
  if (!events) throw new Error("no event log");
  attachInvestigationLogging(h.logger, r.id, events);
  await manager.whenSettled(r.id);
  return { ...h, id: r.id, manager, s };
}
describe("T10.1 JSON log lines", () => {
  it("writes tool, model, cost and state lines with the design §12 fields", async () => {
    const t = await runAi([resolveStep(), discoverStep(), submitStep()]);
    const rows = t.parsed();
    const tool = rows.find((r) => r["kind"] === "tool");
    expect(tool).toMatchObject({ investigation_id: t.id, kind: "tool", tool: "resolve_establishment", state: "OK" });
    expect(typeof tool?.["ms"]).toBe("number");
    expect(typeof tool?.["rows"]).toBe("number");
    const model = rows.filter((r) => r["kind"] === "model");
    expect(model.length).toBeGreaterThanOrEqual(3);
    for (const m of model) {
      expect(m).toMatchObject({ investigation_id: t.id, kind: "model", tokens_in: 2000, tokens_out: 50, state: "RECONCILED" });
      expect(typeof m["usd"]).toBe("number");
      expect(typeof m["ms"]).toBe("number");
    }
    expect(rows.find((r) => r["kind"] === "cost")).toBeDefined();
    expect(rows.at(-1)).toMatchObject({ kind: "state", investigation_id: t.id });
  });
  it("logs a Relate error as a warn line and a provider error with its class, never the key or bodies", async () => {
    const failing = async () => {
      throw Object.assign(new Error(`statement timed out ${TEST_KEY}`), { code: "TIMEOUT" });
    };
    const t = await runAi([resolveStep(), httpError(401, "invalid_api_key", `Incorrect API key provided: ${TEST_KEY}`)], failing as never);
    const rows = t.parsed();
    expect(rows.some((r) => r["kind"] === "tool" && r["state"] === "ERROR" && r["level"] === "warn")).toBe(true);
    const all = t.lines.join("\n");
    expect(all).not.toContain(TEST_KEY);
    expect(all).not.toContain("DO-NOT-LEAK");
    expect(all).not.toContain("question mentioning");
    expect(all).not.toContain("instructions");
    expect(rows.at(-1)).toMatchObject({ kind: "state", state: "ERROR_AUTH" });
  });
  it("drops body-like and credential-like fields", () => {
    const h = harness();
    h.logger.log("info", "x", { investigation_id: "a", body: { q: 1 }, input: "q", Authorization: "Bearer z", apiKey: "k", ms: 3 });
    expect(h.parsed()[0]).toMatchObject({ investigation_id: "a", ms: 3 });
    expect(Object.keys(h.parsed()[0] as object).sort()).toEqual(["event", "investigation_id", "level", "ms", "ts"]);
    expect(stripForbidden({ headers: 1, rows: 2 })).toEqual({ rows: 2 });
  });
  it("converts nano-USD to USD", () => {
    expect(nanoToUsd(250_000)).toBe(0.00025);
    expect(nanoToUsd(null)).toBeNull();
  });
});
