// Usage reconciliation (requirements 4.10, 4.11; design §6.1; ADR-015 §3.8).
// Reference arithmetic: research/stage6-finalization-luna-2026-12-07/_checks/usage-reconciliation.py.
// Integer nano-USD only. Anything missing or inconsistent is UNCLASSIFIED and is never priced as ordinary input.
import type { Prices } from "./cost.js";

export interface UsageOk {
  kind: "OK";
  costNano: number;
  inputTokens: number;
  ordinary: number;
  cached: number;
  w30: number;
  w12: number;
  output: number;
  tier: "SHORT" | "LONG";
  /** 12-hour writes were reported although the product never requests 12-hour retention. */
  anomaly12h: boolean;
  /** Set to "CONFIG_ANOMALY_12H" when `anomaly12h`. */
  flag: "CONFIG_ANOMALY_12H" | null;
}
export interface UsageUnclassified {
  kind: "UNCLASSIFIED";
  reasons: string[];
}
export type UsageResult = UsageOk | UsageUnclassified;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Non-negative safe integer; booleans, floats, null, strings and negatives are rejected. */
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

export function reconcileUsage(u: unknown, p: Prices): UsageResult {
  const why: string[] = [];
  if (!isRecord(u)) return { kind: "UNCLASSIFIED", reasons: ["usage missing"] };
  const it = u["input_tokens"];
  const ot = u["output_tokens"];
  const d = u["input_tokens_details"];
  if (!isCount(it)) why.push("input_tokens missing/negative/non-integer");
  if (!isCount(ot)) why.push("output_tokens missing/negative/non-integer");
  if (!isRecord(d)) {
    why.push("input_tokens_details missing");
    return { kind: "UNCLASSIFIED", reasons: why };
  }
  const cr = d["cached_tokens"];
  const cw = d["cache_write_tokens"];
  const cwd = d["cache_write_tokens_details"];
  if (!isCount(cr)) why.push("cached_tokens missing/negative/non-integer");
  if (!isRecord(cwd)) {
    why.push("cache_write_tokens_details missing");
    return { kind: "UNCLASSIFIED", reasons: why };
  }
  const w30 = cwd["ttl_30m_tokens"];
  const w12 = cwd["ttl_12h_tokens"];
  if (!isCount(w30)) why.push("ttl_30m_tokens missing/negative/non-integer");
  if (!isCount(w12)) why.push("ttl_12h_tokens missing/negative/non-integer");
  // cache_write_tokens is required (ADR-015 §3.8), even when both TTL fields are valid.
  if (!isCount(cw)) why.push("cache_write_tokens missing/negative/non-integer");
  if (why.length > 0 || !isCount(it) || !isCount(ot) || !isCount(cr) || !isCount(w30) || !isCount(w12) || !isCount(cw)) {
    return { kind: "UNCLASSIFIED", reasons: why };
  }
  if (w30 + w12 !== cw) why.push(`ttl_30m + ttl_12h (${w30 + w12}) != cache_write_tokens (${cw})`);
  const ordinary = it - cr - w30 - w12;
  if (ordinary < 0) why.push(`categories (${cr + w30 + w12}) exceed input_tokens (${it})`);
  if (why.length > 0) return { kind: "UNCLASSIFIED", reasons: why };
  const long = it > p.longThreshold;
  const m = long ? p.longInputMultiplier : 1;
  const outRate = Math.round(p.output * (long ? p.longOutputMultiplier : 1));
  const costNano =
    ordinary * Math.round(p.ordinary * m) +
    cr * Math.round(p.cacheRead * m) +
    w30 * Math.round(p.write30m * m) +
    w12 * Math.round(p.write12h * m) +
    ot * outRate;
  return {
    kind: "OK",
    costNano,
    inputTokens: it,
    ordinary,
    cached: cr,
    w30,
    w12,
    output: ot,
    tier: long ? "LONG" : "SHORT",
    anomaly12h: w12 > 0,
    flag: w12 > 0 ? "CONFIG_ANOMALY_12H" : null,
  };
}
