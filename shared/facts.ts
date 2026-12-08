// FactKey: closed set of deterministic facts computed from registry rows (design §5, requirements 5.2, 7.2).
// A key is available only when the tool that produces it ran in the investigation (FACT_TOOL).
import type { GraphToolName } from "./tools.js";

/** Labelers whose counts are exposed as fact keys: Baxter Healthcare Corporation and Fenwal, Inc. */
export const LABELER_FACT_DUNS = ["005083209", "794519020"] as const;

export const FACT_KEYS = [
  "exclusion.product.total",
  "exclusion.product.no_other",
  "exclusion.product.other",
  "exclusion.product.mixed",
  "exclusion.product.with_alternative",
  "exclusion.version_rows.total",
  "exclusion.version_rows.no_alternative_rows",
  "exclusion.version_rows.no_alternative_distinct",
  "exclusion.registrant.same",
  "exclusion.registrant.different",
  "labelers.005083209.label_versions",
  "labelers.005083209.product_ndcs",
  "labelers.794519020.label_versions",
  "labelers.794519020.product_ndcs",
  "versions.compared",
  "versions.no_longer_declaring",
] as const;
export type FactKey = (typeof FACT_KEYS)[number];

export function isFactKey(v: unknown): v is FactKey {
  return typeof v === "string" && (FACT_KEYS as readonly string[]).includes(v);
}

/** The tool whose rows a fact is derived from. */
export function factTool(key: FactKey): GraphToolName {
  if (key.startsWith("exclusion.")) return "analyze_site_exclusion";
  if (key.startsWith("labelers.")) return "discover_site_dependencies";
  return "compare_label_versions";
}

export function labelerFactKey(duns: string, kind: "label_versions" | "product_ndcs"): FactKey | null {
  const k = `labelers.${duns}.${kind}`;
  return isFactKey(k) ? k : null;
}

export interface FactSource {
  call: number;
  row: number | null;
  field: string;
}
export interface FactValue {
  key: FactKey;
  value: number;
  /** Where the value comes from (tool rows it was derived from). */
  sources: FactSource[];
}
