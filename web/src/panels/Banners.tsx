// State banners (requirements 6.3, 8.2): the narrative state is always stated; a failed narrative never reads as a finding.
interface BannerSpec {
  tone: "warn" | "error" | "info";
  title: string;
  body: string;
}

const GUIDED_NOTE = " Guided investigations are still available.";
const ERRORS: Record<string, string> = {
  ERROR_AUTH: "The AI provider rejected the credentials (401 or 403). No further requests were made." + GUIDED_NOTE,
  ERROR_PROVIDER: "The AI provider returned an error, or the model is unavailable. A server error is retried once; other errors are not." + GUIDED_NOTE,
  ERROR_RATE_LIMIT: "The AI provider rate limit was reached (429). No further requests were made." + GUIDED_NOTE,
  ERROR_QUOTA: "The AI provider quota was exhausted. No further requests were made." + GUIDED_NOTE,
  ERROR_BAD_REQUEST: "The AI provider rejected the request (400). No further requests were made." + GUIDED_NOTE,
  ERROR_AMBIGUOUS: "The request timed out or the network failed, so it may have been processed. It was not retried." + GUIDED_NOTE,
  ERROR_INTERNAL: "An internal error stopped the investigation." + GUIDED_NOTE,
};
const STOPS: Record<string, string> = {
  BUDGET_EXHAUSTED: "The request or tool budget was used up before a valid finding was submitted.",
  TIMED_OUT: "The investigation deadline passed before the narrative finished.",
  COST_CEILING: "The next request would have exceeded the application's cost reservation limit, so it was not sent.",
  COST_OVERRUN: "Reconciled cost was above its reservation, or usage was above its bound. No further requests were sent.",
};
export function bannerFor(runState: string | null): BannerSpec | null {
  if (!runState) return null;
  if (runState === "NARRATIVE_INCOMPLETE") return { tone: "warn", title: "Narrative incomplete", body: "The analyst's answer did not finish. The panels below come directly from the data; no narrative is shown." };
  if (runState === "NARRATIVE_INVALID") return { tone: "error", title: "Narrative invalid", body: "The analyst's answer failed validation and is not shown as a finding. The panels below come directly from the data." };
  if (runState in ERRORS) return { tone: "error", title: `Error: ${runState}`, body: `${ERRORS[runState]} Partial results are marked incomplete.` };
  if (runState === "NO_KEY") return { tone: "info", title: "No AI key", body: "The AI analyst is not configured. Guided investigations still work." };
  if (runState === "CANCELLED") return { tone: "info", title: "Cancelled", body: "Partial results are marked incomplete." };
  if (runState in STOPS) return { tone: "warn", title: `Stopped: ${runState}`, body: `${STOPS[runState]} The panels below come directly from the data. Partial results are marked incomplete.` };
  return null;
}
const TONE = { warn: "border-[color:var(--caution)]", error: "border-destructive", info: "border-border" } as const;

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
