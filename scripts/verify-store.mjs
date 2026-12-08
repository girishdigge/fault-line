// Verify the packaged Relate store: SHA-256 and node/relationship counts (read-only open).
// Usage: node scripts/verify-store.mjs [path-to-store]   Exit 0 on match, 1 on mismatch or open failure.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export const EXPECTED_SHA256 = "cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c";
export const EXPECTED_NODES = 47283;
export const EXPECTED_RELATIONSHIPS = 83085;
const DEFAULT_STORE = fileURLToPath(new URL("../data/faultline.rl", import.meta.url));

export function sha256File(path) {
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    createReadStream(path).on("data", (d) => h.update(d)).on("error", reject).on("end", () => resolve(h.digest("hex")));
  });
}

async function main() {
  const store = process.argv[2] ?? DEFAULT_STORE;
  const hash = await sha256File(store);
  console.log(`sha256   ${hash}`);
  console.log(`expected ${EXPECTED_SHA256}`);
  if (hash !== EXPECTED_SHA256) {
    console.error("MISMATCH: store hash differs from the expected hash");
    process.exit(1);
  }
  const { Database } = createRequire(import.meta.url)("@relate/relate");
  const conn = Database.open(store, { readOnly: true }).connect();
  const count = async (q) => Number((await conn.queryAsync(q)).rows[0].n);
  const nodes = await count("MATCH (n) RETURN count(n) AS n");
  const rels = await count("MATCH ()-[r]->() RETURN count(r) AS n");
  console.log(`nodes ${nodes} (expected ${EXPECTED_NODES})`);
  console.log(`relationships ${rels} (expected ${EXPECTED_RELATIONSHIPS})`);
  if (nodes !== EXPECTED_NODES || rels !== EXPECTED_RELATIONSHIPS) {
    console.error("MISMATCH: counts differ from the expected counts");
    process.exit(1);
  }
  const after = await sha256File(store);
  if (after !== hash) {
    console.error("MISMATCH: store hash changed while verifying");
    process.exit(1);
  }
  console.log("OK");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(`verify-store failed: ${err?.message ?? err}`);
    process.exit(1);
  });
}
