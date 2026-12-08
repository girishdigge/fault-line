// TL-05 and requirement 8.1 limit enforcement for FindingV2 (T4.2).
import { describe, expect, it } from "vitest";
import { promptSha256, SYSTEM_PROMPT, TOOL_DEFS } from "../../server/agent/tool-defs.js";
import { FACT_KEYS } from "../../shared/facts.js";
import { FINDING_JSON_SCHEMA, FindingV2, LIMITATION_KEYS } from "../../shared/finding-v2.js";

const ALLOWED = new Set(["type", "enum", "anyOf", "pattern", "maxItems", "$defs", "$ref", "required", "properties", "items", "additionalProperties", "description"]);

function walk(node: unknown, depth: number, state: { maxDepth: number; objects: number }): void {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, depth, state));
  if (typeof node !== "object" || node === null) return;
  const o = node as Record<string, unknown>;
  state.maxDepth = Math.max(state.maxDepth, depth);
  if (o.type === "object") {
    state.objects++;
    expect(o.additionalProperties, "object must be closed").toBe(false);
  }
  if (Array.isArray(o.enum)) expect(o.enum.length).toBeLessThanOrEqual(1000);
  for (const [k, v] of Object.entries(o)) {
    if (k === "properties") {
      for (const p of Object.values(v as object)) walk(p, depth + 1, state);
      continue;
    }
    expect(ALLOWED.has(k), `keyword ${k}`).toBe(true);
    if (k === "$defs") for (const d of Object.values(v as object)) walk(d, depth + 1, state);
    else if (k === "items" || k === "anyOf") walk(v, depth + 1, state);
  }
}

describe("TL-05 generated schema", () => {
  it("uses only strict keywords, closed objects, nesting <= 10, enums <= 1000", () => {
    for (const schema of [FINDING_JSON_SCHEMA, ...TOOL_DEFS.map((t) => t.parameters)]) {
      const s = { maxDepth: 0, objects: 0 };
      walk(schema, 1, s);
      expect(s.maxDepth).toBeLessThanOrEqual(10);
      expect(s.objects).toBeGreaterThan(0);
    }
    const text = JSON.stringify(FINDING_JSON_SCHEMA) + JSON.stringify(TOOL_DEFS);
    expect(text).not.toMatch(/minLength|maxLength/);
  });
  it("enumerates exactly the FactKey values and defines six strict tools", () => {
    const props = (FINDING_JSON_SCHEMA.properties as Record<string, { items: { enum: string[] } }>);
    expect(props.fact_refs?.items.enum).toEqual([...FACT_KEYS]);
    expect(TOOL_DEFS.map((t) => t.name)).toHaveLength(6);
    expect(TOOL_DEFS.every((t) => t.strict)).toBe(true);
    expect(TOOL_DEFS.at(-1)?.name).toBe("submit_finding");
  });
});

const cite = { call: 1, row: 0, field: "product_ndc", element: null };
const lim = { status: "UNKNOWN", evidence_needed: "x" };
const ans = { status: "UNKNOWN", reason: "r" };
const valid = () => ({
  headline: "h",
  summary: "s",
  answer_scope: "MIXED",
  answerability: { declared_network: { status: "ANSWERABLE", reason: "r" }, operational_availability: ans, operational_substitution: ans },
  claims: [{ text: "t", kind: "fact", evidence_status: "DECLARED", citations: [cite] }],
  highlights: [{ ndc: "0338-0049", citation: cite }],
  fact_refs: ["exclusion.product.total"],
  limitations: Object.fromEntries(LIMITATION_KEYS.map((k) => [k, lim])),
  caveats: ["c"],
});

describe("FindingV2 Zod limits (requirement 8.1)", () => {
  it("accepts a valid finding", () => {
    expect(FindingV2.safeParse(valid()).success).toBe(true);
  });
  const claim = { text: "t", kind: "fact", evidence_status: "DECLARED", citations: [cite] };
  const hl = { ndc: "0338-0049", citation: cite };
  const rep = <T,>(x: T, n: number): T[] => Array.from({ length: n }, () => x);
  const bad: [string, Record<string, unknown>][] = [
    ["headline 161", { headline: "a".repeat(161) }],
    ["summary 901", { summary: "a".repeat(901) }],
    ["9 claims", { claims: rep(claim, 9) }],
    ["claim text 301", { claims: [{ ...claim, text: "a".repeat(301) }] }],
    ["5 citations", { claims: [{ ...claim, citations: rep(cite, 5) }] }],
    ["5 caveats", { caveats: rep("c", 5) }],
    ["caveat 201", { caveats: ["a".repeat(201)] }],
    ["9 fact_refs", { fact_refs: rep("versions.compared", 9) }],
    ["unknown fact key", { fact_refs: ["nope"] }],
    ["package NDC", { highlights: [{ ...hl, ndc: "0338-0049-03" }] }],
    ["11 highlights", { highlights: rep(hl, 11) }],
  ];
  it.each(bad)("rejects %s", (_n, patch) => {
    expect(FindingV2.safeParse({ ...valid(), ...patch }).success).toBe(false);
  });
  it("accepts the boundary values", () => {
    const f = valid();
    f.headline = "a".repeat(160);
    f.summary = "a".repeat(900);
    f.caveats = Array.from({ length: 4 }, () => "a".repeat(200));
    expect(FindingV2.safeParse(f).success).toBe(true);
  });
  it("rejects a limitation that is not UNKNOWN", () => {
    const f = valid() as { limitations: Record<string, unknown> };
    f.limitations.capacity = { status: "KNOWN", evidence_needed: "x" };
    expect(FindingV2.safeParse(f).success).toBe(false);
  });
});

describe("system prompt", () => {
  it("uses the frozen vocabulary and has a stable sha256", () => {
    expect(SYSTEM_PROMPT).not.toMatch(/simulate|cross-company/i);
    expect(promptSha256()).toMatch(/^[0-9a-f]{64}$/);
  });
});
