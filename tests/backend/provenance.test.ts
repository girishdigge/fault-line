// V2-T0.2 provenance: the registrationBasisFor() rule (V2-D§6), the Provenance invariants, and every vNext explore route on the
// real packaged store (read-only). Also writes one sample response per route to test-results/v2-t0.2/ (ignored; completion evidence).
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildProvenance, QueryRecorder, registrationBasisFor, returnedRegistrationContent, type RegistrationContent } from "../../server/explore/provenance.js";
import { exploreRoutes } from "../../server/explore/routes.js";
import { createExploreService } from "../../server/explore/service.js";
import { EXPLORE_TEMPLATES } from "../../server/explore/templates.js";
import { EXPECTED_SHA256, openStore, storeInfo, type Row } from "../../server/relate/store.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import type { ExpandResponse, PathResponse, Provenance, VersionScope } from "../../shared/explore.js";
import { REGISTRATION_BASES, VERSION_SCOPES } from "../../shared/explore.js";

const SAMPLES = fileURLToPath(new URL("../../test-results/v2-t0.2/", import.meta.url));
/** A Relate node value as convertRow returns it. */
const nodeValue = (id: number, label: string, properties: Record<string, unknown>) => ({ kind: "node", elementId: `4:x:${id}`, labels: [label], properties });
/** North Cove's stored identity properties, including a populated identity_basis (values from the packaged store). */
const NORTH_COVE_PROPS = { address: "65 Pitts Station Rd, Marion, North Carolina (NC) 28752, United States (USA)", country: "USA", declared_name: "Baxter Healthcare Corporation", decrs_name: "Baxter Healthcare Corporation", duns: 59140764, duns_s: "059140764", fei: "0001025114", identity_basis: "DECRS 2026-12-04 by DUNS" };

describe("registrationBasisFor (V2-D§6 rule, unit)", () => {
  it("relationship types without REGISTERED_BY and no registrant status -> NOT_INCLUDED", () => {
    expect(registrationBasisFor({ relationshipTypes: ["AT", "DECLARES", "FOR", "LABELED_BY", "HAS_VERSION", "AFFECTED"], includesRegistrantStatus: false })).toBe("NOT_INCLUDED");
  });
  it("any returned REGISTERED_BY relationship type -> DECRS_2026_12_04", () => {
    expect(registrationBasisFor({ relationshipTypes: ["REGISTERED_BY"], includesRegistrantStatus: false })).toBe("DECRS_2026_12_04");
    expect(registrationBasisFor({ relationshipTypes: ["AT", "AT", "REGISTERED_BY", "AFFECTED"], includesRegistrantStatus: false })).toBe("DECRS_2026_12_04");
  });
  it("registrant status present -> DECRS_2026_12_04", () => {
    expect(registrationBasisFor({ relationshipTypes: [], includesRegistrantStatus: true })).toBe("DECRS_2026_12_04");
  });
  it("empty or failed input -> NOT_INCLUDED", () => {
    expect(registrationBasisFor({ relationshipTypes: [], includesRegistrantStatus: false })).toBe("NOT_INCLUDED");
    expect(registrationBasisFor(undefined)).toBe("NOT_INCLUDED");
    expect(registrationBasisFor(null)).toBe("NOT_INCLUDED");
    // A failed or malformed part (no relationship list, a truthy non-boolean flag) contributes nothing.
    expect(registrationBasisFor({ relationshipTypes: undefined, includesRegistrantStatus: "yes" } as unknown as RegistrationContent)).toBe("NOT_INCLUDED");
    expect(registrationBasisFor(returnedRegistrationContent({}))).toBe("NOT_INCLUDED");
    expect(registrationBasisFor(returnedRegistrationContent({ edges: [], degree: [], registrantRows: 0 }))).toBe("NOT_INCLUDED");
  });
  it("stored identity properties alone, including a populated identity_basis, do not set the basis", () => {
    // Identity properties are not part of the rule's input: extra fields are ignored...
    const withProps = { relationshipTypes: [], includesRegistrantStatus: false, ...NORTH_COVE_PROPS, source: "DECRS 2026-12-04" } as RegistrationContent;
    expect(registrationBasisFor(withProps)).toBe("NOT_INCLUDED");
    // ...and the content builder never reads node properties.
    expect(returnedRegistrationContent({})).toEqual({ relationshipTypes: [], includesRegistrantStatus: false });
  });
  it("the North Cove filtered-AT case: AT-only edges plus a degree summary with a REGISTERED_BY row -> DECRS_2026_12_04", () => {
    const edges = Array.from({ length: 5 }, () => ({ type: "AT" }));
    const degree = [{ type: "AFFECTED" }, { type: "AT" }, { type: "REGISTERED_BY" }];
    expect(registrationBasisFor(returnedRegistrationContent({ edges }))).toBe("NOT_INCLUDED");
    expect(registrationBasisFor(returnedRegistrationContent({ edges, degree }))).toBe("DECRS_2026_12_04");
  });
  it("registrant rows count only when at least one row is returned", () => {
    expect(registrationBasisFor(returnedRegistrationContent({ registrantRows: 1 }))).toBe("DECRS_2026_12_04");
    expect(registrationBasisFor(returnedRegistrationContent({ registrantRows: 0 }))).toBe("NOT_INCLUDED");
  });
});

