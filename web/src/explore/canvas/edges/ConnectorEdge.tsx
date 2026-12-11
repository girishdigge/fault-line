// Presentation connector (DS-R7.4): joins a group node to its parent. Distinct double-dash pattern and a count label such as `AT ×165`.
// It is not a stored relationship: it has no relationship key, and nothing counts, lists or exports it as one.
import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { memo, useState } from "react";
import { CONNECTOR_STYLE } from "../../visual";
import { connectorAriaLabel, connectorText } from "./labels";
import { LabelChip, useZoom } from "./LabelChip";
import { CARD_ZOOM } from "../lod";
/**
 * `type` is null for a mixed group: a count of stored relationships of several types and directions.
 * `lit`: the parent is in the focused neighbourhood. Dimming itself is CSS (design/graph.css).
 */
export interface ConnectorData extends Record<string, unknown> { type: string | null; count: number; lit: boolean; selected: boolean; onPath: boolean }
const STROKE = { stroke: CONNECTOR_STYLE.color, strokeWidth: 1.6, strokeDasharray: CONNECTOR_STYLE.dash };
export type ConnectorFlowEdge = Edge<ConnectorData, "connector">;
export const ConnectorEdge = memo(function ConnectorEdge({ id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }: EdgeProps<ConnectorFlowEdge>) {
  const [hovered, setHovered] = useState(false);
  const zoom = useZoom();
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  if (!data) return null;
  const show = zoom >= CARD_ZOOM || hovered || data.selected || data.onPath;
  return (
    <g data-testid="x-connector" data-type={data.type ?? "mixed"} data-count={data.count} data-source={source} data-target={target} role="img" aria-label={connectorAriaLabel(data.type, data.count)}
      onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
      <BaseEdge id={id} path={path} {...(markerEnd ? { markerEnd } : {})} style={STROKE} interactionWidth={16} />
      {show ? <LabelChip x={lx} y={ly} zoom={zoom} text={connectorText(data.type, data.count)} testid="x-connector-label" dataKey={id} selected={data.selected} lit={data.lit} /> : null}
    </g>
  );
});
