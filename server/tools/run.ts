// validate -> runTemplate -> caps (requirements 3.2-3.4, 3.6). Raw Cypher is never accepted; values are bound as parameters.
import type { Params, Row } from "../relate/store.js";
import { runTemplate } from "../relate/store.js";
import { GRAPH_TOOL_NAMES, MAX_REGISTRY_ROWS, type GraphToolName, type ToolIssue, type ToolResult } from "../../shared/tools.js";
import { EMPTY_RESULT_NOTES, ZOD_SCHEMAS } from "./schemas.js";
import { TEMPLATES } from "./templates.js";
import { wrapToolResult } from "./wrap.js";

type Args = Record<string, unknown>;

/** Maps validated tool arguments to the template's parameter names (from s6r11-tools.mjs). */
const BINDERS: Record<GraphToolName, (a: Args) => Params> = {
  resolve_establishment: (a) => ({ duns: a["duns"], fei: a["fei"], addr: a["address_contains"], eid: a["event_id"] }) as Params,
  discover_site_dependencies: (a) => ({ duns: a["duns"], snap: a["snapshot"] }) as Params,
  inspect_product_declaration: (a) => ({ site: a["site_duns"], lab: a["labeler_duns"], ndc: a["product_ndc"], snap: a["snapshot"] }) as Params,
  compare_label_versions: (a) => ({ site: a["site_duns"] }) as Params,
  analyze_site_exclusion: (a) => ({ duns: a["duns"] }) as Params,
};

export type QueryExecutor = (templateId: string, params: Params, signal: AbortSignal) => Promise<Row[]>;

export function isGraphTool(name: string): name is GraphToolName {
  return (GRAPH_TOOL_NAMES as readonly string[]).includes(name);
}

/**
 * Validates `rawArgs` for `name` and, if valid, runs the fixed template.
 * Validation failures and unknown names return structured errors without touching the store.
 * A cancelled signal rejects (AbortError); other query failures become a QUERY_FAILED result.
 */
export async function runTool(name: string, rawArgs: unknown, signal: AbortSignal, exec: QueryExecutor = runTemplate): Promise<ToolResult> {
  if (!isGraphTool(name)) {
    return { ok: false, tool: name, error: { code: "UNKNOWN_TOOL", message: `tool is not in the allow-list: ${name}`, issues: [] } };
  }
  const parsed = ZOD_SCHEMAS[name].safeParse(rawArgs);
  if (!parsed.success) {
    const issues: ToolIssue[] = parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return { ok: false, tool: name, error: { code: "INVALID_ARGUMENTS", message: `invalid arguments for ${name}`, issues } };
  }
  const args = parsed.data as Args;
  let all: Row[];
  try {
    all = await exec(name, BINDERS[name](args), signal);
  } catch (e) {
    if (signal.aborted) throw e;
    return { ok: false, tool: name, error: { code: "QUERY_FAILED", message: (e as Error).message, issues: [] } };
  }
  return {
    ok: true,
    tool: name,
    args,
    rows: all.slice(0, MAX_REGISTRY_ROWS),
    totalRows: all.length,
    rowsCapped: all.length > MAX_REGISTRY_ROWS,
  };
}

/** Text for the model: wrapped rows for a success, or the structured error as data. */
export function modelTextFor(result: ToolResult): string {
  if (!result.ok) return JSON.stringify({ error: result.error });
  return wrapToolResult({ tool: result.tool, arguments: result.args }, result.rows, result.totalRows, EMPTY_RESULT_NOTES[result.tool]);
}

export { TEMPLATES };
