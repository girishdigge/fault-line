// NX-T3 neighbourhood summary, first ring and group pages on the real store.
import { beforeAll, describe, expect, it } from "vitest";
import { createExploreService } from "../../server/explore/service.js";
import { exploreRoutes } from "../../server/explore/routes.js";
import { EXPLORE_TEMPLATES } from "../../server/explore/templates.js";
import { openStore } from "../../server/relate/store.js";
import { TEMPLATES } from "../../server/tools/templates.js";
import type { GroupPage, NeighbourhoodSummary } from "../../shared/explore/neighbourhood.js";

beforeAll(async () => { await openStore({ templates: { ...TEMPLATES, ...EXPLORE_TEMPLATES } }); });
const app = exploreRoutes(createExploreService());
const hood = async (id: string, extra = ""): Promise<NeighbourhoodSummary> => {
  const r = await app.request(`/neighbourhood?id=${id}${extra}`);
  expect(r.status).toBe(200);
  return (await r.json()) as NeighbourhoodSummary;
};
const page = async (id: string, sig: string, offset = 0, limit = 50): Promise<GroupPage> => {
  const r = await app.request(`/group?id=${id}&sig=${encodeURIComponent(sig)}&offset=${offset}&limit=${limit}`);
  expect(r.status).toBe(200);
  return (await r.json()) as GroupPage;
};
const shape = (s: NeighbourhoodSummary) => ({
  buckets: s.buckets.length,
  inlineNodes: s.firstRing.inline.reduce((a, i) => a + i.nodes.length, 0),
  groups: s.firstRing.groups.length,
  ring: s.firstRing.slotsUsed,
  deferred: s.firstRing.deferred.length,
  deferredRels: s.firstRing.deferred.reduce((a, b) => a + b.count, 0),
});

describe("first rings on the real store (NX-D§6.3 table)", () => {
  it("n898 North Cove: 9 buckets, 7 inline + 6 groups = 13, none deferred, facet counts sum to 876", async () => {
    const s = await hood("n898");
    expect(shape(s)).toEqual({ buckets: 9, inlineNodes: 7, groups: 6, ring: 13, deferred: 0, deferredRels: 0 });
    expect(s.firstRing.inline).toHaveLength(3);
    expect(s.buckets.filter((b) => b.signature.type === "AT").reduce((a, b) => a + b.count, 0)).toBe(876);
    expect(s.totalRelationships).toBe(878);
    expect(s.bucketsTruncated).toBe(false);
  });
  it("n889 Hospira: 10 buckets, 2 inline + 8 groups = 10", async () => {
    expect(shape(await hood("n889"))).toMatchObject({ buckets: 10, inlineNodes: 2, groups: 8, ring: 10, deferred: 0 });
  });
  it("n950 Apotheca: 33 buckets, 15 inline + 9 groups = 24, 18 deferred (121 relationships)", async () => {
    expect(shape(await hood("n950"))).toEqual({ buckets: 33, inlineNodes: 15, groups: 9, ring: 24, deferred: 18, deferredRels: 121 });
  });
  it("n888 GLAND PHARMA: 27 buckets, 23 inline + 1 group = 24, 18 deferred (91)", async () => {
    expect(shape(await hood("n888"))).toEqual({ buckets: 27, inlineNodes: 23, groups: 1, ring: 24, deferred: 18, deferredRels: 91 });
  });
  it("n1146 Pharma Nobis: 25 buckets, 24 inline, 1 deferred (1)", async () => {
    expect(shape(await hood("n1146"))).toEqual({ buckets: 25, inlineNodes: 24, groups: 0, ring: 24, deferred: 1, deferredRels: 1 });
  });
  it("is deterministic: the same request gives the same buckets and ring", async () => {
    const [a, b] = [await hood("n950"), await hood("n950")];
    expect(a.buckets).toEqual(b.buckets);
    expect(a.firstRing).toEqual(b.firstRing);
    expect(a.buckets.length).toBeLessThanOrEqual(40);
  });
});

