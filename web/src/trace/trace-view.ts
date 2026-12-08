// Pure view-model for the trace panel (requirements 4.5, 12.4; design §6.1, §8). No React here, so it is easy to test.
const NANO_PER_USD = 1_000_000_000;
export interface RequestView {
  attempt: number;
  /** Model value returned by the API; null when the request failed before a response. */
  model: string | null;
  ms: number;
  outcome: "OK" | "ERROR";
  errorKind: string | null;
  ledgerState: string;
  costNano: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
}
export interface CostView {
  reservedLiabilityNano: number;
  reconciledActualNano: number;
  unclassifiedNano: number;
  remainingNano: number;
}
export interface TraceView {
  requests: RequestView[];
  cost: CostView | null;
}
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
/** Reads the `trace` of a `done` event. Anything malformed becomes "nothing to show", never a crash. */
export function readTrace(raw: unknown): TraceView | null {
  if (!isRecord(raw)) return null;
  const requests: RequestView[] = [];
  if (Array.isArray(raw["requests"])) {
    for (const r of raw["requests"]) {
      if (!isRecord(r)) continue;
      requests.push({
        attempt: numOrNull(r["attempt"]) ?? requests.length + 1,
        model: strOrNull(r["model"]),
        ms: numOrNull(r["ms"]) ?? 0,
        outcome: r["outcome"] === "ERROR" ? "ERROR" : "OK",
        errorKind: strOrNull(r["errorKind"]),
        ledgerState: strOrNull(r["ledgerState"]) ?? "UNKNOWN",
        costNano: numOrNull(r["costNano"]),
        inputTokens: numOrNull(r["inputTokens"]),
        outputTokens: numOrNull(r["outputTokens"]),
      });
    }
  }
  let cost: CostView | null = null;
  const c = raw["cost"];
  if (isRecord(c)) {
    cost = {
      reservedLiabilityNano: numOrNull(c["reservedLiabilityNano"]) ?? 0,
      reconciledActualNano: numOrNull(c["reconciledActualNano"]) ?? 0,
      unclassifiedNano: numOrNull(c["unclassifiedNano"]) ?? 0,
      remainingNano: numOrNull(c["remainingNano"]) ?? 0,
    };
  }
  return requests.length === 0 && cost === null ? null : { requests, cost };
}
/** `$0.000123`; six decimals, because a single request costs fractions of a cent. */
export const formatUsd = (nano: number): string => `$${(nano / NANO_PER_USD).toFixed(6)}`;
/** Per-request cost text. A request whose usage could not be classified shows no number, only the fact. */
export function requestCostText(r: RequestView): string {
  if (r.ledgerState === "UNCLASSIFIED") return "cost unclassified";
  if (r.costNano === null) return r.outcome === "ERROR" ? "no cost recorded (reservation held)" : "no cost recorded";
  return `≈ ${formatUsd(r.costNano)}${r.ledgerState === "OVERRUN" ? " (overrun)" : ""}`;
}
