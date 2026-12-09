// T10.3 DOC-01, DOC-02: repository documentation states the model override, the reservation-vs-invoice wording and the
// optional read-only MCP command, and carries no absolute machine paths. Requirements 2.5, 9.1, 13.2.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (p: string): string => readFileSync(`${root}${p}`, "utf8");
const docs = readdirSync(`${root}docs`).filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`);
const MCP = "relate serve --mcp stdio --read-only --database data/faultline.rl";

describe("DOC-01 README", () => {
  const readme = read("README.md");
  it("states the ADR-014 override and that Luna did not qualify under ADR-005", () => {
    expect(readme).toMatch(/ADR-014/);
    expect(readme).toMatch(/Luna did not qualify under ADR-005/);
    expect(readme).toMatch(/human override/i);
  });
  it("says the ceiling is a reservation limit, not an invoice cap", () => {
    expect(readme).toMatch(/not an invoice cap/);
    expect(readme).toMatch(/reservation/i);
    expect(readme).toContain("0.418816");
  });
});

describe("DOC-02 docs", () => {
  it("has the required documents", () => {
    for (const f of ["architecture", "evidence-model", "provenance", "limitations", "review-checklist"]) {
      expect(existsSync(`${root}docs/${f}.md`), f).toBe(true);
    }
  });
  it("describes the optional read-only MCP command and ships the example config", () => {
    expect(read("README.md")).toContain(MCP);
    expect(read("docs/architecture.md")).toContain(MCP);
    const cfg = JSON.parse(read(".kiro/settings/mcp.json.example")) as { mcpServers: Record<string, { command: string; args: string[] }> };
    const servers = Object.values(cfg.mcpServers);
    expect(servers).toHaveLength(1);
    expect(`${servers[0]?.command} ${servers[0]?.args.join(" ")}`).toBe(MCP);
  });
  it("contains no absolute machine paths", () => {
    const abs = /(?:^|[\s`("'=])(?:\/(?:home|Users|root|mnt|var|opt|tmp)\/|[A-Za-z]:\\)/m;
    for (const f of ["README.md", ".kiro/settings/mcp.json.example", ...docs]) expect(read(f), f).not.toMatch(abs);
  });
  it("limitations repeats the ADR-014 disclosure", () => {
    expect(read("docs/limitations.md")).toMatch(/did not qualify under ADR-005/);
  });
});

describe("E2E script hygiene", () => {
  it("test:e2e fails on an empty suite and no scratch spec remains", () => {
    const scripts = (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts;
    expect(scripts["test:e2e"]).toBe("playwright test");
    expect(scripts["test:e2e"]).not.toMatch(/pass-with-no-tests/);
    expect(existsSync(`${root}tests/e2e/zz.spec.ts`)).toBe(false);
  });
});
describe("README judge quickstart (S7-02)", () => {
  const readme = read("README.md");
  const lines = readme.split("\n");
  const at = (re: RegExp): number => lines.findIndex((l) => re.test(l));
  it("lists clone, npm ci, npm run build and npm start, in that order", () => {
    const order = [/^git clone https:\/\/github\.com\/girishdigge\/fault-line\.git$/, /^npm ci$/, /^npm run build$/, /^npm start$/].map(at);
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it("does not track generated web/dist output", () => {
    expect(readFileSync(`${root}.gitignore`, "utf8")).toMatch(/^dist\/$/m);
  });
  it("states the store hash, the Relate version and the four product-grain counts", () => {
    expect(readme).toContain("cc2b8fb9f42215d60639079a91c105d602d27ece9d3fe3b24e957c84bfd11d0c");
    expect(readme).toContain("1.5.0");
    for (const t of ["92", "95", "35", "56", "57", "NO_OTHER_DECLARED_SITE", "OTHER_DECLARED_SITE", "MIXED_ACROSS_VERSIONS"]) expect(readme, t).toContain(t);
  });
  it("links the AI disclosure and says AI mode is not live-validated", () => {
    expect(readme).toContain("docs/submission/ai-tools-disclosure.md");
    expect(readme).toMatch(/not been validated live/);
  });
  it("documents the optional AI setup: provider, model, key variable, .env creation and how it is loaded", () => {
    for (const t of ["OpenAI", "gpt-6-luna", "OPENAI_API_KEY", "cp .env.example .env", "--env-file=.env", "`npm start` alone does not read `.env`"]) expect(readme, t).toContain(t);
  });
  it("says AI available means only that a key was detected, and that ChatGPT did not edit the repository", () => {
    expect(readme).toMatch(/does not prove the key is valid/);
    expect(readme).toMatch(/ChatGPT did not run commands in the development environment or edit the repository directly/);
  });
  it("makes no unqualified capacity, availability or ownership claim", () => {
    expect(readme).toMatch(/does not know capacity, inventory, availability, ownership or clinical substitutability/);
  });
});
