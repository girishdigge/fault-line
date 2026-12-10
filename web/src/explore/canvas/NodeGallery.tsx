// Dev-only harness (route #/design/nodes): the 10 entity nodes and a group node on a React Flow canvas, for the DS-T5 UI spec.
// App.tsx imports it behind import.meta.env.DEV. It sets the viewport through window.__flSetZoom so the spec can cross thresholds.
import { ReactFlow, ReactFlowProvider, useReactFlow, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo } from "react";
import type { ExploreNode } from "../../../../shared/explore";
import type { SummaryBucket } from "../../../../shared/explore/neighbourhood";
import { NODE_H, NODE_W } from "../layout";
import { nodeTypes, type EntityFlowNode, type GroupFlowNode } from "./nodes";
declare global { interface Window { __flSetZoom?: (z: number) => void } }
const SETID = "a1b2c3d4-0000-4000-8000-000000000000";
const ent = (i: number, label: ExploreNode["label"], title: string, subtitle: string, properties: Record<string, unknown> = {}): ExploreNode => ({ key: `n${i}`, label, title, subtitle, properties });
const NODES: ExploreNode[] = [
  ent(1, "Establishment", "Example manufacturing site A", "DUNS 100000001 · FEI 3001"),
  ent(2, "Organization", "Example Pharma, Inc.", "DUNS 100000002"),
  ent(3, "Product", "Heparin Sodium in 0.45% Sodium Chloride Injection", "NDC 00000-0001"),
  ent(4, "LabelVersion", "Label v2", "set a1b2c3d4…", { version: 2, published: "2026-06-29", setid: SETID, is_current: true }),
  ent(5, "SPLDocument", `Set a1b2c3d4…`, "SPL document", { setid: SETID, versions: 2 }),
  ent(6, "Declaration", "manufacture declaration", "Example manufacturing site A", { operation: "manufacture" }),
  ent(7, "Package", "Package 00000-0001-01", "package NDC"),
  ent(8, "Ingredient", "Heparin sodium", "ingredient"),
  ent(9, "Shortage", "Heparin", "posted 2025-01-01"),
  ent(10, "Event", "Example event", "E-1 · recall"),
  ent(11, "LabelVersion", "Label v1", "set a1b2c3d4…", { version: 1, published: "2022-12-12", setid: SETID, is_current: false }),
];
const BUCKET: SummaryBucket = { signature: { type: "AT", direction: "in", neighbour: "Declaration", facet: { kind: "operation+labeler", operation: "manufacture", labeler: null } }, sigKey: "g", title: "g", count: 165 };
const COLS = 4, GAP_X = 40, GAP_Y = 40;
const pos = (i: number) => ({ x: (i % COLS) * (NODE_W + GAP_X), y: Math.floor(i / COLS) * (NODE_H + GAP_Y) });
function Inner() {
  const rf = useReactFlow();
  useEffect(() => {
    window.__flSetZoom = (z) => { void rf.setViewport({ x: 20, y: 60, zoom: z }); };
    return () => { delete window.__flSetZoom; };
  }, [rf]);
  const nodes = useMemo<Node[]>(() => {
    const base: Node[] = NODES.map((n, i): EntityFlowNode => ({
      id: n.key, type: "ent", position: pos(i), width: NODE_W, height: NODE_H, draggable: false,
      data: {
        n, dim: false, selected: n.key === "n1", hover: false, onPath: n.key === "n3", more: n.key === "n2" ? 12 : null,
        ctx: n.label === "Declaration" ? { labeler: "Example Pharma, Inc.", product: "Heparin Sodium" } : undefined,
      },
    }));
    const group: GroupFlowNode = { id: "g1", type: "group", position: pos(NODES.length), width: NODE_W, height: NODE_H, draggable: false, data: { groupKey: "n1|g", bucket: BUCKET, loaded: 25, dim: false, selected: false, hover: false, onPath: false } };
    return [...base, group];
  }, []);
  return <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes} defaultViewport={{ x: 20, y: 60, zoom: 1 }} minZoom={0.05} maxZoom={2.2} proOptions={{ hideAttribution: true }} nodesDraggable={false} nodesConnectable={false} />;
}
export default function NodeGallery() {
  return (
    <div className="fl-dark h-full w-full p-4" data-testid="node-gallery">
      <div className="h-[640px] w-[1000px]" data-testid="node-gallery-canvas"><ReactFlowProvider><Inner /></ReactFlowProvider></div>
    </div>
  );
}
