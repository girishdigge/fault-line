// Shared helper for the offline e2e suite: the production app (routes, manager, loop, tools, real read-only store)
// served on a loopback ephemeral port, with the model replaced by a scripted `fetch` inside the real OpenAI SDK client.
// No key, no network beyond 127.0.0.1.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { EXPLORE_TEMPLATES } from "../../server/explore/templates.js";
import { GRAPH_TEMPLATES } from "../../server/evidence/graph.js";
import { createApp } from "../../server/http/routes.js";
import { InvestigationManager, type ManagerOptions } from "../../server/investigations/manager.js";
import { createLogger } from "../../server/log.js";
import { EXPECTED_SHA256, openStore, storeInfo } from "../../server/relate/store.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import { scripted, TEST_KEY, type Scripted, type Step } from "../agent/harness.js";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const STORE_FILE = `${ROOT}data/faultline.rl`;
export const storeHash = (): string => createHash("sha256").update(readFileSync(STORE_FILE)).digest("hex");
export { EXPECTED_SHA256, TEST_KEY };

/** Extra template used only to prove the open store refuses writes. */
export const WRITE_PROBE = "__write_probe";

export async function openRealStore(): Promise<void> {
  await openStore({ templates: { ...TEMPLATES, ...GRAPH_TEMPLATES, ...EXPLORE_TEMPLATES, [WRITE_PROBE]: "CREATE (:E2eWriteProbe {x: 1})" } });
}

export interface Stack {
  base: string;
  manager: InvestigationManager;
  script: Scripted | null;
  logs: string[];
  close(): Promise<void>;
}

/** Start the app. `steps` scripts the model; omitted means no key (Guided only, AI ends NO_KEY). */
export async function startStack(steps?: Step[], opts: Partial<ManagerOptions> = {}, onAdvance?: (ms: number) => void): Promise<Stack> {
  const script = steps ? scripted(steps, onAdvance) : null;
  const logs: string[] = [];
  const logger = createLogger({ secrets: [TEST_KEY], write: (l) => logs.push(l) });
  const manager = new InvestigationManager({ client: script?.client ?? null, ...opts });
  const app = createApp({ manager, store: storeInfo, aiConfigured: script !== null, logger });
  const server = await new Promise<ReturnType<typeof serve>>((resolve) => {
    const s = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 }, () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  return {
    base: `http://127.0.0.1:${port}`,
    manager,
    script,
    logs,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export interface Sse {
  event: string;
  data: Record<string, unknown>;
}

export async function post(base: string, path: string, body?: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  const r = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: r.status, json: (await r.json()) as Record<string, unknown> };
}

export async function getJson<T = Record<string, unknown>>(base: string, path: string): Promise<T> {
  return (await (await fetch(`${base}${path}`)).json()) as T;
}

export async function events(base: string, id: string, lastEventId?: string): Promise<{ raw: string; list: Sse[] }> {
  const r = await fetch(`${base}/api/investigations/${id}/events`, lastEventId ? { headers: { "last-event-id": lastEventId } } : {});
  const raw = await r.text();
  const list = [...raw.matchAll(/^event: (.*)\ndata: (.*)$/gm)].map((m) => ({ event: m[1] as string, data: JSON.parse(m[2] as string) as Record<string, unknown> }));
  return { raw, list };
}

/** Start an investigation over HTTP and wait for it to settle. */
export async function runInvestigation(stack: Stack, body: unknown): Promise<{ id: string; list: Sse[]; raw: string; final: Record<string, unknown> }> {
  const r = await post(stack.base, "/api/investigations", body);
  if (r.status !== 202) throw new Error(`start refused: ${r.status} ${JSON.stringify(r.json)}`);
  const id = r.json["id"] as string;
  await stack.manager.whenSettled(id);
  const e = await events(stack.base, id);
  const done = e.list.find((x) => x.event === "done");
  return { id, list: e.list, raw: e.raw, final: done?.data ?? {} };
}

export const eventOf = (list: Sse[], name: string): Record<string, unknown> | undefined => list.filter((x) => x.event === name).at(-1)?.data;
