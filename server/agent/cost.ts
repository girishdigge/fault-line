// Cost reservation guard (requirements 4.6, 4.10-4.12; design §6, §6.1; ADR-015 §3.7).
// All arithmetic is integer nano-USD (1 USD = 1e9 nano; prices are nano-USD per token).
// The ceiling is an APPLICATION RESERVATION LIMIT that refuses dispatch. It is not a provider invoice cap.
import { readFileSync } from "node:fs";
import { BUDGETS } from "../config/budgets.js";

export const NANO_PER_USD = 1_000_000_000;

export interface Prices {
  ordinary: number;
  cacheRead: number;
  write30m: number;
  write12h: number;
  output: number;
  longThreshold: number;
  longInputMultiplier: number;
  longOutputMultiplier: number;
}

export class ConfigError extends Error {
  readonly code = "CONFIG_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function positive(obj: Record<string, unknown>, key: string, where: string): number {
  const v = obj[key];
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) throw new ConfigError(`prices: missing or invalid "${where}${key}"`);
  return v;
}

/** USD per million tokens equals nano-USD per token; it must be an integer. */
function nanoPerToken(usdPerMillion: number, key: string): number {
  const n = Math.round(usdPerMillion * 1000);
  if (Math.abs(n - usdPerMillion * 1000) > 1e-9) throw new ConfigError(`prices: "${key}" is not a whole number of nano-USD per token`);
  return n;
}

/** Validates the parsed prices.json and converts it to integer nano-USD per token. Missing fields throw. */
export function parsePrices(raw: unknown): Prices {
  if (!isRecord(raw)) throw new ConfigError("prices: not an object");
  const lc = raw["long_context"];
  if (!isRecord(lc)) throw new ConfigError('prices: missing "long_context"');
  const longInputMultiplier = positive(lc, "input_and_cache_multiplier", "long_context.");
  const longOutputMultiplier = positive(lc, "output_multiplier", "long_context.");
  const longThreshold = positive(lc, "threshold_input_tokens", "long_context.");
  const p: Prices = {
    ordinary: nanoPerToken(positive(raw, "ordinary_input", ""), "ordinary_input"),
    cacheRead: nanoPerToken(positive(raw, "cache_read", ""), "cache_read"),
    write30m: nanoPerToken(positive(raw, "cache_write_30m", ""), "cache_write_30m"),
    write12h: nanoPerToken(positive(raw, "cache_write_12h", ""), "cache_write_12h"),
    output: nanoPerToken(positive(raw, "output", ""), "output"),
    longThreshold,
    longInputMultiplier,
    longOutputMultiplier,
  };
  for (const [k, m, base] of [
    ["input", longInputMultiplier, p.write30m],
    ["output", longOutputMultiplier, p.output],
  ] as const) {
    if (!Number.isInteger(m * base)) throw new ConfigError(`prices: long-context ${k} multiplier yields fractional nano-USD`);
  }
  return p;
}

/** Reads and validates `server/config/prices.json`. Call at start-up. */
export function loadPrices(): Prices {
  const text = readFileSync(new URL("../config/prices.json", import.meta.url), "utf8");
  return parsePrices(JSON.parse(text) as unknown);
}

export interface BoundInput {
  bytes: number;
  items: number;
  tools: number;
}

/** Rev 2.2.3 input-token bound: bytes + 1,024 + 32 per input item + 32 per tool. */
export function inputBound({ bytes, items, tools }: BoundInput): number {
  return bytes + 1024 + 32 * items + 32 * tools;
}

const isLong = (inputTokens: number, p: Prices) => inputTokens > p.longThreshold;
const inMult = (tokens: number, p: Prices) => (isLong(tokens, p) ? p.longInputMultiplier : 1);

/** Output price per token for a request whose input is `inputTokens`. */
function outputRate(inputTokens: number, p: Prices): number {
  return isLong(inputTokens, p) ? p.output * p.longOutputMultiplier : p.output;
}

