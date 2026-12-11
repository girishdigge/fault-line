// Shared outer box of every node: the same 208×58 at every LOD, with border widths that do not change either.
import { Handle, Position, useViewportStore } from "@xyflow/react";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { NODE_H, NODE_W } from "../../layout";
import { GRAPH_COLOR } from "../../visual";
import { EMPHASIS_LABEL_PX, lodOf, type Lod } from "../lod";
const hid = { opacity: 0, width: 4, height: 4, minWidth: 0, minHeight: 0, border: 0 };
/** A node subscribes to the level only. The selector returns a string, so the node re-renders when the level changes, not per zoom step (DS-R6.4). */
export const useLod = (): Lod => useViewportStore((st) => lodOf(st.transform[2]));
declare global { interface Window { __flRenders?: Record<string, number> } }
/** Dev-only render counter (DS-T5 (d), DS-T7 (a)): counts commits per node id in window.__flRenders. Production builds drop it. */
export function useRenderCount(id: string): void {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const r = (window.__flRenders ??= {});
    r[id] = (r[id] ?? 0) + 1;
  });
}
/** Dimming is not a prop: it is CSS on the React Flow wrapper (design/graph.css, DS-D§7), so a selection does not re-render dimmed nodes. */
export interface FrameProps {
  lod: Lod; id: string; testid: string; color: string; dashed?: boolean;
  selected: boolean; hover: boolean; onPath: boolean;
  /** Extra data-* attributes. */
  attrs?: Record<string, string | boolean>;
  /** Text of the always-readable label shown at the dot level for selected, hovered or path nodes. */
  label: string;
  children: ReactNode;
}
/** Readable label for a dot (DS-R6.2): a sibling above the box, counter-scaled so it stays at EMPHASIS_LABEL_PX on screen. */
function ZoomLabel({ text }: { text: string }) {
  const zoom = useViewportStore((st) => st.transform[2]);
  return (
    <span aria-hidden data-testid="x-node-label" className="pointer-events-none absolute left-1/2 whitespace-nowrap rounded border px-1 font-medium"
      style={{ bottom: "100%", marginBottom: 4 / zoom, fontSize: EMPHASIS_LABEL_PX, transform: `translateX(-50%) scale(${1 / zoom})`, transformOrigin: "bottom center", background: GRAPH_COLOR.canvas, borderColor: GRAPH_COLOR.idle, color: "var(--text-1)" }}>
      {text}
    </span>
  );
}
export function Frame(p: FrameProps) {
  const border = p.selected ? GRAPH_COLOR.selected : p.onPath ? GRAPH_COLOR.path : GRAPH_COLOR.idle;
  const w = p.selected ? 3 : p.onPath ? 2 : 1;
  const style: CSSProperties = {
    width: NODE_W, height: NODE_H, boxSizing: "border-box", background: GRAPH_COLOR.card, position: "relative",
    // Longhands only (F-13). A group is dashed on every side and has no solid accent stripe (DS-R5.4); entities have a 4 px accent stripe.
    borderTopStyle: p.dashed ? "dashed" : "solid", borderRightStyle: p.dashed ? "dashed" : "solid", borderBottomStyle: p.dashed ? "dashed" : "solid", borderLeftStyle: p.dashed ? "dashed" : "solid",
    borderTopWidth: w, borderRightWidth: w, borderBottomWidth: w, borderLeftWidth: p.dashed ? w : 4,
    borderTopColor: border, borderRightColor: border, borderBottomColor: border, borderLeftColor: p.dashed ? border : p.color,
    boxShadow: p.selected ? `0 0 0 3px ${GRAPH_COLOR.selectedGlow}` : p.hover ? `0 0 0 2px ${GRAPH_COLOR.idle}` : "none",
  };
  return (
    <div data-testid={p.testid} data-lod={p.lod} data-selected={p.selected} {...p.attrs}
      className="flex items-center gap-2 rounded-lg px-2 text-left" style={style}>
      <Handle type="target" position={Position.Left} isConnectable={false} style={hid} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={hid} />
      {p.children}
      {p.lod === "dot" && (p.selected || p.hover || p.onPath) ? <ZoomLabel text={p.label} /> : null}
    </div>
  );
}
