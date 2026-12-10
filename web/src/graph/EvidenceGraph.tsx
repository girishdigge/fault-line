// Evidence graph (requirements 10.1-10.4; U-18..U-23). React Flow over registry elements only, in stored direction:
// every arrow runs from startElementId to endElementId. Layered left to right with direction-aware handles.
import { BaseEdge, Controls, EdgeLabelRenderer, getBezierPath, Handle, MarkerType, Position, ReactFlow, useReactFlow, useViewportStore, type Edge, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { select, useWorkbench, type GraphSelection } from "@/lib/store";
import { layout, litElements, NODE_H, NODE_W, ROLE_TITLE, type GraphData, type GraphEdge, type GraphNode, type NodeRole } from "./graph-view";
type NodeData = { label: string; role: NodeRole; lit: boolean; selected: boolean; onSelect: () => void };
type EdgeData = { type: string; start: string; end: string; lit: boolean; selected: boolean; onSelect: () => void };
type FlowNode = Node<NodeData, "evidence">;
type FlowEdge = Edge<EdgeData, "evidence">;
// Edge stroke and arrowhead colours: Guided graph tokens (web/src/design/tokens.css). Their values are kept (existing
// design-tokens.spec asserts them); both are >= 3:1 against the dark Guided surface. Selection uses --accent.
const ACCENT = "var(--guided-graph-accent)";
const MUTED = "var(--guided-graph-muted)";
const hidden = { opacity: 0, width: 6, height: 6, minWidth: 0, minHeight: 0 };
function EvidenceNode({ id, data }: NodeProps<FlowNode>) {
  return (
    <div
      data-testid="graph-node"
      data-element-id={id}
      data-role={data.role}
      data-lit={data.lit}
      data-selected={data.selected}
      className="flex flex-col justify-center rounded-md border border-[color:var(--border-interactive)] bg-[color:var(--surface-1)] px-2 text-left"
      style={{ width: NODE_W, height: NODE_H, opacity: data.lit ? 1 : 0.25, borderColor: data.selected ? "var(--accent)" : undefined, borderWidth: data.selected ? 2 : 1 }}
    >
      <Handle type="target" position={Position.Left} id="l-t" isConnectable={false} style={hidden} />
      <Handle type="source" position={Position.Left} id="l-s" isConnectable={false} style={hidden} />
      <Handle type="target" position={Position.Right} id="r-t" isConnectable={false} style={hidden} />
      <Handle type="source" position={Position.Right} id="r-s" isConnectable={false} style={hidden} />
      <span className="text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">{ROLE_TITLE[data.role]}</span>
      <span className="truncate text-[11px] leading-tight" title={data.label}>
        {data.label}
      </span>
    </div>
  );
}
function EvidenceEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, data }: EdgeProps<FlowEdge>) {
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={path} {...(markerEnd ? { markerEnd } : {})} {...(style ? { style } : {})} />
      {data ? (
        <EdgeLabelRenderer>
          <button
            type="button"
            className="nodrag nopan absolute rounded border border-border bg-[color:var(--surface-1)] px-1 font-mono text-[9px] leading-tight"
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, pointerEvents: "all", opacity: data.lit ? 1 : 0.3, color: data.selected ? "var(--accent)" : undefined }}
            data-testid="edge-label"
            data-element-id={id}
            data-type={data.type}
            data-start={data.start}
            data-end={data.end}
            data-lit={data.lit}
            onClick={data.onSelect}
          >
            {data.type}
          </button>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
const nodeTypes = { evidence: EvidenceNode };
const edgeTypes = { evidence: EvidenceEdge };
function nodeSelection(n: GraphNode, title: string): GraphSelection {
  return { kind: "graphElement", elementId: n.elementId, title, element: n, direction: null };
}
function edgeSelection(e: GraphEdge, labels: Map<string, string>): GraphSelection {
  // "Role: name" on both ends, so an establishment that carries a company name is not read as that company.
  return { kind: "graphElement", elementId: e.elementId, title: e.type, element: e, direction: { start: labels.get(e.startElementId) ?? e.startElementId, end: labels.get(e.endElementId) ?? e.endElementId } };
}
// React Flow 13 reads a bare number as pixels (floored), so the old `padding: 0.08` was 0 px and fitted nodes flush to the
// pane edge. An explicit pixel margin keeps node borders, shadows and edge labels clear of the edge.
const FIT = { padding: "16px", duration: 0 } as const;
/**
 * Fits the graph to the measured pane (not the browser window) once the pane has a real size, and again whenever the
 * pane is resized or new graph data arrives, until the user pans or zooms. The `fitView` prop alone fits only once at
 * initialisation, so a later resizable-panel change or a scrollbar appearing in the right pane left the rightmost
 * (registrant) column clipped. fitView() queues itself until nodes are measured, and it never changes the pane size,
 * so there is no fit/resize loop.
 */
function AutoFit({ graph, userMoved }: { graph: GraphData; userMoved: MutableRefObject<boolean> }) {
  const { fitView } = useReactFlow();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  const last = useRef<GraphData | null>(null);
  useEffect(() => {
    if (last.current !== graph) {
      last.current = graph;
      userMoved.current = false;
    }
    if (width <= 0 || height <= 0 || userMoved.current) return;
    void fitView(FIT);
  }, [width, height, graph, fitView, userMoved]);
  return null;
}
export function EvidenceGraph({ graph }: { graph: GraphData }) {
  const wb = useWorkbench();
  const selectedId = wb.selection?.kind === "graphElement" ? wb.selection.elementId : null;
  const base = useMemo(() => layout(graph), [graph]);
  const lit = useMemo(() => litElements(graph, selectedId), [graph, selectedId]);
  const isLit = (id: string) => lit === null || lit.has(id);
  const labels = useMemo(() => new Map(base.nodes.map((n) => [n.node.elementId, `${ROLE_TITLE[n.role]}: ${n.label}`])), [base]);
  const nodes: FlowNode[] = base.nodes.map((n) => ({
    id: n.node.elementId,
    type: "evidence",
    position: { x: n.x, y: n.y },
    width: NODE_W,
    height: NODE_H,
    draggable: false,
    connectable: false,
    data: { label: n.label, role: n.role, lit: isLit(n.node.elementId), selected: selectedId === n.node.elementId, onSelect: () => select(nodeSelection(n.node, ROLE_TITLE[n.role])) },
  }));
  const edges: FlowEdge[] = base.edges.map(({ edge: e, sourceHandle, targetHandle }) => {
    const on = isLit(e.elementId);
    const color = lit !== null && on ? ACCENT : MUTED;
    return {
      id: e.elementId,
      type: "evidence",
      source: e.startElementId,
      target: e.endElementId,
      sourceHandle,
      targetHandle,
      markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color },
      style: { stroke: color, strokeWidth: selectedId === e.elementId ? 2.5 : 1.5, opacity: on ? 1 : 0.15, strokeDasharray: e.type === "REGISTERED_BY" ? "5 4" : undefined },
      data: { type: e.type, start: e.startElementId, end: e.endElementId, lit: on, selected: selectedId === e.elementId, onSelect: () => select(edgeSelection(e, labels)) },
    };
  });
  const userMoved = useRef(false);
  return (
    <div className="h-[420px] w-full rounded border border-border" data-testid="graph" aria-label="Evidence graph">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={FIT}
        // A user-originated move carries a DOM event; programmatic fitView passes none.
        onMoveStart={(event) => {
          if (event) userMoved.current = true;
        }}
        minZoom={0.1}
        nodesDraggable={false}
        nodesConnectable={false}
        onNodeClick={(_, n) => n.data.onSelect()}
        onEdgeClick={(_, e) => e.data?.onSelect()}
        onPaneClick={() => {
          if (selectedId !== null) select(null);
        }}
      >
        <AutoFit graph={graph} userMoved={userMoved} />
        <Controls
          showInteractive={false}
          fitViewOptions={FIT}
          onFitView={() => {
            userMoved.current = false;
          }}
        />
      </ReactFlow>
    </div>
  );
}
