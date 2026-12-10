// Trace panel (requirements 4.5, 12.4; design §6.1, §8): tool steps (a Relate error row is red), per-request model value,
// tokens, ms and estimated cost, and the four ledger figures. Costs are estimates from the application's own ledger.
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { StepView } from "@/lib/store";
import { formatUsd, requestCostText, type TraceView } from "./trace-view";
export function StepRow({ s }: { s: StepView }) {
  return (
    <li
      className={`rounded border px-2 py-1 text-xs ${s.ok ? "border-border" : "border-destructive bg-destructive/10 text-destructive"}`}
      data-testid="trace-step"
      data-ok={s.ok ? "true" : "false"}
    >
      <span className="font-mono">{s.tool}</span> · {s.rows} rows · {s.ms} ms {s.ok ? "" : <Badge className="text-destructive" data-testid="trace-step-error">{s.error ?? "error"}</Badge>}
    </li>
  );
}
function RequestRow({ r }: { r: TraceView["requests"][number] }) {
  const failed = r.outcome === "ERROR";
  return (
    <li className={`rounded border px-2 py-1 text-xs ${failed ? "border-destructive text-destructive" : "border-border"}`} data-testid="trace-request" data-ledger-state={r.ledgerState}>
      <div>
        <span className="font-mono">#{r.attempt}</span> · model <span className="font-mono" data-testid="trace-request-model">{r.model ?? "none returned"}</span> · {r.ms} ms
      </div>
      <div>
        {r.inputTokens ?? "?"} in / {r.outputTokens ?? "?"} out tokens · <span data-testid="trace-request-cost">{requestCostText(r)}</span>
        {failed ? ` · ${r.errorKind ?? "error"}` : ""}
      </div>
    </li>
  );
}
export function CostFigures({ trace }: { trace: TraceView }) {
  const c = trace.cost;
  if (!c) return null;
  const rows: [string, string, number][] = [
    ["Reserved liability", "reserved", c.reservedLiabilityNano],
    ["Reconciled actual", "actual", c.reconciledActualNano],
    ["Unclassified", "unclassified", c.unclassifiedNano],
    ["Remaining", "remaining", c.remainingNano],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-2 text-xs" aria-label="Cost ledger" data-testid="trace-cost">
      {rows.map(([label, key, nano]) => (
        <div key={key} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-mono" data-testid={`trace-cost-${key}`}>{formatUsd(nano)}</dd>
        </div>
      ))}
    </dl>
  );
}
export function TracePanel({ steps, trace, waiting }: { steps: StepView[]; trace: TraceView | null; waiting: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      {waiting && steps.length === 0 ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden /> Waiting for the first step
        </p>
      ) : null}
      <ol className="flex flex-col gap-1" aria-label="Trace steps" data-testid="trace">
        {steps.map((s) => (
          <StepRow key={s.call} s={s} />
        ))}
      </ol>
      {trace && trace.requests.length > 0 ? (
        <ol className="flex flex-col gap-1" aria-label="Model requests" data-testid="trace-requests">
          {trace.requests.map((r) => (
            <RequestRow key={r.attempt} r={r} />
          ))}
        </ol>
      ) : null}
      {trace ? <CostFigures trace={trace} /> : null}
      {trace?.requests.some((r) => r.ledgerState === "UNCLASSIFIED") ? (
        <p className="text-xs text-[color:var(--caution)]" data-testid="trace-unclassified-note">Cost unclassified: the usage details were missing or inconsistent, so the reservation stays counted.</p>
      ) : null}
    </div>
  );
}
