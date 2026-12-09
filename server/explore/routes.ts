import { Hono, type Context } from "hono";
import type { ZodType } from "zod";
import { ExploreError, createExploreService, ConcQuery, ExpandQuery, PathQuery, SearchQuery, SiteQuery, TemporalListQuery, TemporalQuery, type ExploreService } from "./service.js";
const fail = (c: Context, status: 400 | 404 | 503, code: string, message: string, issues?: unknown) => c.json({ error: { code, message, ...(issues ? { issues } : {}) } }, status);
export function exploreRoutes(service: ExploreService = createExploreService()): Hono {
  const app = new Hono();
  const handle = <T>(schema: ZodType<T>, fn: (q: T, signal: AbortSignal) => Promise<unknown>, source: (c: Context) => Record<string, string>) => async (c: Context) => {
    const parsed = schema.safeParse(source(c));
    if (!parsed.success) return fail(c, 400, "INVALID_REQUEST", "invalid parameters", parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
    try {
      // Client disconnect aborts the in-flight request.
      return c.json(await fn(parsed.data, c.req.raw.signal));
    } catch (e) {
      if (e instanceof ExploreError) return fail(c, e.status, e.code, e.message);
      if (c.req.raw.signal.aborted) return fail(c, 400, "CANCELLED", "request cancelled");
      return fail(c, 503, "QUERY_FAILED", (e as Error).message);
    }
  };
  const query = (c: Context) => c.req.query();
  app.get("/search", handle(SearchQuery, (q, s) => service.search(q.q, s), query));
  app.get("/expand", handle(ExpandQuery, (q, s) => service.expand(q, s), query));
  app.get("/path", handle(PathQuery, (q, s) => service.path(q, s), query));
  app.get("/concentration", handle(ConcQuery, (q, s) => service.concentration(q, s), query));
  app.get("/site", handle(SiteQuery, (q, s) => service.site(q, s), query));
  app.get("/temporal/documents", handle(TemporalListQuery, (q, s) => service.temporalDocuments(q, s), query));
  app.get("/temporal", handle(TemporalQuery, (q, s) => service.temporal(q, s), query));
  app.get("/node/:id", async (c) => {
    try { return c.json(await service.node(c.req.param("id"), c.req.raw.signal)); } catch (e) {
      if (e instanceof ExploreError) return fail(c, e.status, e.code, e.message);
      return fail(c, 400, "INVALID_REQUEST", "invalid node key");
    }
  });
  return app;
}
