// V2-T0.2 error model and strict schemas for every /api/explore/* route (V2-D§7, V2-R3.1, V2-R3.5, V2-R3.6).
// Offline: an injected executor stands in for the store, so no query runs and no 5 s wait is needed.
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CLIENT_CLOSED_STATUS, exploreRoutes, RELATE_TIMEOUT_CODE } from "../../server/explore/routes.js";
import { createExploreService, type Exec, type ExploreService } from "../../server/explore/service.js";
import { createLogger } from "../../server/log.js";
import { EXPECTED_SHA256, type Row } from "../../server/relate/store.js";

const nodeValue = (id: number, label: string, properties: Record<string, unknown> = {}) => ({ kind: "node", elementId: `4:x:${id}`, labels: [label], properties });
/** Executor that must never be reached: validation failures are rejected before any query. */
const noQuery: Exec = async (id) => {
  throw new Error(`no query may run for an invalid request (ran ${id})`);
};
function build(exec: Exec = noQuery) {
  const lines: string[] = [];
  const logger = createLogger({ write: (l) => lines.push(l) });
  const app = exploreRoutes(createExploreService(exec, () => EXPECTED_SHA256), logger);
  const req = async (path: string, init?: RequestInit) => {
    const r = await app.request(path, init);
    const text = await r.text();
    return { status: r.status, headers: r.headers, text, json: text ? (JSON.parse(text) as { error?: { code: string; message: string; issues?: { path: string; message: string }[] } }) : null };
  };
  return { req, lines };
}
const expectInvalid = (r: Awaited<ReturnType<ReturnType<typeof build>["req"]>>, path: string) => {
  expect(r.status, path).toBe(400);
  expect(r.json?.error?.code, path).toBe("INVALID_REQUEST");
  expect(r.json?.error?.issues?.length, path).toBeGreaterThan(0);
};

describe("strict schemas: unknown parameters are rejected on every explore route", () => {
  const valid = ["/search?q=north", "/expand?id=n898", "/path?from=n1&to=n2", "/concentration", "/site?id=n898", "/temporal/documents", "/temporal?setid=000886ff-2ed7-4dbb-af17-78bf96d10c1f", "/node/n898"];
  for (const path of valid) {
    it(`${path} + unknown parameter -> 400 INVALID_REQUEST with issues`, async () => {
      const { req } = build();
      const r = await req(`${path}${path.includes("?") ? "&" : "?"}cypher=MATCH%20(n)%20DETACH%20DELETE%20n`);
      expectInvalid(r, path);
      expect(r.text).not.toContain("DETACH");
    });
  }
});

describe("strict schemas: enums, keys, integers and repeated parameters", () => {
  const bad = [
    "/search?q=a", `/search?q=${"x".repeat(81)}`, "/search", "/search?q=ab&q=cd",
    "/expand", "/expand?id=n1;DROP", "/expand?id=898", "/expand?id=n1234567890", "/expand?id=n898&rels=NOT_A_TYPE", "/expand?id=n898&rels=AT,,REGISTERED_BY", "/expand?id=n898&dir=up",
    "/expand?id=n898&limit=0", "/expand?id=n898&limit=51", "/expand?id=n898&limit=999", "/expand?id=n898&offset=-1", "/expand?id=n898&offset=100001",
    "/expand?id=n898&limit=1.5", "/expand?id=n898&limit=1e1", "/expand?id=n898&limit=0x10", "/expand?id=n898&limit=", "/expand?id=n898&limit=%205", "/expand?id=n898&limit=+5",
    "/path?from=n1", "/path?from=x&to=n2", "/path?from=n1&to=n2&to=n3",
    "/concentration?limit=0", "/concentration?limit=51", "/concentration?offset=10001", "/concentration?offset=abc",
    "/site", "/site?id=org", "/site?id=n898&limit=51",
    "/temporal", "/temporal?setid=not-a-uuid", "/temporal?setid=000886ff-2ed7-4dbb-af17-78bf96d10c1", "/temporal/documents?limit=51", "/temporal/documents?offset=-5",
    "/node/898", "/node/n1;DROP", "/node/nX", "/node/n898?id=n1",
  ];
  for (const path of bad) {
    it(`${path} -> 400 INVALID_REQUEST`, async () => {
      expectInvalid(await build().req(path), path);
    });
  }
  it("a repeated parameter names the parameter in its issue", async () => {
    const r = await build().req("/search?q=ab&q=cd");
    expect(r.json?.error?.issues).toContainEqual({ path: "q", message: "parameter must be given at most once" });
  });
  it("relationship filters are validated, de-duplicated and sorted, so the recorded params are canonical", async () => {
    const calls: { id: string; params: unknown }[] = [];
    const exec: Exec = async (id, params) => {
      calls.push({ id, params });
      return id === "ex_node" ? [{ n: nodeValue(898, "Establishment") }] : [];
    };
    const { req } = build(exec);
    const a = await req("/expand?id=n898&rels=REGISTERED_BY,AT,AT");
    const b = await req("/expand?id=n898&rels=AT,REGISTERED_BY");
    expect(a.status).toBe(200);
    const pa = (a.json as unknown as { provenance: { params: unknown } }).provenance.params;
    const pb = (b.json as unknown as { provenance: { params: unknown } }).provenance.params;
    expect(pa).toEqual({ id: "n898", rels: ["AT", "REGISTERED_BY"], dir: "any", offset: 0, limit: 25 });
    expect(pb).toEqual(pa);
    expect(calls.find((c) => c.id === "ex_expand")?.params).toMatchObject({ rels: ["AT", "REGISTERED_BY"] });
  });
});

