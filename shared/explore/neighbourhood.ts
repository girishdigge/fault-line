// Neighbourhood contracts (NX-D§2). Types only here; allocateFirstRing() is added by NX-T3.
import type { EntityLabel, ExploreEdge, ExploreNode, RelationshipType } from "./core.js";
import type { Provenance } from "./provenance.js";
/** Declaration operation value as stored (closed set of 10 in the store; kept as a string until NX-T3 pins the enum). */
export type Operation = string;
export type Facet =
  | { kind: "operation"; value: Operation }
  | { kind: "operation+labeler"; operation: Operation; labeler: string | null }
  | { kind: "current"; value: boolean };
export interface GroupSignature { type: RelationshipType; direction: "in" | "out"; neighbour: EntityLabel; facet: Facet | null }
export interface SummaryBucket { signature: GroupSignature; sigKey: string; title: string; count: number }
export interface FirstRing { inline: { bucket: string; nodes: ExploreNode[]; edges: ExploreEdge[] }[]; groups: SummaryBucket[]; deferred: SummaryBucket[]; slotsUsed: number }
export interface NeighbourhoodSummary { center: ExploreNode; totalRelationships: number; buckets: SummaryBucket[]; bucketsTruncated: boolean; firstRing: FirstRing; provenance: Provenance }
export interface GroupPage { group: string; nodes: ExploreNode[]; edges: ExploreEdge[]; total: number; offset: number; returned: number; truncated: boolean; provenance: Provenance }
