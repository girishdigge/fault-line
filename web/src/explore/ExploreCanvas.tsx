// React Flow canvas for explorer graphs. Positions come from layout.ts and never change on selection or hover.
import { BaseEdge, Background, BackgroundVariant, Controls, EdgeLabelRenderer, getBezierPath, MarkerType, MiniMap, ReactFlow, useReactFlow, type Edge, type EdgeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { memo, useEffect, useMemo } from "react";
import { contexts, nodeTypes, type EntityData, type EntityFlowNode } from "./canvas/nodes";
import type { ExploreEdge, ExploreNode } from "../../../shared/explore";
import { NODE_H, NODE_W, type Pos } from "./layout";
import { CATEGORY_STYLE, edgeCategory, GRAPH_COLOR, NODE_STYLE } from "./visual";
type ED = { e: ExploreEdge; dim: boolean; selected: boolean; showLabel: boolean };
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
  const ctxs = useMemo(() => contexts(p.nodes, p.edges), [p.nodes, p.edges]);
  const nodes: EntityFlowNode[] = p.nodes.map((n) => ({
    id: n.key, type: "ent", position: p.positions.get(n.key) ?? { x: 0, y: 0 }, width: NODE_W, height: NODE_H, draggable: false, connectable: false, ariaLabel: `${NODE_STYLE[n.label].name}: ${n.title}`,
    data: { n, dim: focusSet ? !focusSet.keep.has(n.key) : false, selected: p.selectedNode === n.key, hover: p.hovered === n.key, onPath: p.pathNodes.has(n.key), more: p.more.get(n.key) ?? null, ctx: ctxs.get(n.key) },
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
        <MiniMap pannable zoomable position="bottom-right" nodeColor={(n) => NODE_STYLE[(n.data as EntityData).n.label].color} maskColor={GRAPH_COLOR.minimapMask} style={{ background: GRAPH_COLOR.canvas, border: `1px solid ${GRAPH_COLOR.idle}` }} />
      </ReactFlow>
    </div>
  );
}
