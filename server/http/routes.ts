// HTTP routes (design §10; requirements 1.3, 12.3, 13.1, 13.2). Same-origin, Zod-validated bodies, no key in any payload.
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { promptSha256 } from "../agent/tool-defs.js";
import { MODEL } from "../config/models.js";
import { SEMANTICS_NOTE_LIST } from "../../shared/semantics.js";
import { GUIDED_IDS, GUIDED_META } from "../guided/index.js";
import type { InvestigationManager } from "../investigations/manager.js";
import { resumeSeq, sseStream } from "../investigations/sse.js";
import type { Logger } from "../log.js";
import type { StoreInfo } from "../relate/store.js";
import { runTool } from "../tools/run.js";
import type { QueryExecutor } from "../tools/run.js";
import { buildPanels } from "../evidence/deterministic.js";
import { Registry } from "../evidence/registry.js";
import { modelTextFor } from "../tools/run.js";
export const RELATE_VERSION = "1.5.0";
export const MAX_BODY_BYTES = 8 * 1024;
export const MAX_QUESTION_CHARS = 500;
export const StartBody = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("guided"), guidedId: z.enum(GUIDED_IDS) }),
  z.strictObject({ mode: z.literal("ai"), question: z.string().trim().min(1).max(MAX_QUESTION_CHARS) }),
]);
const NdcParam = z.string().regex(/^\d{4,5}-\d{3,4}$/);
export interface AppDeps {
  manager: InvestigationManager;
  /** Store facts for /api/health. A function so it can be read after the store has opened. */
  store: () => StoreInfo;
  /** Whether a key is configured. The key itself is never passed to the routes. */
  aiConfigured: boolean;
  logger?: Logger;
  /** Directory of the built web app. Omitted or missing: no static hosting. */
  staticDir?: string | undefined;
  /** Query executor for the product-names route; defaults to the open store. */
  exec?: QueryExecutor;
}
const error = (c: Context, status: 400 | 404 | 409 | 413 | 503, code: string, message: string, extra: Record<string, unknown> = {}) =>
  c.json({ error: { code, message, ...extra } }, status);
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".map": "application/json", ".txt": "text/plain; charset=utf-8",
};
function serveStatic(root: string, urlPath: string): Response | null {
  let rel: string;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  const safe = normalize(join(root, rel));
  if (safe !== root && !safe.startsWith(root + sep)) return null;
  const candidates = [safe, join(root, "index.html")];
  for (const [i, file] of candidates.entries()) {
    // Only the SPA fallback may serve index.html for an unknown path without an extension.
    if (i === 1 && extname(rel) !== "") return null;
    if (existsSync(file) && statSync(file).isFile()) {
      const body = readFileSync(file);
      return new Response(new Uint8Array(body), { headers: { "content-type": MIME[extname(file)] ?? "application/octet-stream" } });
    }
  }
  return null;
}
export function createApp(deps: AppDeps): Hono {
  const { manager } = deps;
  const app = new Hono();
  const logger = deps.logger;
  app.onError((e, c) => {
    logger?.log("error", "unhandled", { name: e.name });
    return error(c, 400, "BAD_REQUEST", "request could not be processed") as Response;
  });
  app.get("/api/health", (c) => {
    const s = deps.store();
    return c.json({
      store: { sha256: s.sha256, nodes: s.nodes, relationships: s.relationships, fingerprint: s.fingerprint },
      relate: RELATE_VERSION,
      ai: { status: deps.aiConfigured ? "available" : "not-configured", model: MODEL, prompt_sha256: promptSha256() },
    });
  });
  app.get("/api/guided", (c) => c.json({ guided: GUIDED_META }));
  app.post("/api/investigations", async (c) => {
    const text = await c.req.text();
    if (text.length > MAX_BODY_BYTES) return error(c, 413, "BODY_TOO_LARGE", "request body is too large");
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return error(c, 400, "INVALID_REQUEST", "body must be JSON");
    }
    const parsed = StartBody.safeParse(json);
    if (!parsed.success) {
      return error(c, 400, "INVALID_REQUEST", "invalid request body", { issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
    }
    const r = manager.start(parsed.data);
    if (!r.ok) {
      return error(c, r.status, r.code, r.message, r.activeId ? { activeId: r.activeId } : {});
    }
    logger?.log("info", "investigation_started", { investigation_id: r.id, mode: parsed.data.mode });
    if (logger) {
      manager.log(r.id)?.subscribe((e) => {
        const p = JSON.parse(e.data) as { step?: { tool: string; rows: number; ms: number }; state?: string };
        if (e.event === "step" && p.step) logger.log("info", "step", { investigation_id: r.id, kind: "tool", tool: p.step.tool, ms: p.step.ms, rows: p.step.rows });
        if (e.event === "done") logger.log("info", "investigation_done", { investigation_id: r.id, state: p.state });
      });
    }
    return c.json({ id: r.id }, 202);
  });
  app.get("/api/investigations/:id/events", (c) => {
    const id = c.req.param("id");
    const log = manager.log(id);
    if (!log) return error(c, 404, "NOT_FOUND", "unknown investigation") as Response;
    const after = resumeSeq(id, c.req.header("last-event-id"));
    return new Response(sseStream(log, after), {
      headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" },
    });
  });
  app.post("/api/investigations/:id/cancel", (c) => {
    const id = c.req.param("id");
    if (!manager.info(id)) return error(c, 404, "NOT_FOUND", "unknown investigation");
    const cancelled = manager.cancel(id);
    return c.json({ id, cancelled }, 202);
  });
  app.get("/api/investigations/:id/graph", (c) => {
    const id = c.req.param("id");
    if (!manager.info(id)) return error(c, 404, "NOT_FOUND", "unknown investigation");
    const reg = manager.registry(id);
    const els = reg?.elements ?? [];
    return c.json({
      id,
      nodes: els.filter((e) => e.kind === "node"),
      edges: els.filter((e) => e.kind === "relationship"),
    });
  });
  app.get("/api/investigations/:id/entities/:elementId", (c) => {
    const id = c.req.param("id");
    if (!manager.info(id)) return error(c, 404, "NOT_FOUND", "unknown investigation");
    const elementId = c.req.param("elementId");
    const reg = manager.registry(id);
    const element = reg?.getElement(elementId);
    const at = reg?.elementLocation(elementId);
    if (!reg || !element || !at) return error(c, 404, "NOT_FOUND", "element is not in this investigation's registry");
    const tool = reg.getCall(at.call)?.tool ?? null;
    return c.json({ id, element, provenance: { tool, call: at.call, row: at.row, field: at.field }, notes: SEMANTICS_NOTE_LIST });
  });
  app.post("/api/investigations/:id/products/:ndc/names", async (c) => {
    const id = c.req.param("id");
    if (!manager.info(id)) return error(c, 404, "NOT_FOUND", "unknown investigation");
    const ndc = NdcParam.safeParse(c.req.param("ndc"));
    if (!ndc.success) return error(c, 400, "INVALID_REQUEST", "invalid product NDC");
    const reg: Registry | null = manager.registry(id);
    const siteDuns = reg ? buildPanels(reg).subject?.establishment.duns : undefined;
    if (!reg || !siteDuns) return error(c, 409, "NO_SITE", "no resolved establishment in this investigation");
    // A deterministic tool call outside the model; the result joins the registry like any other call.
    const result = await runTool(
      "inspect_product_declaration",
      { site_duns: siteDuns, labeler_duns: null, product_ndc: ndc.data, snapshot: "asof_2024_09_25" },
      new AbortController().signal,
      deps.exec,
    );
    const call = reg.add(result, modelTextFor(result), { product_ndc: ndc.data });
    if (!result.ok) return error(c, 400, result.error.code, result.error.message);
    return c.json({ id, ndc: ndc.data, call, rows: result.rows, totalRows: result.totalRows });
  });
  app.all("/api/*", (c) => error(c, 404, "NOT_FOUND", "no such route") as Response);
  if (deps.staticDir && existsSync(deps.staticDir)) {
    const root = normalize(deps.staticDir);
    app.get("*", (c) => serveStatic(root, new URL(c.req.url).pathname) ?? (error(c, 404, "NOT_FOUND", "not found") as Response));
  }
  return app;
}
