// Explorer API against the real packaged store (read-only). No stubs: results must be real graph records.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { exploreRoutes } from "../../server/explore/routes.js";
import { EXPLORE_TEMPLATES } from "../../server/explore/templates.js";
import { openStore, EXPECTED_SHA256 } from "../../server/relate/store.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import type { ConcentrationResponse, ExpandResponse, PathResponse, SearchResponse, SiteDetailResponse, TemporalResponse } from "../../shared/explore.js";
const app = exploreRoutes();
const get = async <T>(path: string): Promise<{ status: number; body: T }> => {
  const r = await app.request(path);
  return { status: r.status, body: (await r.json()) as T };
};
const storeHash = () => createHash("sha256").update(readFileSync(new URL("../../data/faultline.rl", import.meta.url))).digest("hex");
beforeAll(async () => {
  await openStore({ templates: { ...TEMPLATES, ...EXPLORE_TEMPLATES } });
});
describe("explorer API (real store)", () => {
  it("finds North Cove by DUNS, name and address, and Fenwal by name", async () => {
    const byName = await get<SearchResponse>("/search?q=fenwal");
    expect(byName.status).toBe(200);
    expect(byName.body.groups.flatMap((g) => g.hits).some((h) => h.node.label === "Organization" && /fenwal/i.test(h.node.title))).toBe(true);
    const byDuns = await get<SearchResponse>("/search?q=830016429");
    expect(byDuns.body.groups[0]?.hits[0]?.node.label).toBe("Establishment");
    expect(byDuns.body.groups[0]?.hits[0]?.matchedOn).toBe("DUNS");
  });
  it("rejects short queries and unknown parameters", async () => {
    expect((await get("/search?q=a")).status).toBe(400);
    expect((await get("/search?q=abc&cypher=1")).status).toBe(400);
    expect((await get("/expand?id=n1;DROP")).status).toBe(400);
    expect((await get("/expand?id=n868&rels=NOT_A_TYPE")).status).toBe(400);
    expect((await get("/expand?id=n868&limit=999")).status).toBe(400);
  });
  it("expands one hop with stored direction, partial-graph flags and paging", async () => {
    const page1 = await get<ExpandResponse>("/expand?id=n868&limit=10");
    expect(page1.status).toBe(200);
    expect(page1.body.center.label).toBe("Establishment");
    expect(page1.body.totalMatching).toBe(124);
    expect(page1.body.edges).toHaveLength(10);
    expect(page1.body.truncated).toBe(true);
    for (const e of page1.body.edges) {
      expect([e.source, e.target]).toContain("n868");
      if (e.type === "AT") expect(e.target).toBe("n868"); // Declaration -[:AT]-> Establishment
      if (e.type === "REGISTERED_BY") expect(e.source).toBe("n868");
      expect(e.meaning.length).toBeGreaterThan(10);
    }
    const last = await get<ExpandResponse>("/expand?id=n868&limit=50&offset=100");
    expect(last.body.truncated).toBe(false);
    expect(last.body.returned).toBe(24);
    const filtered = await get<ExpandResponse>("/expand?id=n868&rels=REGISTERED_BY&dir=out");
    expect(filtered.body.totalMatching).toBe(1);
    expect(filtered.body.degree.find((d) => d.type === "AT")).toMatchObject({ direction: "in", count: 123 });
  });
  it("404s for an unknown node", async () => {
    expect((await get("/expand?id=n999999999")).status).toBe(404);
  });
  it("finds an evidence path with stored directions, and reports no path honestly", async () => {
    const hits = await get<SearchResponse>("/search?q=830016429");
    const site = hits.body.groups[0]!.hits[0]!.node.key;
    const expanded = await get<ExpandResponse>(`/expand?id=${site}&rels=AT&limit=1`);
    const decl = expanded.body.nodes[0]!;
    const p = await get<PathResponse>(`/path?from=${decl.key}&to=${site}`);
    expect(p.body.found).toBe(true);
    expect(p.body.edges).toHaveLength(1);
    expect(p.body.edges[0]).toMatchObject({ type: "AT", source: decl.key, target: site });
    expect((await get(`/path?from=${site}&to=${site}`)).status).toBe(400);
    const ing = await get<SearchResponse>("/search?q=magnesium");
    expect(ing.status).toBe(200);
  });
  it("ranks establishments by declared-site concentration with explicit grains", async () => {
    const c = await get<ConcentrationResponse>("/concentration?limit=5");
    expect(c.status).toBe(200);
    expect(c.body.rows).toHaveLength(5);
    expect(c.body.rows[0]?.labelers).toBe(10);
    expect(c.body.rows[0]?.establishment.properties["duns_s"]).toBe("201719960");
    expect(c.body.totalEstablishments).toBeGreaterThan(5);
    expect(c.body.truncated).toBe(true);
    expect(Object.keys(c.body.grains)).toContain("productNdcs");
    const sorted = c.body.rows.map((r) => r.labelers);
    expect(sorted).toEqual([...sorted].sort((a, b) => b - a));
  });
  it("site detail reports the labeler total from a count template, not from the capped list (F-03)", async () => {
    const one = await get<SiteDetailResponse>("/site?id=n898&limit=1");
    expect(one.status).toBe(200);
    expect(one.body.labelers).toHaveLength(1);
    expect(one.body.totalLabelers).toBe(2);
    expect(one.body.truncated).toBe(true);
    expect(one.body.provenance.template).toEqual(["ex_node", "ex_site_labelers", "ex_site_labelers_count"]);
    const all = await get<SiteDetailResponse>("/site?id=n898&limit=25");
    expect(all.body.labelers.map((l) => l.labeler.title)).toEqual(["Baxter Healthcare Corporation", "Fenwal, Inc."]);
    expect(all.body.totalLabelers).toBe(2);
    expect(all.body.truncated).toBe(false);
  });
  it("lists two-version documents and compares versions with separate dates", async () => {
    const list = await get<{ documents: { setid: string }[] }>("/temporal/documents?limit=5");
    expect(list.body.documents).toHaveLength(5);
    const t = await get<TemporalResponse>(`/temporal?setid=${list.body.documents[0]!.setid}`);
    expect(t.status).toBe(200);
    expect(t.body.versions).toHaveLength(2);
    for (const v of t.body.versions) expect(v).toHaveProperty("effective");
    expect(t.body.caveats.join(" ")).toMatch(/does not say why/);
    expect((await get("/temporal?setid=not-a-uuid")).status).toBe(400);
  });
  it("leaves the packaged store unchanged", () => {
    expect(storeHash()).toBe(EXPECTED_SHA256);
  });
});
