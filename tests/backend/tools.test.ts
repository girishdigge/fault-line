// TL-01..TL-04 and B-05, B-07, B-08 for server/tools. Requirements 3.1-3.6, 7.1.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EXPECTED_SHA256, openStore } from "../../server/relate/store.js";
import { isGraphTool, modelTextFor, runTool, type QueryExecutor } from "../../server/tools/run.js";
import { TOOL_DEFINITIONS, ZOD_SCHEMAS } from "../../server/tools/schemas.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import { wrapToolResult } from "../../server/tools/wrap.js";
import { GRAPH_TOOL_NAMES, MAX_MODEL_TEXT_BYTES, MAX_MODEL_TEXT_CHARS, MAX_REGISTRY_ROWS } from "../../shared/tools.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const signal = new AbortController().signal;
const SITE = "059140764";
const fixture = JSON.parse(readFileSync(`${root}tests/fixtures/templates-s6r11.json`, "utf8")) as { templates: Record<string, string> };

/** Executor that records calls and never touches the store. */
function spy(rows: Record<string, unknown>[] = []): { exec: QueryExecutor; calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    calls,
    exec: (id, params) => {
      calls.push({ id, params });
      return Promise.resolve(rows);
    },
  };
}

describe("TL-01 templates", () => {
  it("are byte-equal to the fixture, one per graph tool", () => {
    expect(Object.keys(TEMPLATES).sort()).toEqual([...GRAPH_TOOL_NAMES].sort());
    for (const [id, q] of Object.entries(fixture.templates)) {
      expect(Buffer.from(TEMPLATES[id as keyof typeof TEMPLATES], "utf8").equals(Buffer.from(q, "utf8"))).toBe(true);
    }
    expect(Object.keys(fixture.templates).sort()).toEqual([...GRAPH_TOOL_NAMES].sort());
  });
  it("B-08: every template is bounded by LIMIT and takes parameters only", () => {
    for (const q of Object.values(TEMPLATES)) {
      expect(q).toMatch(/\bLIMIT \d+/);
      expect(q).toMatch(/\$[a-z]+/);
    }
  });
  it("JSON schemas are strict: all properties required, no extra properties, matching the Zod keys", () => {
    for (const name of GRAPH_TOOL_NAMES) {
      const p = TOOL_DEFINITIONS[name].parameters as { required: string[]; properties: Record<string, unknown>; additionalProperties: boolean };
      expect(p.additionalProperties).toBe(false);
      expect([...p.required].sort()).toEqual(Object.keys(p.properties).sort());
      const keys = Object.keys((ZOD_SCHEMAS[name] as unknown as { shape?: object }).shape ?? (ZOD_SCHEMAS[name] as unknown as { def: { innerType?: { shape: object } } }).def.innerType?.shape ?? {});
      expect(keys.sort()).toEqual(Object.keys(p.properties).sort());
    }
  });
});