describe("error mapping", () => {
  it("ExploreError NOT_FOUND -> 404 with its code and message", async () => {
    const r = await build(async () => []).req("/node/n999999999");
    expect(r.status).toBe(404);
    expect(r.json).toEqual({ error: { code: "NOT_FOUND", message: "no entity n999999999" } });
  });
  it("ExploreError SAME_ENTITY -> 400, before any query", async () => {
    const r = await build().req("/path?from=n5&to=n5");
    expect(r.status).toBe(400);
    expect(r.json?.error?.code).toBe("SAME_ENTITY");
  });
  it("site for a non-establishment -> 400 INVALID_REQUEST with an issue on id", async () => {
    const r = await build(async (id) => (id === "ex_node" ? [{ n: nodeValue(7431, "Product") }] : [])).req("/site?id=n7431");
    expect(r.status).toBe(400);
    expect(r.json?.error).toEqual({ code: "INVALID_REQUEST", message: "entity is not an establishment", issues: [{ path: "id", message: "entity is not an establishment" }] });
  });
  it("a Zod failure raised inside a handler -> 400 INVALID_REQUEST with issues", async () => {
    const service = { search: async () => z.string().parse(1) } as unknown as ExploreService;
    const r = await exploreRoutes(service).request("/search?q=north");
    expect(r.status).toBe(400);
    const body = (await r.json()) as { error: { code: string; issues: unknown[] } };
    expect(body.error.code).toBe("INVALID_REQUEST");
    expect(body.error.issues.length).toBeGreaterThan(0);
  });
  it("a Relate statement timeout injected through the executor -> 503 QUERY_TIMEOUT with Retry-After: 1 (no real wait)", async () => {
    const timeout: Exec = async () => {
      throw Object.assign(new Error("statement exceeded the configured timeout"), { name: "RelateError", code: RELATE_TIMEOUT_CODE, stage: "runtime", retryable: false });
    };
    const { req, lines } = build(timeout);
    for (const path of ["/search?q=north", "/expand?id=n898", "/path?from=n1&to=n2", "/concentration", "/site?id=n898", "/temporal/documents", "/temporal?setid=000886ff-2ed7-4dbb-af17-78bf96d10c1f", "/node/n898"]) {
      const t0 = Date.now();
      const r = await req(path);
      expect(Date.now() - t0, path).toBeLessThan(1000);
      expect(r.status, path).toBe(503);
      expect(r.headers.get("retry-after"), path).toBe("1");
      expect(r.json?.error?.code, path).toBe("QUERY_TIMEOUT");
    }
    expect(lines.some((l) => l.includes("explore_query_timeout"))).toBe(true);
  });
  it("any other query failure -> 503 QUERY_FAILED without leaking the error message, query text or stack (logged by name and code only)", async () => {
    const boom: Exec = async () => {
      const e = new Error("boom MATCH (n) RETURN n internal-detail-7f3a");
      e.stack = "Error: boom\n    at internalFrame (server/relate/store.ts:1:1)";
      throw e;
    };
    const { req, lines } = build(boom);
    const r = await req("/expand?id=n898");
    expect(r.status).toBe(503);
    expect(r.headers.get("retry-after")).toBeNull();
    expect(r.json).toEqual({ error: { code: "QUERY_FAILED", message: "the query failed" } });
    for (const leak of ["boom", "MATCH", "internal-detail-7f3a", "internalFrame", "store.ts"]) expect(r.text).not.toContain(leak);
    const logged = lines.join("\n");
    expect(logged).toContain("explore_query_failed");
    expect(logged).not.toContain("internal-detail-7f3a");
  });
  it("a client disconnect aborts the remaining queries and sends no body (CANCELLED is logged only)", async () => {
    const ctl = new AbortController();
    const ran: string[] = [];
    const exec: Exec = async (id): Promise<Row[]> => {
      ran.push(id);
      ctl.abort(); // the client goes away while the first query is in flight
      return [{ n: nodeValue(898, "Establishment") }];
    };
    const { req, lines } = build(exec);
    const r = await req("/expand?id=n898", { signal: ctl.signal });
    expect(r.status).toBe(CLIENT_CLOSED_STATUS);
    expect(r.text).toBe("");
    expect(ran).toEqual(["ex_node"]); // ex_expand, ex_expand_count and ex_degree never ran
    expect(lines.some((l) => l.includes("explore_cancelled") && l.includes("CANCELLED"))).toBe(true);
  });
  it("a request whose client has already disconnected runs no query and sends no body", async () => {
    const ctl = new AbortController();
    ctl.abort();
    const ran: string[] = [];
    const { req } = build(async (id) => {
      ran.push(id);
      return [];
    });
    const r = await req("/concentration", { signal: ctl.signal });
    expect(r.status).toBe(CLIENT_CLOSED_STATUS);
    expect(r.text).toBe("");
    expect(ran).toEqual([]);
  });
  it("errors use the closed V2-R3.5 code set", async () => {
    const codes = new Set<string>();
    const add = async (exec: Exec, path: string) => {
      const r = await build(exec).req(path);
      if (r.json?.error) codes.add(r.json.error.code);
    };
    await add(noQuery, "/search?q=a");
    await add(async () => [], "/node/n1");
    await add(noQuery, "/path?from=n1&to=n1");
    await add(async () => { throw Object.assign(new Error("t"), { code: RELATE_TIMEOUT_CODE }); }, "/node/n1");
    await add(async () => { throw new Error("f"); }, "/node/n1");
    expect([...codes].sort()).toEqual(["INVALID_REQUEST", "NOT_FOUND", "QUERY_FAILED", "QUERY_TIMEOUT", "SAME_ENTITY"]);
  });
});
