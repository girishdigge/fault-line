// REPO-03: secrets stay out of git. `.env` and `.env.*` are ignored; `.env.example` is tracked.
// Requirements 13.3.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

function git(args: string[]): { code: number; out: string } {
  try {
    const out = execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { code: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string };
    return { code: e.status ?? -1, out: e.stdout ?? "" };
  }
}

const isIgnored = (path: string) => git(["check-ignore", "-q", "--no-index", path]).code === 0;

describe("REPO-03 ignore rules", () => {
  it("ignores .env and .env.* variants", () => {
    for (const p of [".env", ".env.local", ".env.production", "server/.env"]) {
      expect(isIgnored(p), p).toBe(true);
    }
  });

  it("does not ignore .env.example and tracks it", () => {
    expect(isIgnored(".env.example")).toBe(false);
    expect(git(["ls-files", "--error-unmatch", ".env.example"]).code).toBe(0);
  });

  it("never tracks .env", () => {
    expect(git(["ls-files", "--", ".env", ".env.*"]).out.split("\n").filter((l) => l && l !== ".env.example")).toEqual([]);
  });

  it(".env.example declares only an empty OPENAI_API_KEY", () => {
    const vars = readFileSync(new URL("../../.env.example", import.meta.url), "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
    expect(vars).toEqual(["OPENAI_API_KEY="]);
  });
});
