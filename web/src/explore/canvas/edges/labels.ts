// Edge label visibility (DS-R7.3, DS-R2.2). Pure: no React, so tests can import it.
import { CARD_ZOOM } from "../lod.js";
/** Edge count at or below which every label is shown (DS-R7.3). */
export const LABEL_EDGE_LIMIT = 30;
export interface LabelFacts {
  /** Edges in the visible graph. */
  edgeCount: number;
  selected: boolean; adjacent: boolean; hovered: boolean; onPath: boolean; zoom: number;
}
/**
 * (d) A label shows when the graph has ≤ 30 edges, or the edge is selected, selection-adjacent, hovered or on the path.
 * (e) Below zoom 0.75 it is hidden unless the edge is selected, hovered or on the path.
 */
export function edgeLabelVisible(f: LabelFacts): boolean {
  if (f.selected || f.hovered || f.onPath) return true;
  if (f.zoom < CARD_ZOOM) return false;
  return f.edgeCount <= LABEL_EDGE_LIMIT || f.adjacent;
}
/** Stroke width by state (DS-D§5.3). */
export const edgeWidth = (s: { selected: boolean; onPath: boolean; adjacent: boolean }): number => (s.selected ? 3 : s.onPath || s.adjacent ? 2.2 : 1.4);
/** Accessible name of a stored relationship edge. */
export const relAriaLabel = (type: string, source: string, target: string): string => `${type} relationship from ${source} to ${target}`;
/** Accessible name of a connector (DS-R7.4). */
export const connectorAriaLabel = (type: string | null, count: number): string =>
  type === null ? `presentation connector: ${count} stored relationships of all types and directions, not a stored relationship` : `presentation connector: ${count} ${type} relationships not drawn, not stored relationships`;
/** Count label text, e.g. `AT ×165`. */
export const connectorText = (type: string | null, count: number): string => `${type ?? "relationships"} ×${count}`;