describe("group pages", () => {
  const BAXTER = "t=AT;d=in;l=Declaration;op=manufacture;lab=n35";
  it("Baxter manufacture pages at n898 reach 165 unique declarations", async () => {
    const seen: string[] = [];
    const totals = new Set<number>();
    for (let offset = 0; ; offset += 50) {
      const p = await page("n898", BAXTER, offset, 50);
      totals.add(p.total);
      seen.push(...p.nodes.map((n) => n.key));
      expect(p.edges.every((e) => e.type === "AT" && e.target === "n898")).toBe(true);
      if (!p.truncated) break;
    }
    expect([...totals]).toEqual([165]);
    expect(seen).toHaveLength(165);
    expect(new Set(seen).size).toBe(165);
  });
  it("Ingredient n33719 has one 627-member bucket; LabelVersion n5673 has a 230-member manufacture bucket", async () => {
    const ing = await hood("n33719");
    expect(ing.buckets).toHaveLength(1);
    expect(ing.buckets[0]).toMatchObject({ count: 627, sigKey: "t=CONTAINS;d=in;l=Product" });
    expect(ing.firstRing.groups).toHaveLength(1);
    const lv = await hood("n5673");
    const decl = lv.buckets.find((b) => b.signature.type === "DECLARES");
    expect(decl).toMatchObject({ count: 230, sigKey: "t=DECLARES;d=out;l=Declaration;op=manufacture", signature: { direction: "out" } });
    expect((await page("n5673", decl?.sigKey ?? "")).total).toBe(230);
  });
  it("a group page reports total, offset, returned and truncated", async () => {
    const p = await page("n33719", "t=CONTAINS;d=in;l=Product", 600, 50);
    expect(p).toMatchObject({ total: 627, offset: 600, returned: 27, truncated: false });
    expect((await page("n33719", "t=CONTAINS;d=in;l=Product", 0, 10))).toMatchObject({ returned: 10, truncated: true });
  });
});

describe("provenance and registration basis", () => {
  it("n898 and n889 return REGISTERED_BY buckets: DECRS_2026_12_04, ALL_STORED_VERSIONS", async () => {
    for (const id of ["n898", "n889"]) {
      const s = await hood(id);
      expect(s.provenance.registrationBasis).toBe("DECRS_2026_12_04");
      expect(s.provenance.versionScope).toBe("ALL_STORED_VERSIONS");
      expect(s.provenance.route).toBe("/api/explore/neighbourhood");
    }
  });
  it("ingredient n33719 and product n7431 are NOT_INCLUDED", async () => {
    for (const id of ["n33719", "n7431"]) expect((await hood(id)).provenance.registrationBasis).toBe("NOT_INCLUDED");
  });
  it("a relationship filter without REGISTERED_BY gives NOT_INCLUDED at n898; the group route follows the group type", async () => {
    const s = await hood("n898", "&rels=AT");
    expect(s.buckets.every((b) => b.signature.type === "AT")).toBe(true);
    expect(s.provenance.registrationBasis).toBe("NOT_INCLUDED");
    expect((await page("n898", "t=REGISTERED_BY;d=out;l=Organization")).provenance.registrationBasis).toBe("DECRS_2026_12_04");
    expect((await page("n898", "t=AFFECTED;d=in;l=Event")).provenance.registrationBasis).toBe("NOT_INCLUDED");
  });
});

describe("request validation", () => {
  it("rejects an invalid signature with 400", async () => {
    for (const sig of ["", "garbage", "t=NOPE;d=in;l=Declaration", "t=AT;d=sideways;l=Declaration", "t=AT;d=in;l=Nothing", "t=AT;d=in;l=Declaration;x=1", "t=AT;d=in;l=Declaration;op=nope;lab=none", "t=AT;d=in;l=Declaration;op=manufacture", "t=CONTAINS;d=in;l=Product;op=manufacture"]) {
      expect((await app.request(`/group?id=n898&sig=${encodeURIComponent(sig)}`)).status, sig).toBe(400);
    }
  });
  it("rejects bad keys, limits, unknown and repeated parameters", async () => {
    const sig = "t=AFFECTED;d=in;l=Event";
    for (const u of ["/group?id=x1&sig=" + sig, `/group?id=n898&sig=${sig}&limit=51`, `/group?id=n898&sig=${sig}&limit=0`, `/group?id=n898&sig=${sig}&z=1`, "/group?id=n898", "/neighbourhood?id=bad", "/neighbourhood?id=n898&rels=NOPE", "/neighbourhood?id=n898&x=1"]) {
      expect((await app.request(u)).status, u).toBe(400);
    }
    expect((await app.request("/neighbourhood?id=n999999999")).status).toBe(404);
  });
});
