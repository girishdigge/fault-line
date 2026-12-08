// State banners (requirements 6.3, 8.2): the narrative state is always stated; a failed narrative never reads as a finding.
interface BannerSpec {
  tone: "warn" | "error" | "info";
  title: string;
  body: string;
}

const ERRORS: Record<string, string> = {
  ERROR_AUTH: "The AI provider rejected the credentials.",
  ERROR_PROVIDER: "The AI provider returned an error.",
  ERROR_RATE_LIMIT: "The AI provider rate limit was reached.",
  ERROR_QUOTA: "The AI provider quota was exhausted.",
  ERROR_BAD_REQUEST: "The AI provider rejected the request.",
  ERROR_AMBIGUOUS: "The AI provider outcome could not be determined.",
  ERROR_INTERNAL: "An internal error stopped the investigation.",
};

export function bannerFor(runState: string | null): BannerSpec | null {
  if (!runState) return null;
  if (runState === "NARRATIVE_INCOMPLETE") return { tone: "warn", title: "Narrative incomplete", body: "The analyst's answer did not finish. The panels below come directly from the data; no narrative is shown." };
  if (runState === "NARRATIVE_INVALID") return { tone: "error", title: "Narrative invalid", body: "The analyst's answer failed validation and is not shown as a finding. The panels below come directly from the data." };
  if (runState in ERRORS) return { tone: "error", title: `Error: ${runState}`, body: `${ERRORS[runState]} Partial results are marked incomplete.` };
  if (runState === "NO_KEY") return { tone: "info", title: "No AI key", body: "The AI analyst is not configured. Guided investigations still work." };
  if (runState === "CANCELLED") return { tone: "info", title: "Cancelled", body: "Partial results are marked incomplete." };
  if (["BUDGET_EXHAUSTED", "TIMED_OUT", "COST_CEILING", "COST_OVERRUN"].includes(runState)) return { tone: "warn", title: `Stopped: ${runState}`, body: "The investigation stopped before the narrative finished. Partial results are marked incomplete." };
  return null;
}

const TONE = { warn: "border-amber-500", error: "border-destructive", info: "border-border" } as const;

export function StateBanner({ runState, reason }: { runState: string | null; reason: string | null }) {
  const b = bannerFor(runState);
  if (!b) return null;
  return (
    <div role={b.tone === "error" ? "alert" : "status"} className={`rounded border-l-4 ${TONE[b.tone]} bg-muted p-2 text-sm`} data-testid="state-banner" data-state={runState}>
      <div className="font-medium">{b.title}</div>
      <div>{b.body}</div>
      {reason ? <div className="text-xs text-muted-foreground">Reason: {reason}</div> : null}
    </div>
  );
}
