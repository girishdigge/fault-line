// Per-investigation cost ledger (requirements 4.6, 4.11, 4.12; design §6.1; ADR-015 §3.8).
// Each dispatched request contributes exactly ONE amount to `committed`: its reservation while OPEN, FAILED,
// AMBIGUOUS or UNCLASSIFIED, or its actual cost once RECONCILED (or OVERRUN). A transition replaces, never adds.
// The ceiling is an application reservation limit, not a provider invoice cap.
import { BUDGETS } from "../config/budgets.js";
import { reservationNano, type Prices } from "./cost.js";
import { reconcileUsage, type UsageOk } from "./usage.js";

export type LedgerState = "OPEN" | "FAILED" | "AMBIGUOUS" | "UNCLASSIFIED" | "RECONCILED" | "OVERRUN";
export type StopReason = "RESERVATION_OVERRUN" | "BOUND_VIOLATED";

export interface LedgerEntry {
  id: number;
  state: LedgerState;
  reservedNano: number;
  actualNano: number | null;
  inputBound: number;
  maxOutput: number;
  overrunNano: number;
  reasons: string[];
  usage: UsageOk | null;
}

export type OpenResult =
  | { ok: true; reservationNano: number }
  | { ok: false; reason: "STOPPED"; stoppedBy: StopReason; reservationNano: number }
  | { ok: false; reason: "COST_CEILING"; reservationNano: number };

export interface LedgerSummary {
  ceilingNano: number;
  committedNano: number;
  reservedLiabilityNano: number;
  reconciledActualNano: number;
  unclassifiedNano: number;
  remainingNano: number;
  stopped: StopReason | null;
  requests: LedgerEntry[];
}

const LIABILITY: readonly LedgerState[] = ["OPEN", "FAILED", "AMBIGUOUS", "UNCLASSIFIED"];
const ACTUAL: readonly LedgerState[] = ["RECONCILED", "OVERRUN"];

export class CostLedger {
  private readonly entries = new Map<number, LedgerEntry>();
  private stopReason: StopReason | null = null;

  constructor(
    readonly ceilingNano: number,
    private readonly prices: Prices,
  ) {}

  get stopped(): StopReason | null {
    return this.stopReason;
  }
  get requests(): LedgerEntry[] {
    return [...this.entries.values()];
  }
  entry(id: number): LedgerEntry | undefined {
    return this.entries.get(id);
  }
  private sum(states: readonly LedgerState[], pick: (e: LedgerEntry) => number): number {
    let total = 0;
    for (const e of this.entries.values()) if (states.includes(e.state)) total += pick(e);
    return total;
  }
  get reservedLiabilityNano(): number {
    return this.sum(LIABILITY, (e) => e.reservedNano);
  }
  get reconciledActualNano(): number {
    return this.sum(ACTUAL, (e) => e.actualNano ?? 0);
  }
  get unclassifiedNano(): number {
    return this.sum(["UNCLASSIFIED"], (e) => e.reservedNano);
  }
  get committedNano(): number {
    return this.reservedLiabilityNano + this.reconciledActualNano;
  }
  get remainingNano(): number {
    return this.ceilingNano - this.committedNano;
  }

  /** Reserves before a dispatch. Refused after an overrun, or when committed + reservation would exceed the ceiling. */
  open(id: number, inputBound: number, maxOutput: number = BUDGETS.maxOutputTokens): OpenResult {
    if (this.entries.has(id)) throw new Error(`ledger: request ${id} already open`);
    const reservation = reservationNano(inputBound, this.prices, maxOutput);
    if (this.stopReason !== null) return { ok: false, reason: "STOPPED", stoppedBy: this.stopReason, reservationNano: reservation };
    if (this.committedNano + reservation > this.ceilingNano) return { ok: false, reason: "COST_CEILING", reservationNano: reservation };
    this.entries.set(id, {
      id, state: "OPEN", reservedNano: reservation, actualNano: null, inputBound, maxOutput, overrunNano: 0, reasons: [], usage: null,
    });
    return { ok: true, reservationNano: reservation };
  }

  private openEntry(id: number): LedgerEntry {
    const e = this.entries.get(id);
    if (!e || e.state !== "OPEN") throw new Error(`ledger: request ${id} is not open`);
    return e;
  }

  /** A request that errored: it keeps its full reservation. Ambiguous = timeout or network error. */
  fail(id: number, ambiguous = false): void {
    this.openEntry(id).state = ambiguous ? "AMBIGUOUS" : "FAILED";
  }

  /** Reconciles reported usage. UNCLASSIFIED keeps the reservation; OVERRUN stops further dispatch. */
  complete(id: number, usage: unknown): LedgerState {
    const e = this.openEntry(id);
    const r = reconcileUsage(usage, this.prices);
    if (r.kind === "UNCLASSIFIED") {
      e.state = "UNCLASSIFIED";
      e.reasons = r.reasons;
      return e.state;
    }
    e.actualNano = r.costNano;
    e.usage = r;
    const boundViolated = r.inputTokens > e.inputBound || r.output > e.maxOutput;
    if (r.costNano > e.reservedNano || boundViolated) {
      e.state = "OVERRUN";
      e.overrunNano = Math.max(0, r.costNano - e.reservedNano);
      this.stopReason = r.costNano > e.reservedNano ? "RESERVATION_OVERRUN" : "BOUND_VIOLATED";
    } else {
      e.state = "RECONCILED";
    }
    return e.state;
  }

  summary(): LedgerSummary {
    return {
      ceilingNano: this.ceilingNano,
      committedNano: this.committedNano,
      reservedLiabilityNano: this.reservedLiabilityNano,
      reconciledActualNano: this.reconciledActualNano,
      unclassifiedNano: this.unclassifiedNano,
      remainingNano: this.remainingNano,
      stopped: this.stopReason,
      requests: this.requests.map((e) => ({ ...e, reasons: [...e.reasons] })),
    };
  }
}
