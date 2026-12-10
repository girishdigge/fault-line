// React Flow canvas for explorer graphs. Positions come from layout.ts and never change on selection or hover.
import { BaseEdge, Background, BackgroundVariant, Controls, EdgeLabelRenderer, getBezierPath, Handle, MarkerType, MiniMap, Position, ReactFlow, useReactFlow, type Edge, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { memo, useEffect, useMemo } from "react";
import type { ExploreEdge, ExploreNode } from "../../../shared/explore";
import { NODE_H, NODE_W, type Pos } from "./layout";
import { CATEGORY_STYLE, edgeCategory, GRAPH_COLOR, NODE_STYLE } from "./visual";
type ND = { n: ExploreNode; dim: boolean; selected: boolean; onPath: boolean; more: number | null };
type ED = { e: ExploreEdge; dim: boolean; selected: boolean; showLabel: boolean };
const hid = { opacity: 0, width: 4, height: 4, minWidth: 0, minHeight: 0, border: 0 };
const NodeCard = memo(function NodeCard({ data }: NodeProps<Node<ND, "ent">>) {
  const s = NODE_STYLE[data.n.label];
  const Icon = s.icon;
  // Border as longhands only (F-13): React warns when a shorthand (border) and an overlapping side (borderLeft) are both set.
  const w = data.selected ? 2 : 1;
  const c = data.selected ? GRAPH_COLOR.selected : data.onPath ? GRAPH_COLOR.path : GRAPH_COLOR.idle;
  return (
    <div
      data-testid="x-node" data-key={data.n.key} data-label={data.n.label} data-selected={data.selected} data-dim={data.dim}
      className="flex items-center gap-2 rounded-lg border px-2 text-left transition-opacity"
      style={{
        width: NODE_W, height: NODE_H, background: GRAPH_COLOR.card,
        borderTopStyle: "solid", borderRightStyle: "solid", borderBottomStyle: "solid", borderLeftStyle: "solid",
        borderTopWidth: w, borderRightWidth: w, borderBottomWidth: w, borderLeftWidth: 4,
        borderTopColor: c, borderRightColor: c, borderBottomColor: c, borderLeftColor: s.color,
        opacity: data.dim ? 0.28 : 1, boxShadow: data.selected ? `0 0 0 3px ${GRAPH_COLOR.selectedGlow}` : "none",
      }}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} style={hid} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={hid} />
      <Icon size={18} color={s.color} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[9px] font-semibold uppercase tracking-wider" style={{ color: s.color }}>{s.name}</span>
        <span className="block truncate text-[12px] font-medium leading-tight text-(--text-1)" title={data.n.title} data-stored-value>{data.n.title}</span>
        <span className="block truncate text-[10px] leading-tight text-(--text-3)" title={data.n.subtitle}>{data.n.subtitle}</span>
      </span>
      {data.more !== null && data.more > 0 ? <span title={`${data.more} more connected elements not shown`} className="shrink-0 rounded bg-(--caution-bg) px-1 text-[10px] font-semibold text-(--caution)">+{data.more}</span> : null}
    </div>
  );
});
const Rel = memo(function Rel({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, data }: EdgeProps<Edge<ED, "rel">>) {
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={path} {...(markerEnd ? { markerEnd } : {})} {...(style ? { style } : {})} interactionWidth={16} />
      {data?.showLabel ? (
        <EdgeLabelRenderer>
          <span data-testid="x-edge-label" data-key={data.e.key} className="nodrag nopan pointer-events-none absolute rounded border px-1 font-mono text-[10px] leading-tight" style={{ transform: `translate(-50%,-50%) translate(${lx}px,${ly}px)`, background: GRAPH_COLOR.canvas, borderColor: data.selected ? GRAPH_COLOR.selected : GRAPH_COLOR.idle, color: data.selected ? GRAPH_COLOR.selected : GRAPH_COLOR.edgeLabel, opacity: data.dim ? 0.3 : 1 }}>
            {data.e.type}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
});
const nodeTypes = { ent: NodeCard };
const edgeTypes = { rel: Rel };
export interface CanvasProps {
  nodes: ExploreNode[]; edges: ExploreEdge[]; positions: ReadonlyMap<string, Pos>;
  selectedNode: string | null; selectedEdge: string | null; hovered: string | null;
  pathNodes: Set<string>; pathEdges: Set<string>; more: Map<string, number>;
  fitToken: number; centerToken: { key: string; n: number } | null;
  onNode: (k: string) => void; onEdge: (k: string) => void; onClear: () => void; onHover: (k: string | null) => void; onExpand: (k: string) => void;
}
function Viewport({ fitToken, centerToken, positions }: Pick<CanvasProps, "fitToken" | "centerToken" | "positions">) {
  const rf = useReactFlow();
  useEffect(() => { void rf.fitView({ padding: 0.18, duration: 250, maxZoom: 1.1 }); }, [fitToken, rf]);
  useEffect(() => {
    if (!centerToken) return;
    const p = positions.get(centerToken.key);
    if (p) void rf.setCenter(p.x + NODE_W / 2, p.y + NODE_H / 2, { zoom: Math.max(rf.getZoom(), 0.9), duration: 250 });
  }, [centerToken, rf, positions]);
  return null;
}
export function ExploreCanvas(p: CanvasProps) {
  const focusSet = useMemo(() => {
    const active = p.selectedNode ?? p.hovered;
    if (!active && !p.selectedEdge) return null;
    const keep = new Set<string>();
    const ek = new Set<string>();
    for (const e of p.edges) {
      if (e.key === p.selectedEdge) { keep.add(e.source); keep.add(e.target); ek.add(e.key); }
      if (active && (e.source === active || e.target === active)) { keep.add(e.source); keep.add(e.target); ek.add(e.key); }
    }
    if (active) keep.add(active);
    return { keep, ek };
  }, [p.edges, p.selectedNode, p.selectedEdge, p.hovered]);
  const small = p.edges.length <= 30;
  const nodes: Node<ND, "ent">[] = p.nodes.map((n) => ({
    id: n.key, type: "ent", position: p.positions.get(n.key) ?? { x: 0, y: 0 }, width: NODE_W, height: NODE_H, draggable: false, connectable: false, ariaLabel: `${NODE_STYLE[n.label].name}: ${n.title}`,
    data: { n, dim: focusSet ? !focusSet.keep.has(n.key) : false, selected: p.selectedNode === n.key, onPath: p.pathNodes.has(n.key), more: p.more.get(n.key) ?? null },
  }));
  const edges: Edge<ED, "rel">[] = p.edges.map((e) => {
    const cat = CATEGORY_STYLE[edgeCategory(e.type)];
    const sel = p.selectedEdge === e.key, onPath = p.pathEdges.has(e.key), lit = focusSet?.ek.has(e.key) ?? false;
    const dim = focusSet ? !lit && !sel : false;
    const color = sel ? GRAPH_COLOR.selected : onPath ? GRAPH_COLOR.path : cat.color;
    return {
      id: e.key, type: "rel", source: e.source, target: e.target,
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color },
      style: { stroke: color, strokeWidth: sel ? 3 : onPath || lit ? 2.2 : 1.4, strokeDasharray: cat.dash, opacity: dim ? 0.12 : 0.95 },
      data: { e, dim, selected: sel, showLabel: small || sel || onPath || lit },
    };
  });
  return (
    <div className="h-full w-full" data-testid="x-canvas" aria-label="Interactive network graph">
      <ReactFlow
        nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} minZoom={0.05} maxZoom={2.2} proOptions={{ hideAttribution: true }}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable onlyRenderVisibleElements={nodes.length > 120}
        onNodeClick={(_, n) => p.onNode(n.id)} onNodeDoubleClick={(_, n) => p.onExpand(n.id)} onEdgeClick={(_, e) => p.onEdge(e.id)} onPaneClick={p.onClear}
        onNodeMouseEnter={(_, n) => p.onHover(n.id)} onNodeMouseLeave={() => p.onHover(null)}
      >
        <Viewport fitToken={p.fitToken} centerToken={p.centerToken} positions={p.positions} />
        <Background variant={BackgroundVariant.Dots} gap={28} size={1} color={GRAPH_COLOR.dots} />
        <Controls showInteractive={false} position="bottom-left" />
        <MiniMap pannable zoomable position="bottom-right" nodeColor={(n) => NODE_STYLE[(n.data as ND).n.label].color} maskColor={GRAPH_COLOR.minimapMask} style={{ background: GRAPH_COLOR.canvas, border: `1px solid ${GRAPH_COLOR.idle}` }} />
      </ReactFlow>
    </div>
  );
}
