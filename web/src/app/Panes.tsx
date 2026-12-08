import { Loader2, Play, Square } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { useCancel, useGraph, useGuided, useHealth, useStart } from "./hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useInvestigationEvents } from "@/lib/sse";
import { useWorkbench } from "@/lib/store";
import { StateBanner } from "../panels/Banners";
import { ExclusionSummaryCard, PartiesCard, SubjectCard } from "../panels/DeterministicPanels";
import { readFinding } from "../panels/finding-view";
import { LimitationsPanel, NarrativePanel } from "../panels/Narrative";
import { EvidenceGraph } from "../graph/EvidenceGraph";
import { readGraph } from "../graph/graph-view";
import { Inspector } from "../inspector/Inspector";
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
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-3" data-testid="left-pane">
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
          <Button variant="destructive" size="sm" disabled={!active} onClick={() => cancel.mutate()}>
            <Square className="size-3" aria-hidden /> Cancel
          </Button>
        </div>
        {active && wb.steps.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden /> Waiting for the first step
          </p>
        ) : null}
        <ol className="flex flex-col gap-1" aria-label="Trace steps" data-testid="trace">
          {wb.steps.map((s) => (
            <li key={s.call} className="rounded border border-border px-2 py-1 text-xs" data-testid="trace-step">
              <span className="font-mono">{s.tool}</span> · {s.rows} rows · {s.ms} ms {s.ok ? "" : <Badge className="text-destructive">{s.error ?? "error"}</Badge>}
            </li>
          ))}
        </ol>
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
    <div className="h-full overflow-y-auto p-3" data-testid="center-pane">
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
    <div className="h-full overflow-y-auto p-3" data-testid="right-pane">
      <Heading>Graph and inspector</Heading>
      {data ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm" data-testid="graph-summary">
            {data.nodes.length} nodes · {data.edges.length} edges
          </p>
          {data.nodes.length > 0 ? <EvidenceGraph graph={data} /> : null}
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
