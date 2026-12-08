// D-01..D-03 and read-only enforcement for server/relate/store.ts. Requirements 2.1-2.4.
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EXPECTED_SHA256, openStore, runTemplate, StoreError, storeInfo } from "../../server/relate/store.js";
import { convertBigint, convertValue } from "../../server/relate/values.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const storePath = `${root}data/faultline.rl`;
const sha = (p: string): string => createHash("sha256").update(readFileSync(p)).digest("hex");
const signal = new AbortController().signal;

const templates = {
  count_nodes: "MATCH (n) RETURN count(n) AS n",
  by_duns: "MATCH (e:Establishment {duns_s: $duns}) RETURN e.fei AS fei, e.duns_s AS duns",
  one_node: "MATCH (e:Establishment {duns_s: $duns}) RETURN e",
  one_rel: "MATCH (:Event)-[r:AFFECTED]->(:Establishment) RETURN r LIMIT 1",
  write: "CREATE (:X)",
  slow: "MATCH (a:Package), (b:Package), (c:Package) WHERE a.ndc <> b.ndc AND b.ndc <> c.ndc RETURN count(*) AS n",
};

beforeAll(async () => {
  await openStore({ templates });
});
afterAll(() => {
  expect(sha(storePath)).toBe(EXPECTED_SHA256);
});

describe("D-01 read-only open", () => {
  it("opens the store and reports counts", () => {
    const info = storeInfo();
    expect(info.nodes).toBe(47283);
    expect(info.relationships).toBe(83085);
    expect(info.sha256).toBe(EXPECTED_SHA256);
  });
  it("runs parameterized templates and returns converted rows", async () => {
    expect(await runTemplate("count_nodes", {}, signal)).toEqual([{ n: 47283 }]);
    expect(await runTemplate("by_duns", { duns: "059140764" }, signal)).toEqual([{ fei: "0001025114", duns: "059140764" }]);
  });
  it("captures nodes and relationships without numeric ids", async () => {
    const [n] = await runTemplate("one_node", { duns: "059140764" }, signal);
    const node = n?.["e"] as Record<string, unknown>;
    expect(node["kind"]).toBe("node");
    expect(node["labels"]).toEqual(["Establishment"]);
    expect(node).not.toHaveProperty("id");
    const [r] = await runTemplate("one_rel", {}, signal);
    const rel = r?.["r"] as Record<string, unknown>;
    expect(rel["kind"]).toBe("relationship");
    expect(rel["type"]).toBe("AFFECTED");
    expect(rel["startElementId"]).toEqual(expect.any(String));
    expect(rel["endElementId"]).toEqual(expect.any(String));
  });
  it("rejects unknown template ids and aborted signals", async () => {
    await expect(runTemplate("nope", {}, signal)).rejects.toThrow(/unknown template/);
    const ac = new AbortController();
    ac.abort();
    await expect(runTemplate("count_nodes", {}, ac.signal)).rejects.toThrow();
  });
});

describe("D-02 hash", () => {
  it("matches the packaged hash", () => {
    expect(sha(storePath)).toBe(EXPECTED_SHA256);
  });
});

describe("D-03 fingerprint", () => {
  it("records label and relationship-type counts with no Organization-Organization edge", () => {
    const fp = storeInfo().fingerprint;
    expect(fp.labels["Declaration"]).toBe(11911);
    expect(fp.relationshipTypes["FOR"]).toBe(11585);
    expect(fp.organizationToOrganization).toBe(0);
  });
  it("exits with STORE_FINGERPRINT_MISMATCH for a modified store copy", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fl-store-"));
    try {
      const copy = join(dir, "faultline.rl");
      copyFileSync(storePath, copy);
      const buf = readFileSync(copy);
      buf[buf.length - 1] = (buf[buf.length - 1] ?? 0) ^ 0xff;
      writeFileSync(copy, buf);
      await expect(openStore({ storePath: copy })).rejects.toMatchObject({ code: "STORE_FINGERPRINT_MISMATCH" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("reports STORE_OPEN_FAILED for a missing store", async () => {
    const err = await openStore({ storePath: join(tmpdir(), "fl-missing.rl") }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StoreError);
    expect(err).toMatchObject({ code: "STORE_OPEN_FAILED" });
  });
});

describe("read-only enforcement", () => {
  it("rejects a write statement", async () => {
    await expect(runTemplate("write", {}, signal)).rejects.toThrow();
    expect(await runTemplate("count_nodes", {}, signal)).toEqual([{ n: 47283 }]);
  });
});

describe("statement timeout", () => {
  it("cuts off a read that runs longer than 5 s", async () => {
    const t0 = Date.now();
    await expect(runTemplate("slow", {}, signal)).rejects.toMatchObject({
      code: "Neo.ClientError.Transaction.TransactionTimedOutClientConfiguration",
    });
    const ms = Date.now() - t0;
    expect(ms).toBeGreaterThanOrEqual(4500);
    expect(ms).toBeLessThan(15000);
    expect(await runTemplate("count_nodes", {}, signal)).toEqual([{ n: 47283 }]);
  }, 30000);
});

describe("value conversion", () => {
  it("converts bigint by the 2^53 rule", () => {
    expect(convertBigint(2n ** 53n)).toBe(9007199254740992);
    expect(convertBigint(2n ** 53n + 1n)).toBe("9007199254740993");
    expect(convertBigint(-(2n ** 53n) - 1n)).toBe("-9007199254740993");
    expect(convertValue([1n, { a: 2n ** 60n }])).toEqual([1, { a: String(2n ** 60n) }]);
  });
});