describe("Provenance invariants (unit)", () => {
  const base: Provenance = { route: "/api/explore/x", template: "ex_node", params: { id: "n1" }, requestedAt: "2026-12-10T00:00:00.000Z", ms: 1, storeSha256: EXPECTED_SHA256, versionScope: "CURRENT", registrationBasis: "NOT_INCLUDED", grains: {} };
  it("closed enums match V2-D§6", () => {
    expect(VERSION_SCOPES).toEqual(["ALL_STORED_VERSIONS", "CURRENT", "NORTH_COVE_ASOF_2024_09_25", "EXPLICIT_VERSION_PAIR", "NOT_APPLICABLE"]);
    expect(REGISTRATION_BASES).toEqual(["DECRS_2026_12_04", "NOT_INCLUDED"]);
  });
  it("versionPair is required iff the scope is EXPLICIT_VERSION_PAIR, with both keys non-empty", () => {
    expect(buildProvenance(base)).toEqual(base);
    expect(() => buildProvenance({ ...base, versionScope: "EXPLICIT_VERSION_PAIR" })).toThrow(/versionPair/);
    expect(() => buildProvenance({ ...base, versionPair: { earlier: "n1", later: "n2" } })).toThrow(/versionPair/);
    expect(() => buildProvenance({ ...base, versionScope: "EXPLICIT_VERSION_PAIR", versionPair: { earlier: "", later: "n2" } })).toThrow(/both version keys/);
    expect(buildProvenance({ ...base, versionScope: "EXPLICIT_VERSION_PAIR", versionPair: { earlier: "n1", later: "n2" } }).versionPair).toEqual({ earlier: "n1", later: "n2" });
  });
  it("rejects a missing store hash, template, scope, time or timestamp", () => {
    expect(() => buildProvenance({ ...base, storeSha256: "" })).toThrow(/SHA-256/);
    expect(() => buildProvenance({ ...base, template: [] })).toThrow(/template/);
    expect(() => buildProvenance({ ...base, versionScope: null as unknown as VersionScope })).toThrow(/version scope/);
    expect(() => buildProvenance({ ...base, ms: Number.NaN })).toThrow(/query time/);
    expect(() => buildProvenance({ ...base, requestedAt: "yesterday" })).toThrow(/requestedAt/);
  });
  it("QueryRecorder measures real elapsed time from the first query and records only completed templates", async () => {
    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const exec = async (id: string): Promise<Row[]> => {
      await delay(15);
      if (id === "ex_expand") return [];
      return id === "ex_node" ? [{ n: nodeValue(5, "Product", { name: "x", ndc_s: "1-2" }) }] : [];
    };
    const before = Date.now();
    const r = await createExploreService(exec, () => EXPECTED_SHA256).expand({ id: "n5", rels: [], dir: "any", offset: 0, limit: 5 }, new AbortController().signal);
    const after = Date.now();
    const p = r.provenance;
    expect(p.template).toEqual(["ex_node", "ex_expand", "ex_expand_count", "ex_degree"]);
    expect(p.ms).toBeGreaterThanOrEqual(50); // four sequential 15 ms queries
    expect(Date.parse(p.requestedAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(p.requestedAt)).toBeLessThanOrEqual(after);
    expect(new Date(p.requestedAt).toISOString()).toBe(p.requestedAt);
    expect(() => new QueryRecorder().provenance({ route: "/x", params: {}, storeSha256: EXPECTED_SHA256, versionScope: "CURRENT", content: returnedRegistrationContent({}), grains: {} })).toThrow(/completed query/);
  });
});

describe("vNext explore routes on the real store: scope, basis and full provenance", () => {
  const app = exploreRoutes();
  const samples: Record<string, unknown> = {};
  const get = async <T extends { provenance: Provenance }>(path: string): Promise<T> => {
    const r = await app.request(path);
    expect(r.status, path).toBe(200);
    return (await r.json()) as T;
  };
  beforeAll(async () => {
    await openStore({ templates: { ...TEMPLATES, ...EXPLORE_TEMPLATES } });
  });
  const cases: { name: string; path: string; route: string; scope: VersionScope; basis: "DECRS_2026_12_04" | "NOT_INCLUDED"; template: string | string[]; params: Record<string, unknown>; counts: boolean }[] = [
    { name: "search", path: "/search?q=059140764", route: "/api/explore/search", scope: "ALL_STORED_VERSIONS", basis: "DECRS_2026_12_04", template: ["nx_search_establishment", "nx_preview_establishment", "nx_search_organization"], params: { q: "059140764", types: [] }, counts: true },
    { name: "expand-registered-by", path: "/expand?id=n898&rels=REGISTERED_BY&dir=out", route: "/api/explore/expand", scope: "ALL_STORED_VERSIONS", basis: "DECRS_2026_12_04", template: ["ex_node", "ex_expand", "ex_expand_count", "ex_degree"], params: { id: "n898", rels: ["REGISTERED_BY"], dir: "out", offset: 0, limit: 25 }, counts: true },
    { name: "expand", path: "/expand?id=n898&rels=AT&limit=5", route: "/api/explore/expand", scope: "ALL_STORED_VERSIONS", basis: "DECRS_2026_12_04", template: ["ex_node", "ex_expand", "ex_expand_count", "ex_degree"], params: { id: "n898", rels: ["AT"], dir: "any", offset: 0, limit: 5 }, counts: true },
    { name: "expand-product", path: "/expand?id=n7431", route: "/api/explore/expand", scope: "ALL_STORED_VERSIONS", basis: "NOT_INCLUDED", template: ["ex_node", "ex_expand", "ex_expand_count", "ex_degree"], params: { id: "n7431", rels: [], dir: "any", offset: 0, limit: 25 }, counts: true },
    { name: "path", path: "/path?from=n871&to=n1159", route: "/api/explore/path", scope: "ALL_STORED_VERSIONS", basis: "DECRS_2026_12_04", template: ["ex_node", "ex_path"], params: { from: "n871", to: "n1159" }, counts: false },
    { name: "concentration", path: "/concentration", route: "/api/explore/concentration", scope: "CURRENT", basis: "DECRS_2026_12_04", template: ["ex_conc_total", "ex_conc_rank"], params: { offset: 0, limit: 20 }, counts: true },
    { name: "site", path: "/site?id=n898", route: "/api/explore/site", scope: "CURRENT", basis: "NOT_INCLUDED", template: ["ex_node", "ex_site_labelers", "ex_site_labelers_count"], params: { id: "n898", limit: 25 }, counts: true },
    { name: "temporal-documents", path: "/temporal/documents", route: "/api/explore/temporal/documents", scope: "ALL_STORED_VERSIONS", basis: "NOT_INCLUDED", template: "ex_temporal_docs", params: { offset: 0, limit: 25 }, counts: true },
    { name: "node", path: "/node/n898", route: "/api/explore/node/:id", scope: "NOT_APPLICABLE", basis: "NOT_INCLUDED", template: "ex_node", params: { id: "n898" }, counts: false },
  ];
  for (const c of cases) {
    it(`${c.path} -> ${c.scope} / ${c.basis}`, async () => {
      const t0 = Date.now();
      const body = await get<{ provenance: Provenance }>(c.path);
      const p = body.provenance;
      expect(Object.keys(p).sort()).toEqual(["grains", "ms", "params", "registrationBasis", "requestedAt", "route", "storeSha256", "template", "versionScope"]);
      expect(p).toMatchObject({ route: c.route, template: c.template, params: c.params, versionScope: c.scope, registrationBasis: c.basis });
      expect(p.storeSha256).toBe(EXPECTED_SHA256);
      expect(p.storeSha256).toBe(storeInfo().sha256);
      expect(p.ms).toBeGreaterThanOrEqual(0);
      expect(Date.parse(p.requestedAt)).toBeGreaterThanOrEqual(t0 - 1);
      expect(p.versionPair).toBeUndefined();
      if (c.counts) expect(Object.keys(p.grains).length).toBeGreaterThan(0);
      else expect(p.grains).toEqual({});
      samples[c.name] = { request: `GET /api/explore${c.path}`, status: 200, body };
    });
  }
  it("search for North Cove's DUNS returns a REGISTERED_BY preview row, so the basis is DECRS_2026_12_04", async () => {
    const b = await get<{ groups: { hits: { node: { key: string }; preview: { rows: { type: string }[] } }[] }[]; provenance: Provenance }>("/search?q=059140764");
    expect(b.groups.flatMap((g) => g.hits.map((h) => h.node.key))).toEqual(["n898"]);
    expect(b.groups[0]?.hits[0]?.preview.rows.map((r) => r.type)).toContain("REGISTERED_BY");
  });
  it("expand?id=n898&rels=AT&limit=5 returns only AT edges, and the DECRS basis comes from the degree summary", async () => {
    const b = await get<ExpandResponse>("/expand?id=n898&rels=AT&limit=5");
    expect(b.edges).toHaveLength(5);
    expect(new Set(b.edges.map((e) => e.type))).toEqual(new Set(["AT"]));
    expect(b.degree).toContainEqual({ type: "REGISTERED_BY", direction: "out", count: 1 });
    expect(b.degree).toContainEqual({ type: "AT", direction: "in", count: 876 });
  });
  it("expand?id=n7431 (a product): no REGISTERED_BY in edges or degree", async () => {
    const b = await get<ExpandResponse>("/expand?id=n7431");
    expect(b.center.label).toBe("Product");
    expect([...b.edges.map((e) => e.type), ...b.degree.map((d) => d.type)]).not.toContain("REGISTERED_BY");
  });
  it("path n871 -> n1159 has exactly two REGISTERED_BY steps", async () => {
    const b = await get<PathResponse>("/path?from=n871&to=n1159");
    expect(b.found).toBe(true);
    expect(b.edges.filter((e) => e.type === "REGISTERED_BY")).toHaveLength(2);
  });
  it("site?id=n898 and node/n898 return identity properties (populated identity_basis) but no registrant: NOT_INCLUDED", async () => {
    const site = await get<{ establishment: { properties: Record<string, unknown> }; provenance: Provenance }>("/site?id=n898");
    const node = await get<{ properties: Record<string, unknown>; provenance: Provenance }>("/node/n898");
    for (const props of [site.establishment.properties, node.properties]) {
      expect(props).toMatchObject({ fei: "0001025114", identity_basis: "DECRS 2026-12-04 by DUNS" });
      expect(props).toHaveProperty("decrs_name");
      expect(props).toHaveProperty("address");
      expect(props).toHaveProperty("country");
    }
    expect([site.provenance.registrationBasis, node.provenance.registrationBasis]).toEqual(["NOT_INCLUDED", "NOT_INCLUDED"]);
  });
  it("concentration rows carry the current registrant: DECRS_2026_12_04", async () => {
    const b = await get<{ rows: { currentRegistrant: string | null }[]; provenance: Provenance }>("/concentration?limit=3");
    expect(b.rows).toHaveLength(3);
    for (const r of b.rows) expect(r).toHaveProperty("currentRegistrant");
    expect(b.provenance.registrationBasis).toBe("DECRS_2026_12_04");
  });
  it("temporal compare of a two-version document: EXPLICIT_VERSION_PAIR with both keys, NOT_INCLUDED", async () => {
    const list = await get<{ documents: { setid: string }[]; provenance: Provenance }>("/temporal/documents?limit=1");
    const setid = list.documents[0]?.setid ?? "";
    const b = await get<{ versions: { key: string; version: number }[]; provenance: Provenance }>(`/temporal?setid=${setid.toUpperCase()}`);
    const p = b.provenance;
    expect(b.versions).toHaveLength(2);
    expect(p).toMatchObject({ route: "/api/explore/temporal", template: "ex_temporal_versions", params: { setid }, versionScope: "EXPLICIT_VERSION_PAIR", registrationBasis: "NOT_INCLUDED" });
    expect(p.versionPair).toEqual({ earlier: b.versions[0]?.key, later: b.versions[1]?.key });
    expect(p.versionPair?.earlier).toMatch(/^n\d+$/);
    expect(p.versionPair?.later).toMatch(/^n\d+$/);
    expect(p.versionPair?.earlier).not.toBe(p.versionPair?.later);
    expect(p.storeSha256).toBe(EXPECTED_SHA256);
    expect(Object.keys(p.grains).length).toBeGreaterThan(0);
    samples["temporal"] = { request: `GET /api/explore/temporal?setid=${setid.toUpperCase()}`, status: 200, body: b };
  });
  it("temporal for a one-version document is not a pair: NOT_APPLICABLE, no versionPair", async () => {
    const b = await get<{ versions: unknown[]; provenance: Provenance }>("/temporal?setid=000886ff-2ed7-4dbb-af17-78bf96d10c1f");
    expect(b.versions).toHaveLength(1);
    expect(b.provenance.versionScope).toBe("NOT_APPLICABLE");
    expect("versionPair" in b.provenance).toBe(false);
    expect(b.provenance.registrationBasis).toBe("NOT_INCLUDED");
  });
  it("writes one sample response per route to test-results/v2-t0.2/", () => {
    const perRoute = ["search", "expand", "path", "concentration", "site", "temporal-documents", "temporal", "node"];
    mkdirSync(SAMPLES, { recursive: true });
    for (const name of perRoute) {
      const s = samples[name];
      expect(s, name).toBeDefined();
      const text = `${JSON.stringify(s, null, 2)}\n`;
      expect(text).not.toMatch(/sk-[A-Za-z0-9_-]{8,}|OPENAI_API_KEY/);
      writeFileSync(`${SAMPLES}${name}.json`, text);
    }
  });
});
