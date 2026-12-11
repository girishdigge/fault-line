// Edge label chip shared by RelEdge and ConnectorEdge. It sits in the viewport layer, so it is scaled by 1/zoom to keep a fixed screen size (DS-R2.2).
// Dimming is CSS (design/graph.css): inside a focused canvas a chip without data-lit is faded, so a selection does not re-render every label.
import { EdgeLabelRenderer, useViewportStore } from "@xyflow/react";
import { GRAPH_COLOR } from "../../visual";
/** Current zoom. An edge re-renders per zoom step, which is acceptable: its path does not depend on zoom. */
export const useZoom = (): number => useViewportStore((st) => st.transform[2]);
export function LabelChip({ x, y, zoom, text, testid, dataKey, selected, lit, mono = true }: { x: number; y: number; zoom: number; text: string; testid: string; dataKey: string; selected: boolean; /** touches the focused node, or is the selected edge */ lit: boolean; mono?: boolean }) {
  return (
    <EdgeLabelRenderer>
      <span data-testid={testid} data-key={dataKey} data-lit={lit ? "true" : undefined} className={`fl-edge-label nodrag nopan pointer-events-none absolute whitespace-nowrap rounded border px-1 text-[10px] leading-tight ${mono ? "font-mono" : ""}`}
        style={{ transform: `translate(-50%,-50%) translate(${x}px,${y}px) scale(${1 / zoom})`, background: GRAPH_COLOR.canvas, borderColor: selected ? GRAPH_COLOR.selected : GRAPH_COLOR.idle, color: selected ? GRAPH_COLOR.selected : GRAPH_COLOR.edgeLabel }}>
        {text}
      </span>
    </EdgeLabelRenderer>
  );
}
