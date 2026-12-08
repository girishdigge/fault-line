// Browser-side API mock for UI specs: the server, the model and the network are never involved.
import type { Page } from "@playwright/test";

export const HEALTH = {
  store: { sha256: "cc2b8fb9" + "0".repeat(56), nodes: 47283, relationships: 83085, fingerprint: "ok" },
  relate: "1.5.0",
  ai: { status: "not-configured", model: "gpt-6-luna", prompt_sha256: "x" },
};
export const GUIDED = {
  guided: [
    { id: "G1", title: "The factory behind someone else's label", tools: [] },
    { id: "G2", title: "North Cove declared exposure (snapshot 2024-09-25)", tools: [] },
    { id: "G3", title: "Explore site-exclusion scenario: North Cove", tools: [] },
    { id: "G4", title: "What changed since the snapshot", tools: [] },
  ],
};

export function sse(id: string, events: { event: string; payload: Record<string, unknown> }[]): string {
  return events.map((e, i) => `id: ${id}:${i + 1}\nevent: ${e.event}\ndata: ${JSON.stringify({ ...e.payload, id })}\n\n`).join("");
}
export const step = (call: number, tool: string) => ({ event: "step", payload: { step: { call, tool, templateId: tool, params: {}, ok: true, rows: 3, ms: 12, error: null } } });
export const done = { event: "done", payload: { state: "COMPLETED", reason: null, trace: {} } };

export interface MockOptions {
  /** Ids returned by successive POST /api/investigations. */
  ids: string[];
  /** SSE body per investigation id. */
  streams: Record<string, string>;
  /** Called with the browser's currentId at the moment each start/cancel request arrives. */
  onRequest?: (kind: "start" | "cancel", currentIdInBrowser: string | null, id: string | null) => void;
  /** Graph payload body (without id) per investigation id; default empty. */
  graphs?: Record<string, { nodes: unknown[]; edges: unknown[]; paths?: unknown[] }>;
  /** HTTP status to return from the graph route for an investigation id (simulates a graph-loading failure). */
  graphErrors?: Record<string, number>;
}

export async function mockApi(page: Page, opts: MockOptions): Promise<void> {
  let n = 0;
  const currentId = () => page.evaluate(() => (window as unknown as { __faultLine: { state(): { currentId: string | null } } }).__faultLine.state().currentId);
  await page.route("**/api/health", (r) => r.fulfill({ json: HEALTH }));
  await page.route("**/api/guided", (r) => r.fulfill({ json: GUIDED }));
  await page.route("**/api/investigations", async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    opts.onRequest?.("start", await currentId(), null);
    const id = opts.ids[n++] ?? "UNKNOWN";
    return r.fulfill({ status: 202, json: { id } });
  });
  await page.route(/\/api\/investigations\/[^/]+\/events$/, (r) => {
    const id = /investigations\/([^/]+)\/events/.exec(r.request().url())?.[1] ?? "";
    return r.fulfill({ status: 200, headers: { "content-type": "text/event-stream" }, body: opts.streams[id] ?? "" });
  });
  await page.route(/\/api\/investigations\/[^/]+\/cancel$/, async (r) => {
    const id = /investigations\/([^/]+)\/cancel/.exec(r.request().url())?.[1] ?? null;
    opts.onRequest?.("cancel", await currentId(), id);
    return r.fulfill({ status: 202, json: { id, cancelled: true } });
  });
  await page.route(/\/api\/investigations\/[^/]+\/graph$/, (r) => {
    const id = /investigations\/([^/]+)\/graph/.exec(r.request().url())?.[1] ?? "";
    const failure = opts.graphErrors?.[id];
    if (failure) return r.fulfill({ status: failure, json: { error: { code: "GRAPH_FAILED", message: "graph unavailable" } } });
    return r.fulfill({ json: { id, ...(opts.graphs?.[id] ?? { nodes: [], edges: [] }) } });
  });
}
