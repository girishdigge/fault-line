// Explorer HTTP boundary (V2-D§7, V2-R3.1, V2-R3.5): strict schemas, fixed error mapping, no internals in any response body.
import { Hono, type Context } from "hono";
import { ZodError, type ZodType } from "zod";
import type { ExploreErrorCode, ExploreIssue } from "../../shared/explore.js";
import type { Logger } from "../log.js";
import { ExploreError, createExploreService, ConcQuery, ExpandQuery, GroupQuery, NeighbourhoodQuery, NodeQuery, PathQuery, ROUTES, SearchQuery, SiteQuery, TemporalListQuery, TemporalQuery, type ExploreService } from "./service.js";
/** The code Relate attaches to a statement cut off by the connection's statement timeout (`setStatementTimeout`, 5 s). */
export const RELATE_TIMEOUT_CODE = "Neo.ClientError.Transaction.TransactionTimedOutClientConfiguration";
/** Detected from the error's own `code` field, never from its message text. */
export const isQueryTimeout = (e: unknown): boolean => typeof e === "object" && e !== null && (e as { code?: unknown }).code === RELATE_TIMEOUT_CODE;
/** Status for a request whose client disconnected. Nothing is sent: the response has no body. */
export const CLIENT_CLOSED_STATUS = 499;
const fail = (c: Context, status: 400 | 404 | 503, code: ExploreErrorCode, message: string, issues?: ExploreIssue[]) => c.json({ error: { code, message, ...(issues ? { issues } : {}) } }, status);
const zodIssues = (e: ZodError): ExploreIssue[] => e.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
/** Query parameters as single values. A repeated parameter is ambiguous and is rejected. */
function readQuery(c: Context): { values: Record<string, string>; issues: ExploreIssue[] } {
  const values: Record<string, string> = {};
  const issues: ExploreIssue[] = [];
  for (const [k, vs] of Object.entries(c.req.queries())) {
    if (vs.length > 1) issues.push({ path: k, message: "parameter must be given at most once" });
    values[k] = vs[0] ?? "";
  }
  return { values, issues };
}
export function exploreRoutes(service: ExploreService = createExploreService(), logger?: Logger): Hono {
  const app = new Hono();
  const handle = <T>(route: string, schema: ZodType<T>, fn: (v: T, signal: AbortSignal) => Promise<unknown>, input: (c: Context) => { values: unknown; issues: ExploreIssue[] }) => async (c: Context) => {
    const signal = c.req.raw.signal;
    const raw = input(c);
    if (raw.issues.length > 0) return fail(c, 400, "INVALID_REQUEST", "invalid parameters", raw.issues);
    const parsed = schema.safeParse(raw.values);
    if (!parsed.success) return fail(c, 400, "INVALID_REQUEST", "invalid parameters", zodIssues(parsed.error));
    try {
      return c.json(await fn(parsed.data, signal));
    } catch (e) {
      // Client disconnect: the remaining queries were skipped (the service checks the signal); CANCELLED is logged, never sent.
      if (signal.aborted) {
        logger?.log("info", "explore_cancelled", { route, code: "CANCELLED" });
        return new Response(null, { status: CLIENT_CLOSED_STATUS });
      }
      if (e instanceof ZodError) return fail(c, 400, "INVALID_REQUEST", "invalid parameters", zodIssues(e));
      if (e instanceof ExploreError) return fail(c, e.status, e.code, e.message, e.issues);
      if (isQueryTimeout(e)) {
        logger?.log("warn", "explore_query_timeout", { route, code: "QUERY_TIMEOUT" });
        c.header("Retry-After", "1");
        return fail(c, 503, "QUERY_TIMEOUT", "the query exceeded the statement timeout; retry the request");
      }
      logger?.log("error", "explore_query_failed", { route, code: "QUERY_FAILED", error_name: (e as Error)?.name ?? typeof e, error_code: (e as { code?: unknown })?.code ?? null });
      return fail(c, 503, "QUERY_FAILED", "the query failed");
    }
  };
  const query = (c: Context) => readQuery(c);
  app.get("/search", handle(ROUTES.search, SearchQuery, (q, s) => service.search(q, s), query));
  app.get("/expand", handle(ROUTES.expand, ExpandQuery, (q, s) => service.expand(q, s), query));
  app.get("/neighbourhood", handle(ROUTES.neighbourhood, NeighbourhoodQuery, (q, s) => service.neighbourhood(q, s), query));
  app.get("/group", handle(ROUTES.group, GroupQuery, (q, s) => service.group(q, s), query));
  app.get("/path", handle(ROUTES.path, PathQuery, (q, s) => service.path(q, s), query));
  app.get("/concentration", handle(ROUTES.concentration, ConcQuery, (q, s) => service.concentration(q, s), query));
  app.get("/site", handle(ROUTES.site, SiteQuery, (q, s) => service.site(q, s), query));
  app.get("/temporal/documents", handle(ROUTES.temporalDocuments, TemporalListQuery, (q, s) => service.temporalDocuments(q, s), query));
  app.get("/temporal", handle(ROUTES.temporal, TemporalQuery, (q, s) => service.temporal(q, s), query));
  app.get("/node/:id", handle(ROUTES.node, NodeQuery, (v, s) => service.node(v.path, s), (c) => {
    const q = readQuery(c);
    return { values: { path: { id: c.req.param("id") }, query: q.values }, issues: q.issues };
  }));
  return app;
}
