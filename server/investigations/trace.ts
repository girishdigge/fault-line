// Per-investigation trace (requirement 12.4; design §8, §12). Holds tool, template id, parameters, row counts,
// ms, request usage and states. It never holds request or response bodies, model text or a key.
import { redactSecrets } from "../agent/errors.js";
import type { RequestRecord } from "../agent/loop.js";
import type { LedgerSummary } from "../agent/ledger.js";
export type InvestigationState =
  | "RUNNING"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_KEY"
  | "NARRATIVE_INCOMPLETE"
  | "NARRATIVE_INVALID"
  | "BUDGET_EXHAUSTED"
  | "TIMED_OUT"
  | "COST_CEILING"
  | "COST_OVERRUN"
  | "ERROR_AUTH"
  | "ERROR_PROVIDER"
  | "ERROR_RATE_LIMIT"
  | "ERROR_QUOTA"
  | "ERROR_BAD_REQUEST"
  | "ERROR_AMBIGUOUS"
  | "ERROR_INTERNAL";
export const TERMINAL_STATES: readonly InvestigationState[] = [
  "COMPLETED", "CANCELLED", "NO_KEY", "NARRATIVE_INCOMPLETE", "NARRATIVE_INVALID", "BUDGET_EXHAUSTED", "TIMED_OUT",
  "COST_CEILING", "COST_OVERRUN", "ERROR_AUTH", "ERROR_PROVIDER", "ERROR_RATE_LIMIT", "ERROR_QUOTA", "ERROR_BAD_REQUEST",
  "ERROR_AMBIGUOUS", "ERROR_INTERNAL",
];
export const isTerminal = (s: InvestigationState): boolean => s !== "RUNNING";
export interface TraceStepRecord {
  /** Registry call index. */
  call: number;
  tool: string;
  /** Template id; equal to the tool name for the five graph tools. Null when no query ran (invalid arguments). */
  templateId: string | null;
  params: Record<string, unknown>;
  ok: boolean;
  /** Total rows the query returned (before the 200-row registry cap). */
  rows: number;
  ms: number;
  error: string | null;
}
export interface TraceStateRecord {
  state: InvestigationState;
  reason: string | null;
  at: number;
}
export interface TraceRequestRecord {
  attempt: number;
  model: string | null;
  ms: number;
  outcome: "OK" | "ERROR";
  errorKind: string | null;
  responseStatus: string | null;
  ledgerState: string;
  costNano: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  forcedSubmit: boolean;
}
export interface TraceCost {
  ceilingNano: number;
  reservedLiabilityNano: number;
  reconciledActualNano: number;
  unclassifiedNano: number;
  remainingNano: number;
}
export interface Trace {
  id: string;
  mode: "guided" | "ai";
  steps: TraceStepRecord[];
  requests: TraceRequestRecord[];
  states: TraceStateRecord[];
  cost: TraceCost | null;
}
export class TraceBuilder {
  private readonly steps: TraceStepRecord[] = [];
  private requests: TraceRequestRecord[] = [];
  private readonly states: TraceStateRecord[] = [];
  private cost: TraceCost | null = null;
  constructor(
    private readonly id: string,
    private readonly mode: "guided" | "ai",
    private readonly now: () => number,
  ) {}
  addState(state: InvestigationState, reason: string | null = null): void {
    this.states.push({ state, reason, at: this.now() });
  }
  addStep(step: TraceStepRecord): void {
    this.steps.push(step);
  }
  setRequests(requests: readonly RequestRecord[], ledger: LedgerSummary): void {
    this.requests = requests.map((r) => ({
      attempt: r.attempt, model: r.model, ms: r.ms, outcome: r.outcome, errorKind: r.errorKind, responseStatus: r.responseStatus,
      ledgerState: r.ledgerState, costNano: r.costNano, inputTokens: r.inputTokens, outputTokens: r.outputTokens, forcedSubmit: r.forcedSubmit,
    }));
    this.cost = {
      ceilingNano: ledger.ceilingNano,
      reservedLiabilityNano: ledger.reservedLiabilityNano,
      reconciledActualNano: ledger.reconciledActualNano,
      unclassifiedNano: ledger.unclassifiedNano,
      remainingNano: ledger.remainingNano,
    };
  }
  /** A deep copy, with anything key-shaped redacted. */
  snapshot(): Trace {
    const t: Trace = {
      id: this.id, mode: this.mode, steps: this.steps, requests: this.requests, states: this.states, cost: this.cost,
    };
    return JSON.parse(redactSecrets(JSON.stringify(t))) as Trace;
  }
}
