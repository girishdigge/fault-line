// Hash-scoped server cache for explore results (V2-D§8, V2-R3.8). One LRU per process, at most 256 entries.
// Key: storeSha256 | sorted template ids | canonical JSON of validated params | versionScope. The store hash is never omitted.
import type { ProvenanceParams, VersionScope } from "../../shared/explore.js";
import { VERSION_SCOPES } from "../../shared/explore.js";

export const CACHE_MAX_ENTRIES = 256;
const SHA256 = /^[0-9a-f]{64}$/;
const TEMPLATE_ID = /^[a-z][a-z0-9_]*$/;

/** Deterministic JSON: object keys sorted at every depth, array order kept, only JSON-safe values accepted. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("canonicalJson: non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  throw new Error(`canonicalJson: unsupported ${typeof value}`);
}

export interface CacheKeyParts {
  storeSha256: string;
  /** Every contributing template id; order does not matter. */
  templates: string | readonly string[];
  /** Validated request values (the same object recorded in provenance.params). */
  params: ProvenanceParams;
  versionScope: VersionScope;
}

export function cacheKey(k: CacheKeyParts): string {
  if (!SHA256.test(k.storeSha256)) throw new Error("cacheKey: storeSha256 must be a 64-character lowercase hex SHA-256");
  const ids = [...new Set(typeof k.templates === "string" ? [k.templates] : k.templates)].sort();
  if (ids.length === 0 || ids.some((t) => !TEMPLATE_ID.test(t))) throw new Error("cacheKey: template ids must be non-empty identifiers");
  if (!(VERSION_SCOPES as readonly string[]).includes(k.versionScope)) throw new Error("cacheKey: unknown versionScope");
  return `${k.storeSha256}|${ids.join(",")}|${canonicalJson(k.params)}|${k.versionScope}`;
}

/** Least-recently-used map with a hard entry bound. A read refreshes recency; an insert beyond the bound evicts the oldest. */
export class LruCache<V> {
  private readonly map = new Map<string, V>();
  constructor(readonly maxEntries: number = CACHE_MAX_ENTRIES) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) throw new Error("LruCache: maxEntries must be a positive integer");
  }
  get size(): number {
    return this.map.size;
  }
  has(key: string): boolean {
    return this.map.has(key);
  }
  get(key: string): V | undefined {
    if (!this.map.has(key)) return undefined;
    const v = this.map.get(key) as V;
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }
  set(key: string, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value as string;
      this.map.delete(oldest);
    }
  }
}
