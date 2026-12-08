// Narrative, claims and the six limitations (requirements 8.2, 8.3, 9.1). Display only: statuses come from the validator and guardrails.
import { Badge } from "@/components/ui/badge";
import { LIMITATION_KEYS, type LimitationRow } from "../../../shared/panels";
import type { CitationView, FindingView } from "./finding-view";

const LABEL: Record<string, string> = {
  ownership: "Ownership",
  capacity: "Capacity",
  inventory: "Inventory",
  upstream_supply: "Upstream supply",
  lead_time: "Lead time",
  clinical_alternative: "Clinical alternative",
};
const label = (k: string) => LABEL[k] ?? k;

const chip = (c: CitationView) => `call ${c.call} · row ${c.row} · ${c.element === null ? c.field : `${c.field}[${c.element}]`}`;

export function NarrativePanel({ finding }: { finding: FindingView }) {
  return (
    <section aria-label="Narrative" className="flex flex-col gap-2 rounded border border-border p-2 text-sm" data-testid="narrative">
      {finding.headline ? <p className="font-medium" data-testid="headline">{finding.headline}</p> : null}
      {finding.summary ? <p>{finding.summary}</p> : null}
      {finding.answerability.length > 0 ? (
        <ul className="text-xs" aria-label="Answerability" data-testid="answerability">
          {finding.answerability.map((a) => (
            <li key={a.key}>
              <span className="font-mono">{a.key}</span>: <Badge>{a.status}</Badge> {a.reason}
            </li>
          ))}
        </ul>
      ) : null}
      <ol className="flex flex-col gap-1.5" aria-label="Claims">
        {finding.claims.map((c) => (
          <li key={c.index} className="rounded border border-border p-1.5" data-testid="claim" data-status={c.status}>
            <Badge data-testid="claim-status">{c.status}</Badge> {c.text}
            {c.unknown && c.reasons.length > 0 ? (
              <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground" data-testid="claim-reasons">
                {c.reasons.map((r) => <li key={r}>{r}</li>)}
              </ul>
            ) : null}
            {c.unknown && c.evidenceNeeded ? <p className="text-xs text-muted-foreground">Evidence needed: {c.evidenceNeeded}</p> : null}
            {c.citations.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {c.citations.map((ct, i) => <Badge key={i} data-testid="citation-chip" className={ct.ok ? "" : "text-destructive"}>{chip(ct)}</Badge>)}
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      {finding.caveats.length > 0 ? (
        <ul className="list-disc pl-5 text-xs text-muted-foreground" aria-label="Caveats">
          {finding.caveats.map((c) => <li key={c}>{c}</li>)}
        </ul>
      ) : null}
    </section>
  );
}

/** Always rendered once an investigation exists: all six limitations, UNKNOWN, with what evidence would be needed. */
export function LimitationsPanel({ rows }: { rows: readonly { key: string; evidenceNeeded: string }[] | readonly LimitationRow[] }) {
  const byKey = new Map(rows.map((r) => [r.key as string, r.evidenceNeeded]));
  return (
    <section aria-label="Limitations" className="rounded border border-border p-2 text-sm" data-testid="limitations">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Limitations</h3>
      <ul className="flex flex-col gap-1">
        {LIMITATION_KEYS.map((k) => (
          <li key={k} data-testid="limitation" data-key={k}>
            <span className="font-medium">{label(k)}</span> <Badge>UNKNOWN</Badge>
            <div className="text-xs text-muted-foreground">Evidence needed: {byKey.get(k) || "Not established by this data."}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
