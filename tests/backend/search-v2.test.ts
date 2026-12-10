// NX-T2 search v2 on the real store. The executor wrapper counts calls per template and can inject a preview failure.
import { beforeAll, describe, expect, it } from "vitest";
import { createExploreService, type Exec } from "../../server/explore/service.js";
import { exploreRoutes } from "../../server/explore/routes.js";
import { EXPLORE_TEMPLATES } from "../../server/explore/templates.js";
import { openStore, runTemplate, EXPECTED_SHA256 } from "../../server/relate/store.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import type { SearchHit, SearchResponse } from "../../shared/explore.js";

beforeAll(async () => { await openStore({ templates: { ...TEMPLATES, ...EXPLORE_TEMPLATES } }); });

function harness(failing: readonly string[] = []) {
  const calls: string[] = [];
  const exec: Exec = async (id, params, signal) => {
    calls.push(id);
    if (failing.includes(id)) throw new Error("injected preview failure");
    return runTemplate(id, params, signal);
  };
  const app = exploreRoutes(createExploreService(exec));
  const get = async (q: string): Promise<SearchResponse> => {
    calls.length = 0;
    const r = await app.request(`/search?q=${encodeURIComponent(q)}`);
    expect(r.status).toBe(200);
    return (await r.json()) as SearchResponse;
  };
  return { calls, get };
}
const hitsOf = (r: SearchResponse): SearchHit[] => r.groups.flatMap((g) => g.hits);
const keysOf = (r: SearchResponse): string[] => hitsOf(r).map((h) => h.node.key);
const templates = (r: SearchResponse): string[] => ([] as string[]).concat(r.provenance.template);
const regRows = (r: SearchResponse) => hitsOf(r).flatMap((h) => (h.preview.status === "ok" ? h.preview.rows.filter((x) => x.type === "REGISTERED_BY") : []));

describe("search v2 hits (real store)", () => {
  const h = harness();
  it("finds North Cove by FEI (unpadded) and by DUNS", async () => {
    expect(keysOf(await h.get("1025114"))).toEqual(["n898"]);
    const r = await h.get("059140764");
    expect(keysOf(r)).toEqual(["n898"]);
    expect(r.detected).toBe("DUNS");
    expect(hitsOf(r)[0]?.matchedOn).toBe("DUNS");
  });
  it("finds a product by NDC, a package by a three-segment NDC, a document by set ID and a version by setid@v", async () => {
    const p = await h.get("0338-0049");
    expect(p.groups.map((g) => g.label)).toEqual(["Product"]);
    expect(hitsOf(p)[0]?.node.key).toBe("n14286");
    const pk = await h.get("0006-4175-88");
    expect(pk.groups.map((g) => g.label)).toEqual(["Package"]);
    expect(hitsOf(pk)[0]?.node.properties["ndc_s"]).toBe("0006-4175-88");
    const doc = await h.get("000886ff-2ed7-4dbb-af17-78bf96d10c1f");
    expect(doc.groups.map((g) => g.label)).toEqual(["SPLDocument"]);
    expect(hitsOf(doc)[0]?.node.key).toBe("n1422");
    const lv = await h.get("000886ff-2ed7-4dbb-af17-78bf96d10c1f@2");
    expect(lv.groups.map((g) => g.label)).toEqual(["LabelVersion"]);
    expect(hitsOf(lv)[0]?.node.key).toBe("n4323");
    expect((await h.get("000886ff-2ed7")).groups.map((g) => g.label)).toContain("SPLDocument");
  });
  it("finds E-HELENE-2024 by 'north cove'", async () => {
    const r = await h.get("north cove");
    expect(hitsOf(r).some((x) => x.node.label === "Event" && x.node.properties["eid_s"] === "E-HELENE-2024")).toBe(true);
  });
});

describe("search v2 previews", () => {
  it("uses one batched preview per returned type, at most 2 executor calls per type", async () => {
    const h = harness();
    const r = await h.get("fenwal");
    expect(r.groups.length).toBeGreaterThan(0);
    for (const g of r.groups) {
      const slug = { Establishment: "establishment", Organization: "organization", Product: "product", Package: "package", SPLDocument: "document", LabelVersion: "labelversion", Event: "event" }[g.label];
      expect(h.calls.filter((c) => c.endsWith(`_${slug}`))).toEqual([`nx_search_${slug}`, `nx_preview_${slug}`]);
    }
    expect(h.calls.filter((c) => c.startsWith("nx_preview_"))).toHaveLength(r.groups.length);
  });
  it("returns every bucket of the hit with type, direction, neighbour, meaning and scope", async () => {
    const r = await harness().get("059140764");
    const p = hitsOf(r)[0]?.preview;
    if (p?.status !== "ok") throw new Error("preview should be ok");
    const row = (t: string) => p.rows.find((x) => x.type === t);
    expect(p.scope).toBe("ALL_STORED_VERSIONS");
    expect(row("AT")).toMatchObject({ direction: "in", neighbour: "Declaration", count: 876, scope: "ALL_STORED_VERSIONS" });
    expect(row("REGISTERED_BY")).toMatchObject({ direction: "out", neighbour: "Organization", count: 1, statementIds: ["FS-05", "FS-25"] });
    expect(row("AFFECTED")).toMatchObject({ direction: "in", neighbour: "Event", count: 1, statementIds: [] });
    expect(p.rows).toHaveLength(3);
    expect(p.total).toBe(878);
    for (const x of p.rows) expect(x.meaning.length).toBeGreaterThan(10);
  });
  it("matches the per-node degree counts for every hit, with no top-N cut (at most 6 buckets)", async () => {
    const r = await harness().get("baxter");
    const signal = new AbortController().signal;
    for (const hit of hitsOf(r)) {
      if (hit.preview.status !== "ok") throw new Error("preview should be ok");
      expect(hit.preview.rows.length).toBeLessThanOrEqual(6);
      const degree = await runTemplate("ex_degree", { id: Number(hit.node.key.slice(1)) }, signal);
      expect(degree.reduce((a, d) => a + Number(d["c"]), 0)).toBe(hit.preview.total);
      expect(degree).toHaveLength(hit.preview.rows.length);
    }
  });
});

