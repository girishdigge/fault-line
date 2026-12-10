// Contracts for the interactive explorer (docs/product-excellence/api-contracts.md). Every value comes from the packaged store.
// Moved from shared/explore.ts (V2-D§4); shared/explore.ts re-exports this module for compatibility.
// The existing fixed-statement constant RELATIONSHIP_MEANING stays in shared/explore.ts (V2-D§13).
import type { Provenance } from "./provenance.js";
export type EntityLabel = "Establishment" | "Organization" | "Product" | "LabelVersion" | "SPLDocument" | "Declaration" | "Package" | "Ingredient" | "Shortage" | "Event";
export const ENTITY_LABELS: readonly EntityLabel[] = ["Establishment", "Organization", "Product", "LabelVersion", "SPLDocument", "Declaration", "Package", "Ingredient", "Shortage", "Event"];
export const RELATIONSHIP_TYPES = ["AFFECTED", "AT", "CONTAINS", "DECLARES", "FOR", "FOR_PACKAGE", "HAS_PACKAGE", "HAS_VERSION", "LABELED_BY", "LISTS", "NEXT_VERSION", "REGISTERED_BY"] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];
/** Relationship types a path may traverse. Ingredient, package and shortage links are excluded: they are not manufacturing-declaration evidence. */
export const PATH_RELATIONSHIP_TYPES: readonly RelationshipType[] = ["AT", "DECLARES", "FOR", "LABELED_BY", "HAS_VERSION", "NEXT_VERSION", "REGISTERED_BY", "LISTS", "AFFECTED"];
/** Error codes of `{ error: { code, message, issues? } }` (V2-R3.5). CANCELLED is logged only and never sent as a body. */
export const EXPLORE_ERROR_CODES = ["INVALID_REQUEST", "NOT_FOUND", "SAME_ENTITY", "QUERY_TIMEOUT", "QUERY_FAILED", "CANCELLED"] as const;
export type ExploreErrorCode = (typeof EXPLORE_ERROR_CODES)[number];
export interface ExploreIssue { path: string; message: string }
export interface ExploreErrorBody { error: { code: ExploreErrorCode; message: string; issues?: ExploreIssue[] } }
export interface ExploreNode {
  key: string; // "n<id>"
  label: EntityLabel;
  title: string;
  subtitle: string;
  properties: Record<string, unknown>;
}
export interface ExploreEdge {
  key: string; // "r<id>"
  type: RelationshipType;
  source: string; // stored start node key
  target: string; // stored end node key
  meaning: string;
  properties: Record<string, unknown>;
}
export interface DegreeEntry { type: RelationshipType; direction: "out" | "in"; count: number }
export interface QueryMeta { template: string; ms: number; store: "data/faultline.rl (read-only)" }
/** GET /api/explore/node/:id: the stored node, plus provenance. */
export type NodeResponse = ExploreNode & { provenance: Provenance };
/** Labels the global search covers (NX-R1.1). Declarations, ingredients and shortages are not searchable. */
export const SEARCHABLE_LABELS = ["Establishment", "Organization", "Product", "Package", "SPLDocument", "LabelVersion", "Event"] as const;
export type SearchableLabel = (typeof SEARCHABLE_LABELS)[number];
/** One bucket of a hit's stored relationships, counted over all stored label versions (NX-R1.3). */
export interface RelationshipPreview {
  type: RelationshipType;
  direction: "in" | "out";
  neighbour: EntityLabel;
  count: number;
  /** RELATIONSHIP_MEANING[type]. For REGISTERED_BY this is FS-05. */
  meaning: string;
  scope: "ALL_STORED_VERSIONS";
  /** ["FS-05", "FS-25"] when type = REGISTERED_BY, otherwise []. */
  statementIds: string[];
}
export type PreviewState =
  | {
    status: "ok";
    scope: "ALL_STORED_VERSIONS";
    total: number;
    /** Every (type, direction, neighbour) bucket of the hit: at most 6 under the stored schema. No top-N cut. */
    rows: RelationshipPreview[];
    includesRegistration: boolean;
  }
  /** No rows, no counts, no registration statements. Never implies registration data was retrieved. */
  | { status: "unavailable"; statementId: "FS-30" };
export type SearchMatchedOn = "DUNS" | "FEI" | "NDC" | "NDC prefix" | "package NDC" | "set ID" | "label-version ID" | "event ID" | "name" | "address";
export type DetectedIdentifier = "DUNS" | "FEI" | "NDC" | "PACKAGE_NDC" | "SET_ID" | "LVID" | "TEXT";
export interface SearchHit { node: ExploreNode; matchedOn: SearchMatchedOn; preview: PreviewState }
export interface SearchGroup {
  label: SearchableLabel;
  /** At most 8. */
  hits: SearchHit[];
  /** True when the sentinel row was present. Never a number (FS-29). */
  moreAvailable: boolean;
}
export interface SearchResponse { query: string; detected: DetectedIdentifier; groups: SearchGroup[]; provenance: Provenance }
export interface ExpandResponse {
  center: ExploreNode;
  nodes: ExploreNode[];
  edges: ExploreEdge[];
  degree: DegreeEntry[];
  totalMatching: number;
  offset: number;
  returned: number;
  truncated: boolean;
  meta: QueryMeta;
  provenance: Provenance;
}
export interface PathResponse {
  from: ExploreNode;
  to: ExploreNode;
  found: boolean;
  nodes: ExploreNode[];
  edges: ExploreEdge[];
  maxHops: number;
  allowedTypes: readonly RelationshipType[];
  note: string;
  meta: QueryMeta;
  provenance: Provenance;
}
export interface ConcentrationRow {
  establishment: ExploreNode;
  labelers: number;
  labelVersionRows: number;
  declarations: number;
  productNdcs: number;
  currentRegistrant: string | null;
}
export interface ConcentrationResponse {
  snapshot: "current";
  grains: Record<string, string>;
  rows: ConcentrationRow[];
  totalEstablishments: number;
  offset: number;
  truncated: boolean;
  caveats: string[];
  meta: QueryMeta;
  provenance: Provenance;
}
export interface SharedSiteLabeler { labeler: ExploreNode; labelVersionRows: number; productNdcs: number }
export interface SiteDetailResponse { establishment: ExploreNode; labelers: SharedSiteLabeler[]; totalLabelers: number; truncated: boolean; caveats: string[]; meta: QueryMeta; provenance: Provenance }
export interface TemporalDocumentRow { setid: string; versions: number; labeler: string | null; product: string | null; key: string }
export interface TemporalDocumentsResponse { documents: TemporalDocumentRow[]; offset: number; meta: QueryMeta; provenance: Provenance }
export interface TemporalVersion {
  key: string; version: number; published: string | null; effective: string | null; isCurrent: boolean; labeler: string | null;
  sites: { key: string; name: string; duns: string; productNdcs: number }[];
}
export interface TemporalResponse {
  setid: string; documentKey: string; versions: TemporalVersion[];
  changes: { appearedInLater: string[]; absentFromLater: string[]; unchanged: string[] };
  caveats: string[]; meta: QueryMeta; provenance: Provenance;
}
