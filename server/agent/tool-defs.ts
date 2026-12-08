// Strict function tool definitions for the Responses API (design §6; requirements 4.1, 4.7).
// Graph tools reuse server/tools/schemas.ts; length keywords are removed (Zod validates them server-side).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { FINDING_JSON_SCHEMA } from "../../shared/finding-v2.js";
import { GRAPH_TOOL_NAMES } from "../../shared/tools.js";
import { TOOL_DEFINITIONS } from "../tools/schemas.js";

export interface FunctionToolDef {
  type: "function";
  name: string;
  description: string;
  strict: true;
  parameters: Record<string, unknown>;
}

/** Recursively drop minLength / maxLength. */
export function stripLengthKeywords(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripLengthKeywords);
  if (typeof node === "object" && node !== null) {
    return Object.fromEntries(
      Object.entries(node)
        .filter(([k]) => k !== "minLength" && k !== "maxLength")
        .map(([k, v]) => [k, stripLengthKeywords(v)]),
    );
  }
  return node;
}

export const SUBMIT_FINDING_DESCRIPTION =
  "Submit the final structured finding. Call exactly once, last. Cite tool-result cells, use fact_refs for counts, never list products.";

export const TOOL_DEFS: readonly FunctionToolDef[] = [
  ...GRAPH_TOOL_NAMES.map(
    (n): FunctionToolDef => ({
      type: "function",
      name: n,
      description: TOOL_DEFINITIONS[n].description,
      strict: true,
      parameters: stripLengthKeywords(TOOL_DEFINITIONS[n].parameters) as Record<string, unknown>,
    }),
  ),
  { type: "function", name: "submit_finding", description: SUBMIT_FINDING_DESCRIPTION, strict: true, parameters: FINDING_JSON_SCHEMA },
];

export const SYSTEM_PROMPT: string = readFileSync(new URL("./system-prompt.txt", import.meta.url), "utf8");

/** SHA-256 (hex) of the system prompt, for the health endpoint (T6.2). */
export function promptSha256(prompt: string = SYSTEM_PROMPT): string {
  return createHash("sha256").update(prompt, "utf8").digest("hex");
}
