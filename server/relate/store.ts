// Read-only Relate store (design §3, requirements 2.1-2.4).
// One Database handle opened readOnly, one connection, 5 s statement timeout, queryAsync with parameterized templates only.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { Connection, ParamValue } from "@relate/relate";
import { diffFingerprint, measureFingerprint, readExpectedFingerprint, readPackagedHash, sha256OfFile, type StoreFingerprint } from "./fingerprint.js";
import { convertRow } from "./values.js";

export type StoreErrorCode = "STORE_OPEN_FAILED" | "STORE_FINGERPRINT_MISMATCH";

export class StoreError extends Error {
  constructor(readonly code: StoreErrorCode, message: string, options?: ErrorOptions) {
    super(`${code}: ${message}`, options);
    this.name = "StoreError";
  }
}

export type Params = Record<string, ParamValue>;
export type Row = Record<string, unknown>;
/** Template id -> Cypher text. The five production templates are supplied by server/tools (T3.1). */
export type TemplateMap = Readonly<Record<string, string>>;

export const STATEMENT_TIMEOUT_MS = 5000;
export const EXPECTED_SHA256 = "cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c";

const root = (rel: string): string => fileURLToPath(new URL(`../../${rel}`, import.meta.url));

export interface OpenStoreOptions {
  storePath?: string;
  storeDocPath?: string;
  fixturePath?: string;
  templates?: TemplateMap;
  /** Defaults to 5000. Exposed only so tests can shorten it; the server never overrides it. */
  statementTimeoutMs?: number;
}

export interface StoreInfo {
  sha256: string;
  nodes: number;
  relationships: number;
  fingerprint: StoreFingerprint;
}

interface OpenStore {
  conn: Connection;
  templates: TemplateMap;
  info: StoreInfo;
}
let current: OpenStore | undefined;

export async function openStore(options: OpenStoreOptions = {}): Promise<StoreInfo> {
  const storePath = options.storePath ?? root("data/faultline.rl");
  const docPath = options.storeDocPath ?? root("data/STORE.md");
  const fixturePath = options.fixturePath ?? root("tests/fixtures/faultline-baseline.json");

  let sha256: string;
  let expectedHash: string;
  let expected: StoreFingerprint;
  try {
    sha256 = sha256OfFile(storePath);
    expectedHash = readPackagedHash(docPath);
    expected = readExpectedFingerprint(fixturePath);
  } catch (e) {
    throw new StoreError("STORE_OPEN_FAILED", `cannot read store or reference data: ${(e as Error).message}`, { cause: e });
  }
  if (sha256 !== expectedHash || sha256 !== EXPECTED_SHA256) {
    throw new StoreError("STORE_FINGERPRINT_MISMATCH", `SHA-256 ${sha256} != packaged ${expectedHash}`);
  }

  let conn: Connection;
  try {
    const { Database } = createRequire(import.meta.url)("@relate/relate") as typeof import("@relate/relate");
    conn = Database.open(storePath, { readOnly: true }).connect();
    conn.setStatementTimeout(options.statementTimeoutMs ?? STATEMENT_TIMEOUT_MS);
  } catch (e) {
    throw new StoreError("STORE_OPEN_FAILED", (e as Error).message, { cause: e });
  }

  let fingerprint: StoreFingerprint;
  try {
    fingerprint = await measureFingerprint(async (c) => (await conn.queryAsync(c)).rows as Row[]);
  } catch (e) {
    throw new StoreError("STORE_OPEN_FAILED", `fingerprint query failed: ${(e as Error).message}`, { cause: e });
  }
  const diffs = diffFingerprint(fingerprint, expected);
  if (diffs.length > 0) throw new StoreError("STORE_FINGERPRINT_MISMATCH", diffs.join("; "));

  const info: StoreInfo = { sha256, nodes: fingerprint.nodes, relationships: fingerprint.relationships, fingerprint };
  current = { conn, templates: options.templates ?? {}, info };
  return info;
}

export function storeInfo(): StoreInfo {
  if (!current) throw new StoreError("STORE_OPEN_FAILED", "store is not open");
  return current.info;
}

/** Runs a fixed template with parameters. The cancel signal is checked before and after the query. */
export async function runTemplate(id: string, params: Params, signal: AbortSignal): Promise<Row[]> {
  if (!current) throw new StoreError("STORE_OPEN_FAILED", "store is not open");
  const cypher = Object.hasOwn(current.templates, id) ? current.templates[id] : undefined;
  if (cypher === undefined) throw new Error(`unknown template id: ${id}`);
  signal.throwIfAborted();
  const result = await current.conn.queryAsync(cypher, params);
  signal.throwIfAborted();
  return (result.rows as Row[]).map(convertRow);
}