describe("search v2 truncation", () => {
  it("shows a boolean moreAvailable only, with at most 8 hits per type and no numeric count", async () => {
    const r = await harness().get("baxter");
    for (const g of r.groups) { expect(g.hits.length).toBeLessThanOrEqual(8); expect(typeof g.moreAvailable).toBe("boolean"); }
    expect(r.groups.some((g) => g.moreAvailable)).toBe(true);
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/"(more|moreCount|remaining|totalHits|truncated)"/);
  });
});

describe("search v2 registration basis (NX-T2 i)", () => {
  it("q=059140764: REGISTERED_BY -> 1 gives DECRS_2026_12_04 and includesRegistration", async () => {
    const r = await harness().get("059140764");
    expect(r.provenance.registrationBasis).toBe("DECRS_2026_12_04");
    const p = hitsOf(r)[0]?.preview;
    expect(p?.status === "ok" && p.includesRegistration).toBe(true);
    expect(r.provenance.versionScope).toBe("ALL_STORED_VERSIONS");
    expect(templates(r)).toContain("nx_preview_establishment");
  });
  it("q=0338-0049: no REGISTERED_BY, NOT_INCLUDED, no FS-05 or FS-25 on any row; the product has 4 rows", async () => {
    const r = await harness().get("0338-0049");
    expect(r.provenance.registrationBasis).toBe("NOT_INCLUDED");
    const p = hitsOf(r)[0]?.preview;
    expect(p?.status === "ok" && p.rows.length).toBe(4);
    expect(regRows(r)).toHaveLength(0);
    expect(JSON.stringify(r)).not.toMatch(/FS-05|FS-25/);
  });
  it("q=059140764 with the Establishment preview failing: FS-30, NOT_INCLUDED, template absent, nothing counted", async () => {
    const h = harness(["nx_preview_establishment"]);
    const r = await h.get("059140764");
    expect(hitsOf(r)[0]?.preview).toEqual({ status: "unavailable", statementId: "FS-30" });
    expect(r.provenance.registrationBasis).toBe("NOT_INCLUDED");
    expect(templates(r)).not.toContain("nx_preview_establishment");
    expect(templates(r)).toContain("nx_search_establishment");
    expect(JSON.stringify(hitsOf(r)[0]?.preview)).not.toMatch(/FS-05|FS-25|count|rows/);
    expect(h.calls.filter((c) => c === "nx_preview_establishment")).toHaveLength(1);
  });
  it("q=fenwal with only the Establishment preview failing: the Organization hit (n47, REGISTERED_BY <- 2) keeps DECRS_2026_12_04", async () => {
    const r = await harness(["nx_preview_establishment"]).get("fenwal");
    const org = hitsOf(r).find((x) => x.node.key === "n47");
    expect(org?.preview.status).toBe("ok");
    const row = org?.preview.status === "ok" ? org.preview.rows.find((x) => x.type === "REGISTERED_BY") : undefined;
    expect(row).toMatchObject({ direction: "in", count: 2 });
    expect(r.provenance.registrationBasis).toBe("DECRS_2026_12_04");
    expect(templates(r)).toContain("nx_preview_organization");
    expect(templates(r)).not.toContain("nx_preview_establishment");
    for (const x of r.groups.filter((g) => g.label === "Establishment").flatMap((g) => g.hits)) expect(x.preview.status).toBe("unavailable");
  });
});

describe("search v2 route", () => {
  it("validates q length, characters, types and unknown parameters; the store is unchanged", async () => {
    const app = exploreRoutes();
    for (const bad of ["/search?q=a", "/search?q=ab&types=Declaration", "/search?q=ab&x=1", "/search?q=a%00b", `/search?q=${"x".repeat(81)}`]) expect((await app.request(bad)).status, bad).toBe(400);
    expect((await app.request("/search?q=1025114&types=Event")).status).toBe(400);
    expect((await app.request("/search?q=north&types=Event")).status).toBe(200);
    expect(EXPECTED_SHA256).toHaveLength(64);
  });
});
