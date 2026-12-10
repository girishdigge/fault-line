// V2-T0.2 hash-scoped server cache (V2-D§8, V2-R3.8): key = storeSha256 | sorted template ids | canonical params | versionScope; LRU of 256.
import { describe, expect, it } from "vitest";
import { CACHE_MAX_ENTRIES, cacheKey, canonicalJson, LruCache, type CacheKeyParts } from "../../server/explore/cache.js";
import { ExpandQuery } from "../../server/explore/service.js";
import { EXPECTED_SHA256 } from "../../server/relate/store.js";
import type { VersionScope } from "../../shared/explore.js";

const OTHER_SHA256 = "0".repeat(64);
const parts: CacheKeyParts = { storeSha256: EXPECTED_SHA256, templates: ["ex_node", "ex_expand", "ex_expand_count", "ex_degree"], params: { id: "n898", rels: ["AT"], dir: "any", offset: 0, limit: 5 }, versionScope: "ALL_STORED_VERSIONS" };

describe("cache keys are scoped by the store hash", () => {
  it("the same templates, params and scope under two different hashes give two different keys", () => {
    const a = cacheKey(parts);
    const b = cacheKey({ ...parts, storeSha256: OTHER_SHA256 });
    expect(a).not.toBe(b);
    expect(a.startsWith(`${EXPECTED_SHA256}|`)).toBe(true);
    expect(b.startsWith(`${OTHER_SHA256}|`)).toBe(true);
    // The rest of the key is identical: only the hash separates them.
    expect(a.slice(65)).toBe(b.slice(65));
    const cache = new LruCache<string>();
    cache.set(a, "from store A");
    cache.set(b, "from store B");
    expect([cache.get(a), cache.get(b), cache.size]).toEqual(["from store A", "from store B", 2]);
  });
  it("the hash cannot be omitted or malformed", () => {
    for (const storeSha256 of ["", "abc", EXPECTED_SHA256.toUpperCase(), `${EXPECTED_SHA256}0`, undefined as unknown as string]) {
      expect(() => cacheKey({ ...parts, storeSha256 })).toThrow(/storeSha256/);
    }
  });
  it("has the V2-D§8 structure: hash | sorted template ids | canonical JSON params | versionScope", () => {
    expect(cacheKey(parts)).toBe(`${EXPECTED_SHA256}|ex_degree,ex_expand,ex_expand_count,ex_node|{"dir":"any","id":"n898","limit":5,"offset":0,"rels":["AT"]}|ALL_STORED_VERSIONS`);
  });
});

describe("template ids are sorted and de-duplicated", () => {
  it("order and repetition of template ids do not change the key; a single id equals a one-element list", () => {
    const k = cacheKey(parts);
    expect(cacheKey({ ...parts, templates: ["ex_degree", "ex_node", "ex_expand_count", "ex_expand", "ex_node"] })).toBe(k);
    expect(cacheKey({ ...parts, templates: "ex_node" })).toBe(cacheKey({ ...parts, templates: ["ex_node"] }));
  });
  it("a different template set gives a different key", () => {
    expect(cacheKey({ ...parts, templates: ["ex_node", "ex_expand"] })).not.toBe(cacheKey(parts));
  });
  it("rejects an empty or malformed template list", () => {
    expect(() => cacheKey({ ...parts, templates: [] })).toThrow(/template/);
    expect(() => cacheKey({ ...parts, templates: ["ex_node|x"] })).toThrow(/template/);
  });
});

describe("canonical params and version scope", () => {
  it("object key order never matters, at any depth", () => {
    expect(canonicalJson({ b: 1, a: { d: [3, 1], c: null } })).toBe(canonicalJson({ a: { c: null, d: [3, 1] }, b: 1 }));
    expect(canonicalJson({ b: 1, a: { d: [3, 1], c: null } })).toBe('{"a":{"c":null,"d":[3,1]},"b":1}');
    const reordered = { limit: 5, offset: 0, dir: "any", rels: ["AT"], id: "n898" };
    expect(cacheKey({ ...parts, params: reordered })).toBe(cacheKey(parts));
  });
  it("array order is kept (an ordered value stays distinct); set-like filters are canonicalised by the schema", () => {
    expect(canonicalJson(["a", "b"])).not.toBe(canonicalJson(["b", "a"]));
    const a = ExpandQuery.parse({ id: "n898", rels: "REGISTERED_BY,AT,AT" });
    const b = ExpandQuery.parse({ limit: "25", rels: "AT,REGISTERED_BY", id: "n898" });
    expect(a).toEqual({ id: "n898", rels: ["AT", "REGISTERED_BY"], dir: "any", offset: 0, limit: 25 });
    expect(cacheKey({ ...parts, params: a })).toBe(cacheKey({ ...parts, params: b }));
  });
  it("different validated values give different keys, including values that contain the separator", () => {
    expect(cacheKey({ ...parts, params: { ...parts.params, limit: 6 } })).not.toBe(cacheKey(parts));
    expect(cacheKey({ ...parts, params: { q: "a|b" } })).not.toBe(cacheKey({ ...parts, params: { q: "a" } }));
    expect(cacheKey({ ...parts, params: { q: "1" } })).not.toBe(cacheKey({ ...parts, params: { q: 1 } }));
    expect(cacheKey({ ...parts, params: { q: null } })).not.toBe(cacheKey({ ...parts, params: {} }));
  });
  it("the version scope is part of the key even when the params are identical", () => {
    const scopes: VersionScope[] = ["ALL_STORED_VERSIONS", "CURRENT", "NORTH_COVE_ASOF_2024_09_25", "EXPLICIT_VERSION_PAIR", "NOT_APPLICABLE"];
    expect(new Set(scopes.map((versionScope) => cacheKey({ ...parts, versionScope }))).size).toBe(5);
    expect(() => cacheKey({ ...parts, versionScope: "AS_OF" as VersionScope })).toThrow(/versionScope/);
  });
  it("rejects values that have no canonical JSON form", () => {
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY, undefined, () => 1, 1n]) expect(() => canonicalJson({ v })).toThrow(/canonicalJson/);
  });
});

describe("LRU bound", () => {
  it("defaults to 256 entries", () => {
    expect(CACHE_MAX_ENTRIES).toBe(256);
    expect(new LruCache().maxEntries).toBe(256);
  });
  it("never holds more than 256 entries and evicts the least recently used", () => {
    const cache = new LruCache<number>();
    const key = (i: number) => cacheKey({ ...parts, params: { ...parts.params, offset: i } });
    for (let i = 0; i < 256; i++) cache.set(key(i), i);
    expect(cache.size).toBe(256);
    expect(cache.get(key(0))).toBe(0); // read: key 0 becomes the most recently used
    for (let i = 256; i < 300; i++) cache.set(key(i), i);
    expect(cache.size).toBe(256);
    expect(cache.has(key(0))).toBe(true);
    for (let i = 1; i <= 44; i++) expect(cache.has(key(i)), `entry ${i}`).toBe(false);
    expect(cache.has(key(45))).toBe(true);
    expect(cache.get(key(299))).toBe(299);
  });
  it("overwriting a key does not grow the cache", () => {
    const cache = new LruCache<number>(2);
    cache.set("a", 1);
    cache.set("a", 2);
    cache.set("b", 3);
    expect([cache.size, cache.get("a")]).toEqual([2, 2]);
    expect(() => new LruCache(0)).toThrow(/maxEntries/);
  });
});
