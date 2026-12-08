// T4.3 regressions: replays of the 4 Luna Plan B outputs (run 20261207T081536Z-a7bfca) through the production loop,
// on the real read-only store. Offline: the replay is an injected fetch. Requirements 4.9, 4.11; design §6, §8.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runLoop, type LoopResult } from "../../server/agent/loop.js";
import { buildPanels } from "../../server/evidence/deterministic.js";
import { EXPECTED_SHA256, openStore } from "../../server/relate/store.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import { ok, scripted } from "./harness.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
interface Fixture {
  _meta: { source_run: string; sanitization: string };
  responses: { id: string; status: string; output: { type: string; name: string; status: string; arguments: string }[] }[];
}
const load = (task: string): Fixture => JSON.parse(readFileSync(new URL(`../fixtures/openai/luna-planb-${task}.json`, import.meta.url), "utf8")) as Fixture;

async function replay(task: string): Promise<{ r: LoopResult; fetches: number; fx: Fixture }> {
  const fx = load(task);
  const s = scripted(fx.responses.map((x) => ok(x)));
  const r = await runLoop(`replay ${task}`, { client: s.client });
  return { r, fetches: s.count, fx };
}

beforeAll(async () => {
  await openStore({ templates: TEMPLATES });
});
afterAll(() => {
  expect(createHash("sha256").update(readFileSync(`${root}data/faultline.rl`)).digest("hex")).toBe(EXPECTED_SHA256);
});

describe("fixtures are sanitized replays", () => {
  it.each(["R1", "B07", "C10", "C11"])("%s: from the Plan B run, no reasoning items, no key or auth material", (task) => {
    const text = readFileSync(new URL(`../fixtures/openai/luna-planb-${task}.json`, import.meta.url), "utf8");
    const fx = JSON.parse(text) as Fixture;
    expect(fx._meta.source_run).toBe("20261207T081536Z-a7bfca");
    expect(fx.responses.flatMap((x) => x.output).every((o) => o.type === "function_call")).toBe(true);
    expect(text).not.toMatch(/sk-[A-Za-z0-9]|Bearer|encrypted_content|"reasoning"/);
  });
});

describe("truncated Luna outputs give NARRATIVE_INCOMPLETE and keep the deterministic panels", () => {
  it.each([
    ["REG-B07-a", "B07"],
    ["REG-C10-a", "C10"],
    ["REG-C11-a", "C11"],
  ])("%s", async (_id, task) => {
    const { r, fetches, fx } = await replay(task);
    // The truncated submit_finding is the last scripted response; the loop stops there and sends nothing after it.
    expect(fetches).toBe(fx.responses.length);
    expect(r.state).toBe("NARRATIVE_INCOMPLETE");
    expect(r.reason).toBe("OUTER_STATUS_NOT_COMPLETED");
    expect(r.finding).toBeNull();
    expect(r.counters.submits).toBe(0);
    expect(r.requests.at(-1)?.responseStatus).toBe("incomplete");
    // Deterministic panels come from the registry, independent of the narrative.
    const panels = buildPanels(r.registry);
    expect(panels.subject).not.toBeNull();
    expect(panels.products).toHaveLength(92);
    expect(panels.facts.length).toBeGreaterThan(0);
  });
});

describe("R1: a completed submit_finding in the retired v4 shape is not a FindingV2", () => {
  it("is NARRATIVE_INVALID after the 4 recorded requests and nothing more", async () => {
    const { r, fetches } = await replay("R1");
    expect([r.state, r.reason, fetches]).toEqual(["NARRATIVE_INVALID", "FINDING_SCHEMA_INVALID", 4]);
    expect(r.counters).toMatchObject({ attempts: 4, tools: 3, submits: 1 });
    expect(buildPanels(r.registry).parties.length).toBeGreaterThan(0);
  });
});