describe("TL-02 schema rejection (B-07)", () => {
  const bad: [string, unknown][] = [
    ["resolve_establishment", { event_id: null, duns: "59140764", fei: null, address_contains: null }],
    ["resolve_establishment", { event_id: null, duns: null, fei: "1025114", address_contains: null }],
    ["resolve_establishment", { event_id: null, duns: null, fei: null, address_contains: "x".repeat(61) }],
    ["resolve_establishment", { event_id: null, duns: null, fei: null, address_contains: null }],
    ["discover_site_dependencies", { duns: SITE, snapshot: "latest" }],
    ["discover_site_dependencies", { duns: SITE }],
    ["inspect_product_declaration", { site_duns: SITE, labeler_duns: null, product_ndc: "0338-0047-01", snapshot: "current" }],
    ["compare_label_versions", { site_duns: SITE, extra: 1 }],
    ["analyze_site_exclusion", "not an object"],
    ["analyze_site_exclusion", null],
  ];
  it.each(bad)("%s rejects %j without running a query", async (name, args) => {
    const s = spy();
    const r = await runTool(name, args, signal, s.exec);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("INVALID_ARGUMENTS");
      expect(r.error.issues.length).toBeGreaterThan(0);
    }
    expect(s.calls).toEqual([]);
  });
  it("allow-list rejects unknown names, including submit_finding and raw Cypher", async () => {
    const s = spy();
    for (const name of ["run_cypher", "submit_finding", "", "__proto__", "toString"]) {
      const r = await runTool(name, { query: "MATCH (n) RETURN n" }, signal, s.exec);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("UNKNOWN_TOOL");
      expect(isGraphTool(name)).toBe(false);
    }
    expect(s.calls).toEqual([]);
  });
  it("binds valid arguments as parameters", async () => {
    const s = spy();
    const r = await runTool("inspect_product_declaration", { site_duns: SITE, labeler_duns: null, product_ndc: "0338-0047", snapshot: "asof_2024_09_25" }, signal, s.exec);
    expect(r.ok).toBe(true);
    expect(s.calls).toEqual([{ id: "inspect_product_declaration", params: { site: SITE, lab: null, ndc: "0338-0047", snap: "asof_2024_09_25" } }]);
  });
  it("returns a query failure as data, but rethrows on cancellation", async () => {
    const failing: QueryExecutor = () => Promise.reject(new Error("boom"));
    const r = await runTool("compare_label_versions", { site_duns: SITE }, signal, failing);
    expect(r).toMatchObject({ ok: false, error: { code: "QUERY_FAILED", message: "boom" } });
    const ac = new AbortController();
    ac.abort();
    await expect(runTool("compare_label_versions", { site_duns: SITE }, ac.signal, failing)).rejects.toThrow();
  });
});

describe("TL-03 caps and wrapper byte limit", () => {
  const many = Array.from({ length: 250 }, (_, i) => ({ i, ndc: `0000-${String(i).padStart(4, "0")}` }));
  it("caps registry rows at 200 and records total_rows", async () => {
    const r = await runTool("compare_label_versions", { site_duns: SITE }, signal, spy(many).exec);
    expect(r.ok && r.rows.length).toBe(MAX_REGISTRY_ROWS);
    expect(r.ok && r.totalRows).toBe(250);
    expect(r.ok && r.rowsCapped).toBe(true);
  });
  it("model text stays within 3,000 chars and marks truncation", async () => {
    const r = await runTool("compare_label_versions", { site_duns: SITE }, signal, spy(many).exec);
    const text = modelTextFor(r);
    expect(text.length).toBeLessThanOrEqual(MAX_MODEL_TEXT_CHARS);
    const parsed = JSON.parse(text) as { truncated: boolean; total_rows: number; rows: unknown[] };
    expect(parsed.truncated).toBe(true);
    expect(parsed.total_rows).toBe(250);
    expect(parsed.rows.length).toBeGreaterThan(0);
    expect(parsed.rows.length).toBeLessThan(200);
  });
  it("short results are untouched, with no truncated flag", () => {
    const text = wrapToolResult({ tool: "x", arguments: {} }, [{ a: 1 }]);
    expect(JSON.parse(text)).toEqual({ call: { tool: "x", arguments: {} }, rows: [{ a: 1 }] });
  });
  it("enforces 7,000 bytes for multibyte text even when under 3,000 chars", () => {
    const rows = Array.from({ length: 20 }, () => ({ s: "𝒳".repeat(100) })); // 2 UTF-16 units, 4 bytes each
    const text = wrapToolResult({ tool: "x", arguments: {} }, rows);
    expect(text.length).toBeLessThanOrEqual(MAX_MODEL_TEXT_CHARS);
    expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(MAX_MODEL_TEXT_BYTES);
    expect((JSON.parse(text) as { truncated: boolean }).truncated).toBe(true);
  });
  it("never exceeds either limit for any row count and width", () => {
    for (const [n, w] of [[0, 1], [1, 5000], [3, 2500], [200, 40], [200, 1]] as const) {
      const rows = Array.from({ length: n }, () => ({ s: "é".repeat(w) }));
      const text = wrapToolResult({ tool: "x", arguments: {} }, rows, n);
      expect(text.length).toBeLessThanOrEqual(MAX_MODEL_TEXT_CHARS);
      expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(MAX_MODEL_TEXT_BYTES);
    }
  });
  it("adds the TA-2 note to an empty resolve result and returns errors as data", async () => {
    const empty = await runTool("resolve_establishment", { event_id: null, duns: "000000000", fei: null, address_contains: null }, signal, spy([]).exec);
    expect((JSON.parse(modelTextFor(empty)) as { note: string }).note).toMatch(/Do not retry/);
    const err = await runTool("analyze_site_exclusion", { duns: "1" }, signal, spy().exec);
    expect((JSON.parse(modelTextFor(err)) as { error: { code: string } }).error.code).toBe("INVALID_ARGUMENTS");
  });
});

