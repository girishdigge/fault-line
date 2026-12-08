// Tool names, caps and result types shared by server and web (design §4, requirements 3.1, 3.4).

/** The five graph tools executed against the store. */
export const GRAPH_TOOL_NAMES = [
  "resolve_establishment",
  "discover_site_dependencies",
  "inspect_product_declaration",
  "compare_label_versions",
  "analyze_site_exclusion",
] as const;
export type GraphToolName = (typeof GRAPH_TOOL_NAMES)[number];

/** All six tools the model may call (the sixth is the terminal finding submission). */
export const MODEL_TOOL_NAMES = [...GRAPH_TOOL_NAMES, "submit_finding"] as const;
export type ModelToolName = (typeof MODEL_TOOL_NAMES)[number];

/** Rows kept for the registry and the UI. */
export const MAX_REGISTRY_ROWS = 200;
/** Limits for the text sent back to the model. */
export const MAX_MODEL_TEXT_CHARS = 3000;
export const MAX_MODEL_TEXT_BYTES = 7000;

export type ToolErrorCode = "UNKNOWN_TOOL" | "INVALID_ARGUMENTS" | "QUERY_FAILED" | "TOOL_BUDGET_EXHAUSTED";

export interface ToolIssue {
  path: string;
  message: string;
}

export interface ToolError {
  code: ToolErrorCode;
  message: string;
  issues: ToolIssue[];
}

export type ToolRow = Record<string, unknown>;

export interface ToolSuccess {
  ok: true;
  tool: GraphToolName;
  args: Record<string, unknown>;
  /** At most MAX_REGISTRY_ROWS rows. */
  rows: ToolRow[];
  /** Row count returned by the query, before the registry cap. */
  totalRows: number;
  /** True when rows were cut at MAX_REGISTRY_ROWS. */
  rowsCapped: boolean;
}

export interface ToolFailure {
  ok: false;
  tool: string;
  error: ToolError;
}

export type ToolResult = ToolSuccess | ToolFailure;
