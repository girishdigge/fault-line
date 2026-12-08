// D-02: the packaged store hash equals the expected hash and the store is unchanged after a read-only open.
// Requirements 2.2, 11.1, 13.3.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const EXPECTED = "cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c";
const root = fileURLToPath(new URL("../..", import.meta.url));
const store = `${root}data/faultline.rl`;
const sha = () => createHash("sha256").update(readFileSync(store)).digest("hex");

describe("D-02 packaged store", () => {
  it("has the expected size and SHA-256", () => {
    expect(statSync(store).size).toBe(2969600);
    expect(sha()).toBe(EXPECTED);
  });

  it("records the packaged hash in STORE.md", () => {
    const doc = readFileSync(`${root}data/STORE.md`, "utf8");
    expect(doc).toMatch(new RegExp(`packaged_sha256 \\| \`${EXPECTED}\``));
  });

  it("is not tracked by Git LFS", () => {
    const out = execFileSync("git", ["check-attr", "-a", "data/faultline.rl"], { cwd: root, encoding: "utf8" });
    expect(out).not.toMatch(/lfs/i);
  });

  it("verify-store.mjs prints counts and leaves the hash unchanged", () => {
    const out = execFileSync("node", ["scripts/verify-store.mjs"], { cwd: root, encoding: "utf8" });
    expect(out).toContain(EXPECTED);
    expect(out).toContain("nodes 47283");
    expect(out).toContain("relationships 83085");
    expect(sha()).toBe(EXPECTED);
  });
});