describe("real store: B-05 tool baselines and TL-04 members shape", () => {
  beforeAll(async () => {
    await openStore({ templates: TEMPLATES });
  });
  afterAll(() => {
    expect(createHash("sha256").update(readFileSync(`${root}data/faultline.rl`)).digest("hex")).toBe(EXPECTED_SHA256);
  });

  it("TL-04 analyze_site_exclusion: 4 product rows (1/35/8/48) and 3 version rows with members null", async () => {
    const r = await runTool("analyze_site_exclusion", { duns: SITE }, signal);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const product = r.rows.filter((x) => x["grain"] === "product");
    const versions = r.rows.filter((x) => x["grain"] === "product_version_row");
    expect(product.map((x) => (x["members"] as string[]).length).sort((a, b) => a - b)).toEqual([1, 8, 35, 48]);
    for (const row of product) {
      expect(row["units"]).toBe((row["members"] as string[]).length);
      expect(row["distinct_products"]).toBe(row["units"]);
    }
    expect(product.reduce((n, x) => n + (x["units"] as number), 0)).toBe(92);
    expect(new Set(product.flatMap((x) => x["members"] as string[])).size).toBe(92);
    expect(versions).toHaveLength(3);
    for (const row of versions) expect(row["members"]).toBeNull();
    expect(versions.map((x) => x["units"] as number).sort((a, b) => a - b)).toEqual([9, 38, 48]);
    const mixed = product.find((x) => x["state"] === "MIXED_ACROSS_VERSIONS");
    expect(mixed?.["members"]).toEqual(["0338-0047"]);
  });

  it("resolve_establishment by event returns the Baxter site", async () => {
    const r = await runTool("resolve_establishment", { event_id: "E-HELENE-2024", duns: null, fei: null, address_contains: null }, signal);
    expect(r.ok && r.rows.length).toBeGreaterThanOrEqual(1);
    if (r.ok) expect(r.rows[0]).toMatchObject({ duns: SITE, fei: "0001025114", event_id: "E-HELENE-2024" });
  });

  it("discover_site_dependencies reports Baxter 38/89 and Fenwal 4/3 (as of the snapshot)", async () => {
    const r = await runTool("discover_site_dependencies", { duns: SITE, snapshot: "asof_2024_09_25" }, signal);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const counts = r.rows.map((x) => [x["label_versions"], x["product_ndcs"]]);
    expect(counts).toContainEqual([38, 89]);
    expect(counts).toContainEqual([4, 3]);
  });

  it("compare_label_versions compares 42 label sets, 5 of which no longer declare the site", async () => {
    const r = await runTool("compare_label_versions", { site_duns: SITE }, signal);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows).toHaveLength(42);
    expect(r.rows.filter((x) => x["current_still_declares"] === false)).toHaveLength(5);
  });

  it("inspect_product_declaration returns declaration rows for one NDC, with names", async () => {
    const r = await runTool("inspect_product_declaration", { site_duns: SITE, labeler_duns: null, product_ndc: "0338-0047", snapshot: "asof_2024_09_25" }, signal);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows.length).toBeGreaterThanOrEqual(1);
    for (const row of r.rows) expect(row["product_ndc"]).toBe("0338-0047");
  });

  it("every real result fits the model-text limits", async () => {
    const r = await runTool("analyze_site_exclusion", { duns: SITE }, signal);
    const text = modelTextFor(r);
    expect(text.length).toBeLessThanOrEqual(MAX_MODEL_TEXT_CHARS);
    expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(MAX_MODEL_TEXT_BYTES);
  });
});
