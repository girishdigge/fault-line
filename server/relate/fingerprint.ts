// Store identity checks: SHA-256 against data/STORE.md and the count fingerprint (requirements 2.2).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export interface StoreFingerprint {
  nodes: number;
  relationships: number;
  labels: Record<string, number>;
  relationshipTypes: Record<string, number>;
  organizationToOrganization: number;
}

export function sha256OfFile(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** The `packaged_sha256` recorded in data/STORE.md. */
export function readPackagedHash(storeDocPath: string): string {
  const m = /packaged_sha256\s*\|\s*`([0-9a-f]{64})`/.exec(readFileSync(storeDocPath, "utf8"));
  if (!m?.[1]) throw new Error(`no packaged_sha256 in ${storeDocPath}`);
  return m[1];
}

interface FixtureCount { n: number }
/** The expected fingerprint from tests/fixtures/faultline-baseline.json (counts only; its hash field is not used). */
export function readExpectedFingerprint(fixturePath: string): StoreFingerprint {
  const s = (JSON.parse(readFileSync(fixturePath, "utf8")) as { store: Record<string, unknown> }).store;
  const toMap = (rows: unknown, key: string): Record<string, number> =>
    Object.fromEntries((rows as Array<Record<string, unknown> & FixtureCount>).map((r) => [String(r[key]), r.n]));
  return {
    nodes: s["nodes"] as number,
    relationships: s["relationships"] as number,
    labels: toMap(s["labels"], "label"),
    relationshipTypes: toMap(s["relationship_types"], "type"),
    organizationToOrganization: s["organization_to_organization_relationships"] as number,
  };
}

export interface CountQuery { (cypher: string): Promise<Array<Record<string, unknown>>> }

/** Measures the fingerprint of an open store with read-only count queries. */
export async function measureFingerprint(q: CountQuery): Promise<StoreFingerprint> {
  const num = (v: unknown): number => Number(v);
  const one = async (c: string): Promise<number> => num((await q(c))[0]?.["n"]);
  const labels: Record<string, number> = {};
  for (const r of await q("MATCH (n) UNWIND labels(n) AS l RETURN l AS k, count(*) AS n")) labels[String(r["k"])] = num(r["n"]);
  const relationshipTypes: Record<string, number> = {};
  for (const r of await q("MATCH ()-[r]->() RETURN type(r) AS k, count(*) AS n")) relationshipTypes[String(r["k"])] = num(r["n"]);
  return {
    nodes: await one("MATCH (n) RETURN count(n) AS n"),
    relationships: await one("MATCH ()-[r]->() RETURN count(r) AS n"),
    labels,
    relationshipTypes,
    organizationToOrganization: await one("MATCH (:Organization)-[r]-(:Organization) RETURN count(r) AS n"),
  };
}

/** Human-readable differences; empty when equal. */
export function diffFingerprint(actual: StoreFingerprint, expected: StoreFingerprint): string[] {
  const out: string[] = [];
  const cmp = (name: string, a: unknown, e: unknown): void => {
    if (JSON.stringify(a) !== JSON.stringify(e)) out.push(`${name}: expected ${JSON.stringify(e)}, got ${JSON.stringify(a)}`);
  };
  const sorted = (m: Record<string, number>): Array<[string, number]> => Object.entries(m).sort(([a], [b]) => a.localeCompare(b));
  cmp("nodes", actual.nodes, expected.nodes);
  cmp("relationships", actual.relationships, expected.relationships);
  cmp("labels", sorted(actual.labels), sorted(expected.labels));
  cmp("relationshipTypes", sorted(actual.relationshipTypes), sorted(expected.relationshipTypes));
  cmp("organizationToOrganization", actual.organizationToOrganization, expected.organizationToOrganization);
  return out;
}
