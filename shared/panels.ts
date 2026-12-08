// Deterministic panel shapes (design §7, §9). Built by the backend from registry data; never model-authored.
import type { FactValue } from "./facts.js";
import type { GraphToolName } from "./tools.js";

/** One cell of a tool result. `element` is set only when `field` is an array. */
export interface Provenance {
  tool: GraphToolName;
  call: number;
  row: number;
  field: string;
  element: number | null;
}

/** e.g. `analyze_site_exclusion · call 1 · row 0 · members[3]`. */
export function formatProvenance(p: Provenance): string {
  const cell = p.element === null ? p.field : `${p.field}[${p.element}]`;
  return `${p.tool} · call ${p.call} · row ${p.row} · ${cell}`;
}

export type ExclusionState = "NO_OTHER_DECLARED_SITE" | "OTHER_DECLARED_SITE" | "MIXED_ACROSS_VERSIONS";
export type RegistrantClass = "NONE" | "SAME_AS_SITE_REGISTRANT" | "DIFFERENT_CURRENT_REGISTRANT" | "NO_CURRENT_REGISTRANT";

export interface SubjectPanel {
  establishment: {
    duns: string;
    fei: string | null;
    name: string | null;
    address: string | null;
    identityBasis: string | null;
    eventId: string | null;
    impactPeriod: string | null;
    closureAnnounced: string | null;
    snapshotCutoff: string | null;
  };
  /** Current registration, not ownership. */
  currentRegistrant: { name: string | null; duns: string | null } | null;
  provenance: { call: number; row: number };
}

export type PartyRole = "labeler" | "current_registrant";
export interface PartyPanel {
  duns: string;
  name: string | null;
  /** One organisation may hold both roles; each role is grounded separately. */
  roles: { role: PartyRole; provenance: Provenance[] }[];
  labelVersions: number | null;
  productNdcs: number | null;
}

export interface LabelVersionChild {
  setid: string;
  version: number | null;
  published: string | null;
  effective: string | null;
  labelerDuns: string | null;
  declarationId: string | null;
  provenance: { tool: GraphToolName; call: number; row: number };
}

export interface ProductRow {
  ndc: string;
  state: ExclusionState;
  registrantClass: RegistrantClass;
  /** Always `members[i]` of a product-grain row, never a `product_ndc` cell. */
  provenance: Provenance;
  /** Only from inspect_product_declaration rows; null renders as "name not loaded". */
  name: string | null;
  versions: LabelVersionChild[];
}

/** Products seen through inspect_product_declaration, de-duplicated (used when no product-grain rows exist). */
export interface InspectedProduct {
  ndc: string;
  name: string | null;
  versions: LabelVersionChild[];
}

export interface VersionRowAggregate {
  registrantClass: RegistrantClass;
  /** Product x as-of label version rows. Never a product count. */
  rows: number;
  distinctProducts: number;
  provenance: { tool: GraphToolName; call: number; row: number };
}

export interface VersionRowsPanel {
  aggregates: VersionRowAggregate[];
  totalRows: number;
  noAlternativeRows: number;
  noAlternativeDistinctProducts: number;
}

export interface ExclusionSummaryPanel {
  total: number;
  noOther: number;
  other: number;
  mixed: number;
  withAlternative: number;
  registrantSame: number;
  registrantDifferent: number;
  /** Product-grain rows only; `api manufacture` declarations are not counted. */
  basis: "manufacture";
}

export interface LabelVersionChangeRow {
  setid: string;
  asofVersion: number | null;
  asofPublished: string | null;
  currentVersion: number | null;
  currentPublished: string | null;
  currentLabelerDuns: string | null;
  currentStillDeclares: boolean;
  provenance: { tool: GraphToolName; call: number; row: number };
}

export interface LabelVersionChangesPanel {
  compared: number;
  noLongerDeclaring: number;
  rows: LabelVersionChangeRow[];
  note: "the data does not show why";
}

export const LIMITATION_KEYS = ["ownership", "capacity", "inventory", "upstream_supply", "lead_time", "clinical_alternative"] as const;
export type LimitationKey = (typeof LIMITATION_KEYS)[number];
export interface LimitationRow {
  key: LimitationKey;
  status: "UNKNOWN";
  evidenceNeeded: string;
}

export interface DeterministicPanels {
  /** null when no establishment was resolved: nothing declared-network is shown. */
  subject: SubjectPanel | null;
  subjectMessage: string | null;
  parties: PartyPanel[];
  products: ProductRow[];
  /** Duplicate NDCs dropped while building `products`. */
  duplicateProductsDropped: number;
  inspectedProducts: InspectedProduct[];
  versionRows: VersionRowsPanel | null;
  exclusionSummary: ExclusionSummaryPanel | null;
  labelVersionChanges: LabelVersionChangesPanel | null;
  facts: FactValue[];
  limitations: LimitationRow[];
}
