// React Flow canvas for explorer graphs. Positions come from layout.ts and never change on selection or hover.
// Selection and dimming follow DS-D§7: element objects are cached per id (canvas/focus.ts), a selection changes only the className of the
// focused elements and the `data` of the ones whose own state changed, and CSS (design/graph.css) dims the rest. A selection therefore
// re-renders the previously and newly selected node components, not the whole graph.
import { Background, BackgroundVariant, Controls, MarkerType, MiniMap, ReactFlow, useReactFlow, type Edge, type EdgeMarker, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { edgeTypes, edgeWidth, type ConnectorData, type ConnectorFlowEdge, type RelData, type RelFlowEdge } from "./canvas/edges";
import { edgeClass, ElementCache, focusOf, groupClass, nodeClass, sameList } from "./canvas/focus";
import type { GroupItem } from "./canvas/groups";
import { contexts, nodeTypes, type EntityData, type EntityFlowNode, type GroupData, type GroupFlowNode } from "./canvas/nodes";
import type { ExploreEdge, ExploreNode } from "../../../shared/explore";
import { NODE_H, NODE_W, type Pos } from "./layout";
import { CATEGORY_STYLE, CONNECTOR_STYLE, edgeCategory, GRAPH_COLOR, NODE_STYLE, type EdgeCategory } from "./visual";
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
const ORIGIN: Pos = { x: 0, y: 0 };
/**
 * Every node box is 208×58 at every level of detail (DS-D§5.2). A node object without `measured` is treated by React Flow as a new,
 * unmeasured node: its handle bounds are dropped, its edges unmount until the ResizeObserver measures it again, and a second commit
 * follows. Declaring the fixed size keeps the handle bounds when only the className or data of a node changes.
 */
const MEASURED = { width: NODE_W, height: NODE_H };
const PRO = { hideAttribution: true };
const MINIMAP_STYLE: CSSProperties = { background: GRAPH_COLOR.canvas, border: `1px solid ${GRAPH_COLOR.idle}` };
const minimapColor = (n: Node): string => (n.type === "ent" ? NODE_STYLE[(n.data as EntityData).n.label].color : CONNECTOR_STYLE.color);
/** Shared marker and stroke objects, one per visual state, so an unchanged edge keeps the same props. Opacity is CSS (graph.css). */
const markers = new Map<string, EdgeMarker>();
const marker = (color: string): EdgeMarker => {
  let m = markers.get(color);
  if (!m) { m = { type: MarkerType.ArrowClosed, width: 18, height: 18, color }; markers.set(color, m); }
  return m;
};
const strokes = new Map<string, CSSProperties>();
function stroke(cat: EdgeCategory, selected: boolean, onPath: boolean, lit: boolean): CSSProperties {
  const k = `${cat}|${selected}|${onPath}|${lit}`;
  let s = strokes.get(k);
  if (!s) {
    const c = CATEGORY_STYLE[cat];
    s = { stroke: selected ? GRAPH_COLOR.selected : onPath ? GRAPH_COLOR.path : c.color, strokeWidth: edgeWidth({ selected, onPath, adjacent: lit }), strokeDasharray: c.dash };
    strokes.set(k, s);
  }
  return s;
}
/** One cache per element kind. Data objects are cached apart from node and edge objects, so a className change keeps `data`. */
function useCaches() {
  return useMemo(() => ({
    entData: new ElementCache<EntityData>(), ent: new ElementCache<EntityFlowNode>(),
    groupData: new ElementCache<GroupData>(), group: new ElementCache<GroupFlowNode>(),
    relData: new ElementCache<RelData>(), rel: new ElementCache<RelFlowEdge>(),
    conData: new ElementCache<ConnectorData>(), con: new ElementCache<ConnectorFlowEdge>(),
    nodes: null as readonly Node[] | null, edges: null as readonly Edge[] | null,
  }), []);
}
export function ExploreCanvas(p: CanvasProps) {
  const c = useCaches();
  // Handlers read the latest props through a ref, so React Flow receives the same functions on every render.
  const live = useRef(p);
  useLayoutEffect(() => { live.current = p; });
  const on = useMemo(() => ({
    nodeClick: (_: unknown, n: Node) => { if (n.type === "ent") live.current.onNode(n.id); },
    nodeDoubleClick: (_: unknown, n: Node) => { if (n.type === "ent") live.current.onExpand(n.id); },
    edgeClick: (_: unknown, e: Edge) => { if (e.type === "rel") live.current.onEdge(e.id); },
    paneClick: () => live.current.onClear(),
    nodeEnter: (_: unknown, n: Node) => { if (n.type === "ent") live.current.onHover(n.id); },
    nodeLeave: () => live.current.onHover(null),
  }), []);
  const focus = focusOf(p.edges, { selectedNode: p.selectedNode, selectedEdge: p.selectedEdge, hovered: p.hovered });
  const ctxs = contexts(p.nodes, p.edges);
  const nodeTitle = new Map(p.nodes.map((n) => [n.key, n.title]));
  const nodes: Node[] = [];
  for (const n of p.nodes) {
    const selected = p.selectedNode === n.key, hover = p.hovered === n.key, onPath = p.pathNodes.has(n.key), more = p.more.get(n.key) ?? null, ctx = ctxs.get(n.key);
    const data = c.entData.get(n.key, [n, selected, hover, onPath, more, ctx?.labeler, ctx?.product, ctx?.labelRef, ctx?.versions], () => ({ n, selected, hover, onPath, more, ctx }));
    const pos = p.positions.get(n.key) ?? ORIGIN, cls = nodeClass(n.key, focus);
    nodes.push(c.ent.get(n.key, [data, pos.x, pos.y, cls], () => ({
      id: n.key, type: "ent", position: pos, width: NODE_W, height: NODE_H, measured: MEASURED, draggable: false, connectable: false, ariaLabel: `${NODE_STYLE[n.label].name}: ${n.title}`, data, ...(cls ? { className: cls } : {}),
    })));
  }
  const edges: Edge[] = [];
  for (const g of p.groups ?? []) {
    const data = c.groupData.get(g.key, [g.bucket, g.loaded], () => ({ groupKey: g.key, bucket: g.bucket, loaded: g.loaded, selected: false, hover: false, onPath: false }));
    const cls = groupClass(g.parent, focus);
    nodes.push(c.group.get(g.key, [data, g.position.x, g.position.y, cls], () => ({
      id: g.key, type: "group", position: g.position, width: NODE_W, height: NODE_H, measured: MEASURED, draggable: false, connectable: false, ariaLabel: `Group: ${g.bucket.count} ${g.bucket.signature.neighbour} not drawn`, data, ...(cls ? { className: cls } : {}),
    })));
    const k = g.connector, lit = cls !== undefined;
    const cdata = c.conData.get(k.id, [k.type, k.count, lit], () => ({ type: k.type, count: k.count, lit, selected: false, onPath: false }));
    edges.push(c.con.get(k.id, [cdata, k.source, k.target, k.direction], () => ({
      id: k.id, type: "connector", source: k.source, target: k.target, selectable: false, focusable: false, data: cdata,
      ...(k.direction ? { markerEnd: marker(CONNECTOR_STYLE.color) } : {}), ...(lit ? { className: "lit" } : {}),
    })));
  }
  const rels: Edge[] = [];
  for (const e of p.edges) {
    const cat = edgeCategory(e.type);
    const sel = p.selectedEdge === e.key, onPath = p.pathEdges.has(e.key), cls = edgeClass(e.key, focus), lit = cls !== undefined;
    const sourceTitle = nodeTitle.get(e.source) ?? e.source, targetTitle = nodeTitle.get(e.target) ?? e.target, edgeCount = p.edges.length;
    const data = c.relData.get(e.key, [e, sel, onPath, lit, edgeCount, sourceTitle, targetTitle], () => ({ e, selected: sel, onPath, adjacent: lit && !sel, edgeCount, sourceTitle, targetTitle }));
    const style = stroke(cat, sel, onPath, lit), markerEnd = marker(style.stroke as string);
    rels.push(c.rel.get(e.key, [data, style, markerEnd, cls], () => ({ id: e.key, type: "rel", source: e.source, target: e.target, markerEnd, style, data, ...(cls ? { className: cls } : {}) })));
  }
  for (const cache of [c.entData, c.ent, c.groupData, c.group, c.relData, c.rel, c.conData, c.con]) cache.sweep();
  // Stored relationships first, then connectors, as before. An unchanged list keeps its identity.
  const allNodes = c.nodes = sameList(c.nodes, nodes);
  const allEdges = c.edges = sameList(c.edges, [...rels, ...edges]);
  return (
    <div className={`fl-graph h-full w-full${focus ? " graph-focus" : ""}`} data-testid="x-canvas" aria-label="Interactive network graph">
      <ReactFlow
        nodes={allNodes as Node[]} edges={allEdges as Edge[]} nodeTypes={nodeTypes} edgeTypes={edgeTypes} minZoom={0.05} maxZoom={2.2} proOptions={PRO}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable onlyRenderVisibleElements={allNodes.length > 120}
        onNodeClick={on.nodeClick} onNodeDoubleClick={on.nodeDoubleClick} onEdgeClick={on.edgeClick} onPaneClick={on.paneClick}
        onNodeMouseEnter={on.nodeEnter} onNodeMouseLeave={on.nodeLeave}
      >
        <Viewport fitToken={p.fitToken} centerToken={p.centerToken} positions={p.positions} />
        <Background variant={BackgroundVariant.Dots} gap={28} size={1} color={GRAPH_COLOR.dots} />
        <Controls showInteractive={false} position="bottom-left" />
        <MiniMap pannable zoomable position="bottom-right" nodeColor={minimapColor} maskColor={GRAPH_COLOR.minimapMask} style={MINIMAP_STYLE} />
      </ReactFlow>
    </div>
  );
}
