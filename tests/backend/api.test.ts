// T6.2: HTTP routes, env parsing, loopback defaults, secrets. Requirements 1.3, 13.1, 13.2, 14.3.
// Offline: scripted fetch for the model, stub query executor for the graph. The real store is opened only for the health hash.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_HOST, DEFAULT_PORT, EnvError, parseEnv } from "../../server/config/env.js";
import { createApp, type AppDeps } from "../../server/http/routes.js";
import { InvestigationManager } from "../../server/investigations/manager.js";
import { createLogger } from "../../server/log.js";
import { openStore, storeInfo, type StoreInfo } from "../../server/relate/store.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import { httpError, scripted, stubExec, TEST_KEY } from "../agent/harness.js";
const STORE_PATH = new URL("../../data/faultline.rl", import.meta.url);
let info: StoreInfo;
beforeAll(async () => {
  info = await openStore({ templates: TEMPLATES });
});
function build(over: Partial<AppDeps> & { manager?: InvestigationManager } = {}) {
  const lines: string[] = [];
  const logger = createLogger({ secrets: [TEST_KEY], write: (l) => lines.push(l) });
  const manager = over.manager ?? new InvestigationManager({ client: null, exec: stubExec().exec });
  const app = createApp({ manager, store: () => info, aiConfigured: false, logger, exec: stubExec().exec as never, ...over });
  const post = (path: string, body?: unknown, raw?: string) =>
    app.request(path, { method: "POST", headers: { "content-type": "application/json" }, ...(raw !== undefined || body !== undefined ? { body: raw ?? JSON.stringify(body) } : {}) });
  return { app, manager, lines, post };
}
const startGuided = async (t: ReturnType<typeof build>): Promise<string> => {
  const r = await t.post("/api/investigations", { mode: "guided", guidedId: "G3" });
  expect(r.status).toBe(202);
  const { id } = (await r.json()) as { id: string };
  await t.manager.whenSettled(id);
  return id;
};
describe("S-01 env: only the five allowed variables (13.1)", () => {
  it("defaults, parses, ignores everything else, and names (not echoes) bad values", () => {
    expect(parseEnv({})).toEqual({ apiKey: null, host: DEFAULT_HOST, port: DEFAULT_PORT, storePath: null, maxUsdPerInvestigation: 0.12 });
    const c = parseEnv({ OPENAI_API_KEY: " k ", FAULTLINE_PORT: "6000", FAULTLINE_HOST: "localhost", FAULTLINE_STORE: "/x.rl", FAULTLINE_MAX_USD_PER_INVESTIGATION: "0.5", PORT: "1", HOST: "0.0.0.0" });
    expect(c).toEqual({ apiKey: "k", host: "localhost", port: 6000, storePath: "/x.rl", maxUsdPerInvestigation: 0.5 });
    expect(() => parseEnv({ FAULTLINE_PORT: "99999" })).toThrow(EnvError);
    expect(() => parseEnv({ FAULTLINE_MAX_USD_PER_INVESTIGATION: "-1" })).toThrow(/FAULTLINE_MAX_USD_PER_INVESTIGATION/);
    expect(() => parseEnv({ FAULTLINE_PORT: "abc" })).toThrow(/FAULTLINE_PORT/);
  });
});
describe("S-02 loopback default (13.1)", () => {
  it("listens on 127.0.0.1:5174 unless told otherwise", () => {
    expect([DEFAULT_HOST, DEFAULT_PORT]).toEqual(["127.0.0.1", 5174]);
    expect(parseEnv({ FAULTLINE_HOST: "  " }).host).toBe("127.0.0.1");
  });
});
describe("health (10, 1.3)", () => {
  it("S-05 reports the store hash, relate 1.5.0, ai status and model; no fallback field", async () => {
    const t = build();
    const body = (await (await t.app.request("/api/health")).json()) as Record<string, unknown>;
    const sha = createHash("sha256").update(readFileSync(STORE_PATH)).digest("hex");
    expect(body).toMatchObject({ store: { sha256: sha }, relate: "1.5.0", ai: { status: "not-configured", model: "gpt-6-luna" } });
    expect((body["ai"] as Record<string, unknown>)["prompt_sha256"]).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(body).toLowerCase()).not.toContain("fallback");
    expect(storeInfo().sha256).toBe(sha);
    const ai = (await (await build({ aiConfigured: true }).app.request("/api/health")).json()) as { ai: { status: string } };
    expect(ai.ai.status).toBe("available");
  });
  it("S-05 without a key Guided works and AI ends NO_KEY with no model request", async () => {
    const t = build();
    const g = (await (await t.app.request("/api/guided")).json()) as { guided: { id: string }[] };
    expect(g.guided.map((x) => x.id)).toEqual(["G1", "G2", "G3", "G4"]);
    const id = await startGuided(t);
    expect(t.manager.info(id)?.state).toBe("COMPLETED");
    const r = await t.post("/api/investigations", { mode: "ai", question: "Who makes these?" });
    expect(r.status).toBe(202);
    const aiId = ((await r.json()) as { id: string }).id;
    await t.manager.whenSettled(aiId);
    expect(t.manager.info(aiId)?.state).toBe("NO_KEY");
  });
});
describe("S-06 bodies validated by Zod (10)", () => {
  it.each([
    ["not json", undefined, "{nope"],
    ["unknown mode", { mode: "x" }, undefined],
    ["unknown guided id", { mode: "guided", guidedId: "G9" }, undefined],
    ["extra key", { mode: "guided", guidedId: "G1", cypher: "MATCH (n) RETURN n" }, undefined],
    ["empty question", { mode: "ai", question: "   " }, undefined],
    ["question over 500", { mode: "ai", question: "a".repeat(501) }, undefined],
    ["wrong type", { mode: "ai", question: 7 }, undefined],
  ])("400 for %s", async (_n, body, raw) => {
    const t = build();
    const r = await t.post("/api/investigations", body, raw);
    expect(r.status).toBe(400);
    expect(t.manager.activeId).toBeNull();
  });
  it("accepts a 500-character question", async () => {
    const t = build();
    expect((await t.post("/api/investigations", { mode: "ai", question: "a".repeat(500) })).status).toBe(202);
  });
});
describe("investigation routes (10, 12.3)", () => {
  it("409 while one is active, then id-tagged SSE replay, graph and entity from the registry only", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const manager = new InvestigationManager({ client: null, exec: async () => (await gate, []) });
    const t = build({ manager });
    const first = await t.post("/api/investigations", { mode: "guided", guidedId: "G1" });
    const id = ((await first.json()) as { id: string }).id;
    const second = await t.post("/api/investigations", { mode: "guided", guidedId: "G2" });
    expect(second.status).toBe(409);
    expect(((await second.json()) as { error: { activeId: string } }).error.activeId).toBe(id);
    release();
    await t.manager.whenSettled(id);
    const sse = await t.app.request(`/api/investigations/${id}/events`);
    expect(sse.headers.get("content-type")).toContain("text/event-stream");
    const text = await sse.text();
    const datas = [...text.matchAll(/^data: (.*)$/gm)].map((m) => JSON.parse(m[1] as string) as { id: string });
    expect(datas.length).toBeGreaterThan(2);
    expect(datas.every((d) => d.id === id)).toBe(true);
    expect([...text.matchAll(/^id: (.*)$/gm)].every((m) => (m[1] as string).startsWith(`${id}:`))).toBe(true);
    expect(text).toContain("event: done");
    // resume after the last event: nothing but the (closed) stream
    const resumed = await (await t.app.request(`/api/investigations/${id}/events`, { headers: { "last-event-id": `${id}:999` } })).text();
    expect(resumed).toBe("");
    const g = (await (await t.app.request(`/api/investigations/${id}/graph`)).json()) as { id: string; nodes: unknown[]; edges: unknown[] };
    expect(g).toMatchObject({ id, nodes: [], edges: [] });
    expect((await t.app.request(`/api/investigations/${id}/entities/not-an-element`)).status).toBe(404);
  });
  it("404 for unknown ids and routes; cancel is 202", async () => {
    const t = build();
    for (const p of ["events", "graph", "entities/x"]) expect((await t.app.request(`/api/investigations/NOPE/${p}`)).status).toBe(404);
    expect((await t.post("/api/investigations/NOPE/cancel")).status).toBe(404);
    expect((await t.app.request("/api/nothing")).status).toBe(404);
    const id = await startGuided(t);
    const c = await t.post(`/api/investigations/${id}/cancel`);
    expect(c.status).toBe(202);
    expect(await c.json()).toEqual({ id, cancelled: false });
  });
  it("cancels an active AI investigation", async () => {
    const s = scripted([{ kind: "hang" }]);
    const manager = new InvestigationManager({ client: s.client, exec: stubExec().exec });
    const t = build({ manager, aiConfigured: true });
    const r = await t.post("/api/investigations", { mode: "ai", question: "q" });
    const id = ((await r.json()) as { id: string }).id;
    const c = await t.post(`/api/investigations/${id}/cancel`);
    expect(c.status).toBe(202);
    await manager.whenSettled(id);
    expect(manager.info(id)?.state).toBe("CANCELLED");
  });
  it("product names: 400 for a bad NDC, 409 when no site is resolved", async () => {
    const t = build();
    const id = await startGuided(t);
    expect((await t.post(`/api/investigations/${id}/products/abc/names`)).status).toBe(400);
    expect((await t.post(`/api/investigations/${id}/products/12345-678/names`)).status).toBe(409);
  });
});
describe("S-04 the key never appears in logs, SSE, traces or responses (13.2)", () => {
  it("scans everything with a dummy key, including a provider error that echoes it", async () => {
    const s = scripted([httpError(401, "invalid_api_key", `Incorrect API key provided: ${TEST_KEY}`)]);
    const manager = new InvestigationManager({ client: s.client, exec: stubExec().exec });
    const t = build({ manager, aiConfigured: true });
    const r = await t.post("/api/investigations", { mode: "ai", question: "q" });
    const id = ((await r.json()) as { id: string }).id;
    await manager.whenSettled(id);
    const out = [
      await (await t.app.request(`/api/investigations/${id}/events`)).text(),
      JSON.stringify(manager.trace(id)),
      await (await t.app.request("/api/health")).text(),
      await (await t.app.request(`/api/investigations/${id}/graph`)).text(),
      t.lines.join("\n"),
    ].join("\n");
    expect(manager.info(id)?.state).toBe("ERROR_AUTH");
    expect(t.lines.length).toBeGreaterThan(0);
    expect(out).not.toContain(TEST_KEY);
    expect(out).not.toContain("DO-NOT-LEAK");
  });
  it("the logger redacts the exact configured key even when it is not key-shaped", () => {
    const lines: string[] = [];
    createLogger({ secrets: ["hunter2-secret"], write: (l) => lines.push(l) }).log("info", "x", { note: "value hunter2-secret here" });
    expect(lines.join("")).not.toContain("hunter2-secret");
    expect(JSON.parse(lines[0] as string)).toMatchObject({ level: "info", event: "x" });
  });
});
describe("S-08 / S-09 static hosting stays inside its root", () => {
  it("serves files and the SPA fallback, refuses traversal, keeps /api unshadowed", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fl-static-"));
    writeFileSync(join(dir, "index.html"), "<html>app</html>");
    writeFileSync(join(dir, "app.js"), "console.log(1)");
    writeFileSync(join(dir, "..", "fl-secret.txt"), "top secret");
    const t = build({ staticDir: dir });
    expect(await (await t.app.request("/")).text()).toBe("<html>app</html>");
    expect(await (await t.app.request("/some/route")).text()).toBe("<html>app</html>");
    const js = await t.app.request("/app.js");
    expect(js.headers.get("content-type")).toContain("javascript");
    for (const p of ["/..%2Ffl-secret.txt", "/%2e%2e/fl-secret.txt", "/missing.js"]) {
      const r = await t.app.request(p);
      expect(await r.text()).not.toContain("top secret");
      expect(r.status).toBe(404);
    }
    expect((await t.app.request("/api/nothing")).headers.get("content-type")).toContain("json");
  });
});
