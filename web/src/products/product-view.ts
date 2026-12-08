// Display helpers for the product table. No counting beyond what the rows themselves hold.
import type { ExclusionState, LabelVersionChild, ProductRow, RegistrantClass } from "../../../shared/panels";

export const STATE_LABEL: Record<ExclusionState, string> = {
  NO_OTHER_DECLARED_SITE: "No other declared site",
  OTHER_DECLARED_SITE: "Other declared site",
  MIXED_ACROSS_VERSIONS: "Mixed across versions",
};
export const CLASS_LABEL: Record<RegistrantClass, string> = {
  NONE: "None",
  SAME_AS_SITE_REGISTRANT: "Same current registrant",
  DIFFERENT_CURRENT_REGISTRANT: "Different current registrant",
  NO_CURRENT_REGISTRANT: "No current registrant",
};
export interface ProductFilter {
  state: ExclusionState | "ALL";
  registrantClass: RegistrantClass | "ALL";
}
export const NO_FILTER: ProductFilter = { state: "ALL", registrantClass: "ALL" };

export function filterProducts(rows: readonly ProductRow[], f: ProductFilter): ProductRow[] {
  return rows.filter((r) => (f.state === "ALL" || r.state === f.state) && (f.registrantClass === "ALL" || r.registrantClass === f.registrantClass));
}
/** `setid-prefix…@version`, e.g. `05dee566…@10`. */
export const versionLabel = (v: LabelVersionChild): string => `${v.setid.slice(0, 8)}…@${v.version ?? "?"}`;

/** Fixed-height window over `total` rows. */
export function windowRange(scrollTop: number, viewport: number, rowHeight: number, total: number, overscan: number): { start: number; end: number } {
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const end = Math.min(total, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);
  return { start, end };
}
