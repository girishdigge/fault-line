import { Play, Square } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { useCancel, useGraph, useGuided, useHealth, useStart } from "./hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useInvestigationEvents } from "@/lib/sse";
import { useWorkbench } from "@/lib/store";
import { ErrorToast } from "../trace/ErrorToast";
import { TracePanel } from "../trace/TracePanel";
import { StateBanner } from "../panels/Banners";
import { ExclusionSummaryCard, PartiesCard, SubjectCard } from "../panels/DeterministicPanels";
import { InspectedProductsCard } from "../panels/InspectedProducts";
import { readFinding } from "../panels/finding-view";
import { LimitationsPanel, NarrativePanel } from "../panels/Narrative";
import { EvidenceGraph } from "../graph/EvidenceGraph";
import { GraphLegend } from "../graph/GraphLegend";
import { readGraph } from "../graph/graph-view";
import { Inspector, LabelVersionChangesView } from "../inspector/Inspector";
import { ProductTable } from "../products/ProductTable";
import { VersionRowsCard } from "../products/VersionRowsCard";

const Heading = ({ children }: { children: string }) => <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{children}</h2>;

export function LeftPane() {
  const wb = useWorkbench();
  const guided = useGuided();
  const health = useHealth();
  const start = useStart();
  const cancel = useCancel();
  const [question, setQuestion] = useState("");
  const aiAvailable = health.data?.ai.status === "available";
  const active = wb.status === "starting" || wb.status === "running";
  useInvestigationEvents(wb.currentId);
  return (
    <div className="fl-guided flex h-full flex-col gap-4 overflow-y-auto p-3" data-testid="left-pane">
      <ErrorToast id={wb.currentId} runState={wb.runState} />
      <section aria-labelledby="guided-h">
        <h2 id="guided-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Guided investigations
        </h2>
        <ul className="flex flex-col gap-1.5">
          {(guided.data ?? []).map((g) => (
            <li key={g.id}>
              <Button variant="outline" className="h-auto w-full justify-start py-1.5 text-left" disabled={active} onClick={() => start.mutate({ mode: "guided", guidedId: g.id })}>
                <Play className="size-3.5 shrink-0" aria-hidden />
                <span>
                  <strong>{g.id}</strong> {g.title}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="ask-h">
        <h2 id="ask-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Ask a question
        </h2>
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) start.mutate({ mode: "ai", question: question.trim() });
          }}
        >
          <Textarea aria-label="Question" rows={3} value={question} maxLength={500} disabled={!aiAvailable || active} onChange={(e) => setQuestion(e.target.value)} />
          {health.data && !aiAvailable ? <p className="text-xs text-muted-foreground">AI analyst is not configured. Guided investigations still work.</p> : null}
          <Button type="submit" disabled={!aiAvailable || active || question.trim() === ""}>
            Ask
          </Button>
        </form>
      </section>
      <section aria-labelledby="trace-h" className="min-h-0">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="trace-h" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Trace
          </h2>
          <Button variant="destructive" size="sm" className="border border-destructive bg-[color:var(--danger-bg)] text-[color:var(--danger-text)]" disabled={!active} onClick={() => cancel.mutate()}>
            <Square className="size-3" aria-hidden /> Cancel
          </Button>
        </div>
        <TracePanel steps={wb.steps} trace={wb.trace} waiting={active} />
      </section>
    </div>
  );
}

export function CenterPane() {
  const wb = useWorkbench();
  const reduced = useReducedMotion();
  const panels = wb.panels;
  const finding = readFinding(wb.finding);
  return (
    <div className="fl-guided h-full overflow-y-auto p-3" data-testid="center-pane">
      <Heading>Finding</Heading>
      {wb.status === "idle" ? (
        <p className="text-sm text-muted-foreground">Choose a guided investigation to begin. Nothing is shown until the data has been queried.</p>
      ) : (
        <motion.div initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : { duration: 0.2 }} className="flex flex-col gap-3">
          <div className="flex items-center gap-2" data-testid="run-state">
            <Badge>{wb.runState ?? wb.status}</Badge>
            {wb.panelsIncomplete ? <Badge>incomplete</Badge> : null}
          </div>
          <StateBanner runState={wb.runState} reason={wb.reason} />
          {panels ? <SubjectCard panels={panels} /> : null}
          {finding ? <NarrativePanel finding={finding} /> : null}
          {panels?.subject ? <PartiesCard panels={panels} /> : null}
          {panels?.subject && panels.labelVersionChanges ? <LabelVersionChangesView data={panels.labelVersionChanges} /> : null}
          {panels?.subject ? <InspectedProductsCard panels={panels} /> : null}
          {panels?.subject ? <ExclusionSummaryCard panels={panels} /> : null}
          {panels?.subject && panels.products.length > 0 ? <ProductTable panels={panels} finding={finding} /> : null}
          {panels?.subject ? <VersionRowsCard panels={panels} /> : null}
          <LimitationsPanel rows={panels?.limitations ?? finding?.limitations ?? []} />
        </motion.div>
      )}
    </div>
  );
}

export function RightPane() {
  const wb = useWorkbench();
  const graph = useGraph(wb.currentId, wb.status === "done");
  const data = useMemo(() => (graph.data ? readGraph(graph.data) : null), [graph.data]);
  return (
    <div className="fl-guided h-full overflow-y-auto p-3" data-testid="right-pane">
      <Heading>Graph and inspector</Heading>
      {graph.isError ? (
        <div className="rounded border border-destructive/50 p-3 text-sm" role="alert" data-testid="graph-error">
          <p className="font-medium">The evidence graph could not be loaded</p>
          <p className="text-muted-foreground">The investigation finished, but the graph request failed. The Findings panel is unaffected.</p>
        </div>
      ) : data && data.nodes.length === 0 ? (
        <div className="rounded border border-border p-3 text-sm" data-testid="graph-graphless">
          <p className="font-medium">No evidence graph for this investigation</p>
          <p className="text-muted-foreground">
            This investigation returned aggregate or comparison results rather than connected graph elements. Its findings and results are available in the Findings panel. Graph relationships are shown when the underlying evidence paths are returned.
          </p>
        </div>
      ) : data ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm" data-testid="graph-summary">
            {data.nodes.length} nodes · {data.edges.length} edges
          </p>
          <EvidenceGraph graph={data} />
          <GraphLegend graph={data} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="graph-empty">
          No graph yet. Nodes and relationships appear here only when a query has returned them.
        </p>
      )}
      <div className="mt-3">
        <Inspector />
      </div>
    </div>
  );
}