/** Reservation for one dispatch: bound priced at the 30-minute write rate (max per-token rate), plus max output. */
export function reservationNano(bound: number, p: Prices, maxOutputTokens: number = BUDGETS.maxOutputTokens): number {
  return bound * p.write30m * inMult(bound, p) + maxOutputTokens * outputRate(bound, p);
}

/** Attempt-indexed bound schedule of ADR-015 §3.7 (S2): 13,220 + i × 23,400 bytes, 1 + 3i items, 6 tools. */
export function s2Schedule(attempts: number = BUDGETS.maxDispatchAttempts): number[] {
  return Array.from({ length: attempts }, (_, i) =>
    inputBound({ bytes: 13_220 + i * (BUDGETS.maxOutputTokens * 8 + 7_400), items: 1 + 3 * i, tools: 6 }),
  );
}

export interface ScheduleCost {
  /** Conservative upper bound: every input token a 30-minute write. This is the bound used for reservations. */
  upperBoundNano: number;
  /** Reported only: all input at the ordinary rate. */
  ordinaryNano: number;
  /** Reported only: attempt 0 writes its prefix, each later attempt reads the previous prefix and writes the delta. */
  bestCaseNano: number;
}

export function scheduleCost(bounds: readonly number[], p: Prices, maxOutputTokens: number = BUDGETS.maxOutputTokens): ScheduleCost {
  let upper = 0;
  let ordinary = 0;
  let best = 0;
  bounds.forEach((b, i) => {
    const out = maxOutputTokens * outputRate(b, p);
    const m = inMult(b, p);
    upper += b * p.write30m * m + out;
    ordinary += b * p.ordinary * m + out;
    const prev = i === 0 ? 0 : (bounds[i - 1] as number);
    best += prev * p.cacheRead * m + (b - prev) * p.write30m * m + out;
  });
  return { upperBoundNano: upper, ordinaryNano: ordinary, bestCaseNano: best };
}

export const nanoToUsd = (nano: number): number => nano / NANO_PER_USD;
export const usdToNano = (usd: number): number => Math.round(usd * NANO_PER_USD);

/** Ceiling in nano-USD from FAULTLINE_MAX_USD_PER_INVESTIGATION (default 0.12). Invalid values are a start-up error. */
export function resolveCeilingNano(env: Record<string, string | undefined> = process.env): number {
  const raw = env["FAULTLINE_MAX_USD_PER_INVESTIGATION"];
  if (raw === undefined || raw.trim() === "") return usdToNano(BUDGETS.defaultCeilingUsd);
  const usd = Number(raw);
  if (!Number.isFinite(usd) || usd <= 0) throw new ConfigError("FAULTLINE_MAX_USD_PER_INVESTIGATION must be a positive number");
  return usdToNano(usd);
}

export type ReserveResult =
  | { ok: true; reservationNano: number; committedNano: number }
  | { ok: false; reason: "COST_CEILING"; reservationNano: number; committedNano: number; ceilingNano: number };

/**
 * Per-investigation reservation guard. `reserve` must be called before EVERY dispatch, retries included.
 * A reservation is never released here: failed and ambiguous attempts keep theirs. Reconciliation of
 * actual usage (releasing an unused reservation) belongs to the ledger (T4.3).
 */
export class CostGuard {
  private committed = 0;
  constructor(
    readonly ceilingNano: number,
    private readonly prices: Prices,
  ) {}

  get committedNano(): number {
    return this.committed;
  }

  get remainingNano(): number {
    return this.ceilingNano - this.committed;
  }

  reserve(bound: number): ReserveResult {
    const reservation = reservationNano(bound, this.prices);
    if (this.committed + reservation > this.ceilingNano) {
      return { ok: false, reason: "COST_CEILING", reservationNano: reservation, committedNano: this.committed, ceilingNano: this.ceilingNano };
    }
    this.committed += reservation;
    return { ok: true, reservationNano: reservation, committedNano: this.committed };
  }
}
