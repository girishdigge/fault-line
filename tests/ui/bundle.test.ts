// S-03: the built bundle contains no key and no OpenAI URL (requirement 13.2). Vitest: needs only the local toolchain.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB = new URL("../../web/", import.meta.url).pathname;
let out = "";
const files: string[] = [];
function walk(dir: string): void {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
}

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), "fl-bundle-"));
  execFileSync("npx", ["vite", "build", "--outDir", out, "--emptyOutDir"], { cwd: WEB, stdio: "pipe", env: { ...process.env, NODE_ENV: "production", OPENAI_API_KEY: "sk-test-DUMMY-KEY-1234567890" } });
  walk(out);
}, 120_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("S-03 bundle scan", () => {
  it("has built assets", () => {
    expect(files.some((f) => f.endsWith(".js"))).toBe(true);
  });
  it("contains no key-shaped string, no key value and no api.openai.com", () => {
    const text = files.map((f) => readFileSync(f, "utf8")).join("\n");
    expect(text).not.toMatch(/(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{8,}/);
    expect(text).not.toContain("DUMMY-KEY");
    expect(text).not.toContain("api.openai.com");
    expect(text).not.toContain("OPENAI_API_KEY");
  });
  it("omits the dev-only test hook", () => {
    expect(files.map((f) => readFileSync(f, "utf8")).join("\n")).not.toContain("__faultLine");
  });
});
// DS-T2(f): the dev-only component sheet (route #/design) and its markers are absent from the production bundle.
describe("DS-T2 production bundle", () => {
  it("contains no DesignSheet code", () => {
    const text = files.filter((f) => f.endsWith(".js") || f.endsWith(".css")).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(text).not.toContain("design-sheet");
    expect(text).not.toContain("Design system component sheet");
    expect(text).not.toContain("#/design");
    expect(files.some((f) => /DesignSheet/i.test(f))).toBe(false);
  });
});
