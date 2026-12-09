// Contracts for the interactive explorer (docs/product-excellence/api-contracts.md). Every value comes from the packaged store.
export type EntityLabel = "Establishment" | "Organization" | "Product" | "LabelVersion" | "SPLDocument" | "Declaration" | "Package" | "Ingredient" | "Shortage" | "Event";
export const ENTITY_LABELS: readonly EntityLabel[] = ["Establishment", "Organization", "Product", "LabelVersion", "SPLDocument", "Declaration", "Package", "Ingredient", "Shortage", "Event"];
export const RELATIONSHIP_TYPES = ["AFFECTED", "AT", "CONTAINS", "DECLARES", "FOR", "FOR_PACKAGE", "HAS_PACKAGE", "HAS_VERSION", "LABELED_BY", "LISTS", "NEXT_VERSION", "REGISTERED_BY"] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];
/** Relationship types a path may traverse. Ingredient, package and shortage links are excluded: they are not manufacturing-declaration evidence. */
export const PATH_RELATIONSHIP_TYPES: readonly RelationshipType[] = ["AT", "DECLARES", "FOR", "LABELED_BY", "HAS_VERSION", "NEXT_VERSION", "REGISTERED_BY", "LISTS", "AFFECTED"];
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
export interface SearchHit { node: ExploreNode; matchedOn: string }
export interface SearchResponse { query: string; hits: SearchHit[]; truncated: boolean; limitPerType: number; meta: QueryMeta }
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
}
export interface SharedSiteLabeler { labeler: ExploreNode; labelVersionRows: number; productNdcs: number }
export interface SiteDetailResponse { establishment: ExploreNode; labelers: SharedSiteLabeler[]; totalLabelers: number; truncated: boolean; caveats: string[]; meta: QueryMeta }
export interface TemporalDocumentRow { setid: string; versions: number; labeler: string | null; product: string | null; key: string }
export interface TemporalVersion {
  key: string; version: number; published: string | null; effective: string | null; isCurrent: boolean; labeler: string | null;
  sites: { key: string; name: string; duns: string; productNdcs: number }[];
}
export interface TemporalResponse {
  setid: string; documentKey: string; versions: TemporalVersion[];
  changes: { appearedInLater: string[]; absentFromLater: string[]; unchanged: string[] };
  caveats: string[]; meta: QueryMeta;
}
export const RELATIONSHIP_MEANING: Record<RelationshipType, string> = {
  AFFECTED: "A dated event record lists this establishment as affected. It does not state a cause.",
  AT: "A manufacturing-or-other declaration names this establishment as the location. A declaration is not proof of active production.",
  CONTAINS: "A product lists this ingredient in its label data.",
  DECLARES: "A label version contains this declaration. The declaration is source text, not verified activity.",
  FOR: "A declaration is associated with this product NDC.",
  FOR_PACKAGE: "A shortage record references this package NDC. It does not state a cause or a site.",
  HAS_PACKAGE: "A product has this package NDC.",
  HAS_VERSION: "A label document (set ID) has this published version.",
  LABELED_BY: "A label version names this organization as labeler.",
  LISTS: "A label version lists this product.",
  NEXT_VERSION: "This label version is followed by the next stored version of the same set ID.",
  REGISTERED_BY: "The establishment's current registration names this organization. This is current registration, not ownership.",
};
