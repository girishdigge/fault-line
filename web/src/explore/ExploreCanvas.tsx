// React Flow canvas for explorer graphs. Positions come from layout.ts and never change on selection or hover.
import { Background, BackgroundVariant, Controls, MarkerType, MiniMap, ReactFlow, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo } from "react";
import { edgeTypes, edgeWidth, type ConnectorFlowEdge, type RelFlowEdge } from "./canvas/edges";
import type { GroupItem } from "./canvas/groups";
import { contexts, nodeTypes, type EntityData, type EntityFlowNode, type GroupFlowNode } from "./canvas/nodes";
import type { ExploreEdge, ExploreNode } from "../../../shared/explore";
import { NODE_H, NODE_W, type Pos } from "./layout";
import { CATEGORY_STYLE, CONNECTOR_STYLE, edgeCategory, GRAPH_COLOR, NODE_STYLE } from "./visual";
export interface CanvasProps {
  nodes: ExploreNode[]; edges: ExploreEdge[]; positions: ReadonlyMap<string, Pos>;
  selectedNode: string | null; selectedEdge: string | null; hovered: string | null;
  pathNodes: Set<string>; pathEdges: Set<string>; more: Map<string, number>;
  /** Drawn groups with their presentation connectors. Never stored relationships. */
  groups?: readonly GroupItem[];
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
  const ctxs = useMemo(() => contexts(p.nodes, p.edges), [p.nodes, p.edges]);
  const nodes: EntityFlowNode[] = p.nodes.map((n) => ({
    id: n.key, type: "ent", position: p.positions.get(n.key) ?? { x: 0, y: 0 }, width: NODE_W, height: NODE_H, draggable: false, connectable: false, ariaLabel: `${NODE_STYLE[n.label].name}: ${n.title}`,
    data: { n, dim: focusSet ? !focusSet.keep.has(n.key) : false, selected: p.selectedNode === n.key, hover: p.hovered === n.key, onPath: p.pathNodes.has(n.key), more: p.more.get(n.key) ?? null, ctx: ctxs.get(n.key) },
  }));
  const groupNodes: GroupFlowNode[] = (p.groups ?? []).map((g) => ({
    id: g.key, type: "group", position: g.position, width: NODE_W, height: NODE_H, draggable: false, connectable: false, ariaLabel: `Group: ${g.bucket.count} ${g.bucket.signature.neighbour} not drawn`,
    data: { groupKey: g.key, bucket: g.bucket, loaded: g.loaded, dim: focusSet ? !focusSet.keep.has(g.parent) : false, selected: false, hover: false, onPath: false },
  }));
  const connectors: ConnectorFlowEdge[] = (p.groups ?? []).map((g) => ({
    id: g.connector.id, type: "connector", source: g.connector.source, target: g.connector.target, selectable: false, focusable: false,
    ...(g.connector.direction ? { markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color: CONNECTOR_STYLE.color } } : {}),
    data: { type: g.connector.type, count: g.connector.count, dim: focusSet ? !focusSet.keep.has(g.parent) : false, selected: false, onPath: false },
  }));
  const nodeTitle = new Map(p.nodes.map((n) => [n.key, n.title]));
  const edges: RelFlowEdge[] = p.edges.map((e) => {
    const cat = CATEGORY_STYLE[edgeCategory(e.type)];
    const sel = p.selectedEdge === e.key, onPath = p.pathEdges.has(e.key), lit = focusSet?.ek.has(e.key) ?? false;
    const dim = focusSet ? !lit && !sel : false;
    const color = sel ? GRAPH_COLOR.selected : onPath ? GRAPH_COLOR.path : cat.color;
    return {
      id: e.key, type: "rel", source: e.source, target: e.target,
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color },
      style: { stroke: color, strokeWidth: edgeWidth({ selected: sel, onPath, adjacent: lit }), strokeDasharray: cat.dash, opacity: dim ? 0.12 : 0.95 },
      data: { e, dim, selected: sel, onPath, adjacent: lit && !sel, edgeCount: p.edges.length, sourceTitle: nodeTitle.get(e.source) ?? e.source, targetTitle: nodeTitle.get(e.target) ?? e.target },
    };
  });
  return (
    <div className="h-full w-full" data-testid="x-canvas" aria-label="Interactive network graph">
      <ReactFlow
        nodes={[...nodes, ...groupNodes]} edges={[...edges, ...connectors]} nodeTypes={nodeTypes} edgeTypes={edgeTypes} minZoom={0.05} maxZoom={2.2} proOptions={{ hideAttribution: true }}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable onlyRenderVisibleElements={nodes.length + groupNodes.length > 120}
        onNodeClick={(_, n) => { if (n.type === "ent") p.onNode(n.id); }} onNodeDoubleClick={(_, n) => { if (n.type === "ent") p.onExpand(n.id); }} onEdgeClick={(_, e) => { if (e.type === "rel") p.onEdge(e.id); }} onPaneClick={p.onClear}
        onNodeMouseEnter={(_, n) => { if (n.type === "ent") p.onHover(n.id); }} onNodeMouseLeave={() => p.onHover(null)}
      >
        <Viewport fitToken={p.fitToken} centerToken={p.centerToken} positions={p.positions} />
        <Background variant={BackgroundVariant.Dots} gap={28} size={1} color={GRAPH_COLOR.dots} />
        <Controls showInteractive={false} position="bottom-left" />
        <MiniMap pannable zoomable position="bottom-right" nodeColor={(n) => (n.type === "ent" ? NODE_STYLE[(n.data as EntityData).n.label].color : CONNECTOR_STYLE.color)} maskColor={GRAPH_COLOR.minimapMask} style={{ background: GRAPH_COLOR.canvas, border: `1px solid ${GRAPH_COLOR.idle}` }} />
      </ReactFlow>
    </div>
  );
}
