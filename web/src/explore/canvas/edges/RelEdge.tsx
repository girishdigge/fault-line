// Stored relationship edge (DS-R7.1–7.3): stored direction, closed arrowhead (markerEnd), category dash, label rule of labels.ts.
import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { memo, useState } from "react";
import type { ExploreEdge } from "../../../../../shared/explore";
import { edgeLabelVisible, relAriaLabel } from "./labels";
import { LabelChip, useZoom } from "./LabelChip";
export interface RelData extends Record<string, unknown> {
  e: ExploreEdge; selected: boolean; onPath: boolean; /** touches the selected or hovered node */ adjacent: boolean; edgeCount: number;
  /** titles for the accessible name */ sourceTitle?: string; targetTitle?: string;
}
export type RelFlowEdge = Edge<RelData, "rel">;
export const RelEdge = memo(function RelEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, data }: EdgeProps<RelFlowEdge>) {
  const [hovered, setHovered] = useState(false);
  const zoom = useZoom();
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  if (!data) return null;
  const show = edgeLabelVisible({ edgeCount: data.edgeCount, selected: data.selected, adjacent: data.adjacent, hovered, onPath: data.onPath, zoom });
  return (
    <g data-testid="x-edge" data-key={data.e.key} data-type={data.e.type} role="img" aria-label={relAriaLabel(data.e.type, data.sourceTitle ?? data.e.source, data.targetTitle ?? data.e.target)}
      onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
      <BaseEdge id={id} path={path} {...(markerEnd ? { markerEnd } : {})} {...(style ? { style } : {})} interactionWidth={16} />
      {show ? <LabelChip x={lx} y={ly} zoom={zoom} text={data.e.type} testid="x-edge-label" dataKey={data.e.key} selected={data.selected} lit={data.selected || data.adjacent} /> : null}
    </g>
  );
});
