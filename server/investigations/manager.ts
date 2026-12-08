// Investigation lifecycle (requirements 12.1-12.5; design §2, §8, §10).
// One active investigation (single-flight lock), a ULID and an AbortController per investigation, a state machine,
// id-tagged SSE events, a trace without bodies or keys, and SIGINT/SIGTERM shutdown.
import type OpenAI from "openai";
import { ulid } from "ulid";
import type { DeterministicPanels } from "../../shared/panels.js";
import { runLoop, type LoopDeps, type LoopResult } from "../agent/loop.js";
import { applyGuardrails } from "../evidence/guardrails.js";
import { buildPanels } from "../evidence/deterministic.js";
import { addEvidencePaths } from "../evidence/graph.js";
import type { Registry } from "../evidence/registry.js";
import { validateFinding } from "../evidence/validate.js";
import { isGuidedId, runGuided, type GuidedId } from "../guided/index.js";
import type { Params, Row } from "../relate/store.js";
import { runTemplate } from "../relate/store.js";
import type { QueryExecutor } from "../tools/run.js";
import { EventLog } from "./sse.js";
import { isTerminal, TraceBuilder, type InvestigationState, type Trace } from "./trace.js";
export type StartRequest = { mode: "guided"; guidedId: string } | { mode: "ai"; question: string };
export type StartResult =
  | { ok: true; id: string }
  | { ok: false; status: 400 | 409 | 503; code: "INVALID_REQUEST" | "INVESTIGATION_ACTIVE" | "SHUTTING_DOWN"; message: string; activeId?: string };
export interface ManagerOptions {
  /** Null when no key is configured: AI starts end in NO_KEY with zero requests. */
  client: OpenAI | null;
  /** Graph query executor; defaults to the open Relate store. */
  exec?: QueryExecutor;
  now?: () => number;
  newId?: () => string;
  /** Extra loop options (prices, ceiling, deadlines). `client`, `signal`, `exec`, `registry` and `onToolResult` are owned by the manager. */
  loop?: Omit<LoopDeps, "client" | "signal" | "exec" | "registry" | "onToolResult">;
}
interface Run {
  id: string;
  mode: "guided" | "ai";
  controller: AbortController;
  log: EventLog;
  trace: TraceBuilder;
  state: InvestigationState;
  cancelRequested: boolean;
  registry: Registry | null;
  settled: Promise<void>;
}
export interface InvestigationInfo {
  id: string;
  mode: "guided" | "ai";
  state: InvestigationState;
  active: boolean;
}
const ABORT_ERROR = (): Error => Object.assign(new Error("cancelled"), { name: "AbortError" });
export class InvestigationManager {
  private readonly runs = new Map<string, Run>();
  private active: Run | null = null;
  private refusing = false;
  private readonly now: () => number;
  private readonly newId: () => string;
  constructor(private readonly opts: ManagerOptions) {
    this.now = opts.now ?? Date.now;
    this.newId = opts.newId ?? ulid;
  }
  get activeId(): string | null {
    return this.active?.id ?? null;
  }
  get isRefusingWork(): boolean {
    return this.refusing;
  }
  /** Starts an investigation, or refuses: 400 invalid, 409 one is already active, 503 shutting down. */
  start(req: StartRequest): StartResult {
    if (this.refusing) return { ok: false, status: 503, code: "SHUTTING_DOWN", message: "server is shutting down" };
    if (this.active) {
      return { ok: false, status: 409, code: "INVESTIGATION_ACTIVE", message: "an investigation is already active", activeId: this.active.id };
    }
    if (req.mode === "guided" && !isGuidedId(req.guidedId)) return { ok: false, status: 400, code: "INVALID_REQUEST", message: "unknown guided investigation" };
    if (req.mode === "ai" && (typeof req.question !== "string" || req.question.trim() === "")) {
      return { ok: false, status: 400, code: "INVALID_REQUEST", message: "question is required" };
    }
    const id = this.newId();
    const run: Run = {
      id, mode: req.mode, controller: new AbortController(), log: new EventLog(id), trace: new TraceBuilder(id, req.mode, this.now),
      state: "RUNNING", cancelRequested: false, registry: null, settled: Promise.resolve(),
    };
    this.runs.set(id, run);
    this.active = run;
    run.trace.addState("RUNNING");
    run.log.emit("state", { state: "RUNNING", reason: null });
    // Detached on purpose: the lock is released inside execute(), whatever happens.
    run.settled = this.execute(run, req).catch(() => undefined);
    return { ok: true, id };
  }
  /** Requests cancellation. Returns false when the id is unknown or already finished. */
  cancel(id: string): boolean {
    const run = this.runs.get(id);
    if (!run || isTerminal(run.state)) return false;
    run.cancelRequested = true;
    run.controller.abort(ABORT_ERROR());
    return true;
  }
  /** Resolves when the investigation has reached a terminal state and released the lock. */
  whenSettled(id: string): Promise<void> {
    return this.runs.get(id)?.settled ?? Promise.resolve();
  }
  info(id: string): InvestigationInfo | null {
    const run = this.runs.get(id);
    return run ? { id, mode: run.mode, state: run.state, active: this.active === run } : null;
  }
  log(id: string): EventLog | null {
    return this.runs.get(id)?.log ?? null;
  }
  /** The investigation's evidence registry (graph elements and rows), once any tool has run. */
  registry(id: string): Registry | null {
    return this.runs.get(id)?.registry ?? null;
  }
  trace(id: string): Trace | null {
    return this.runs.get(id)?.trace.snapshot() ?? null;
  }
  /** Refuses new work, aborts the active investigation and waits for it to settle (requirement 12.5). */
  async shutdown(): Promise<void> {
    this.refusing = true;
    const run = this.active;
    if (!run) return;
    this.cancel(run.id);
    await run.settled;
  }
  // ---- internals ----
  private wrapExec(onRun: (r: { templateId: string; params: Params; ms: number }) => void): QueryExecutor {
    const base: QueryExecutor = this.opts.exec ?? ((t, p, s) => runTemplate(t as never, p, s));
    return async (templateId: string, params: Params, signal: AbortSignal): Promise<Row[]> => {
      const t0 = performance.now();
      try {
        return await base(templateId, params, signal);
      } finally {
        onRun({ templateId, params, ms: Math.round(performance.now() - t0) });
      }
    };
  }
  private panelsOf(registry: Registry): DeterministicPanels | null {
    try {
      return buildPanels(registry);
    } catch {
      return null;
    }
  }
  private async execute(run: Run, req: StartRequest): Promise<void> {
    let last: { templateId: string; params: Params; ms: number } | null = null;
    const exec = this.wrapExec((r) => {
      last = r;
    });
    const takeLast = (): { templateId: string; params: Params; ms: number } | null => {
      const v = last;
      last = null;
      return v;
    };
    let final: { state: InvestigationState; reason: string | null };
    let registry: Registry | null = null;
    let findingPayload: Record<string, unknown> | null = null;
    let summary: string[] | null = null;
    let panels: DeterministicPanels | null = null;
    try {
      if (req.mode === "guided") {
        const g = await runGuided(req.guidedId as GuidedId, {
          signal: run.controller.signal,
          exec,
          onStep: (s) => {
            const q = takeLast();
            const step = {
              call: s.index, tool: s.tool, templateId: q?.templateId ?? null, params: s.args, ok: s.ok, rows: s.rows, ms: q?.ms ?? s.ms, error: s.error,
            };
            run.trace.addStep(step);
            if (!isTerminal(run.state)) run.log.emit("step", { step });
          },
        });
        registry = g.registry;
        run.registry = g.registry;
        panels = g.panels;
        summary = g.summary;
        final = { state: "COMPLETED", reason: null };
      } else {
        const result: LoopResult = await runLoop(req.question, {
          ...this.opts.loop,
          client: this.opts.client,
          exec,
          signal: run.controller.signal,
          onToolResult: (index, reg) => {
            const call = reg.calls[index];
            if (!call) return;
            run.registry = reg;
            const q = takeLast();
            const step = {
              call: index, tool: call.tool, templateId: q?.templateId ?? null, params: call.args, ok: call.ok, rows: call.totalRows,
              ms: q?.ms ?? 0, error: call.error?.code ?? null,
            };
            run.trace.addStep(step);
            run.log.emit("step", { step });
            const p = this.panelsOf(reg);
            if (p) run.log.emit("panel", { panels: p, incomplete: true });
          },
        });
        registry = result.registry;
        run.registry = result.registry;
        run.trace.setRequests(result.requests, result.ledger);
        final = { state: result.state, reason: result.reason };
        if (result.finding && result.state === "COMPLETED") {
          findingPayload = {
            narrativeState: "COMPLETED",
            incomplete: false,
            finding: {
              validated: validateFinding(result.finding, result.registry),
              guarded: applyGuardrails(result.finding),
              headline: result.finding.headline,
              summary: result.finding.summary,
              caveats: result.finding.caveats,
              factRefs: result.finding.fact_refs,
            },
          };
        }
        if (result.detail) final = { ...final, reason: result.reason ?? result.detail };
      }
    } catch (e) {
      final = run.cancelRequested || (e as { name?: string }).name === "AbortError" ? { state: "CANCELLED", reason: "ABORTED" } : { state: "ERROR_INTERNAL", reason: "INTERNAL" };
    }
    // A cancel that arrived before the terminal state wins: partial results are labelled incomplete.
    if (run.cancelRequested) final = { state: "CANCELLED", reason: final.reason ?? "CANCELLED" };
    const incomplete = final.state !== "COMPLETED";
    if (registry && !run.cancelRequested && final.state !== "CANCELLED") {
      // Deterministic evidence-path query for the graph (server/evidence/graph.ts). Never shown to the model.
      try {
        await addEvidencePaths(registry, exec, run.controller.signal);
      } catch {
        // The graph stays limited to what is already in the registry.
      }
    }
    if (registry) {
      panels = panels ?? this.panelsOf(registry);
      if (panels) run.log.emit("panel", { panels, incomplete });
    }
    if (findingPayload && !incomplete) run.log.emit("finding", findingPayload);
    else run.log.emit("finding", { narrativeState: final.state, incomplete, finding: null, summary });
    run.state = final.state;
    run.trace.addState(final.state, final.reason);
    run.log.emit("state", { state: final.state, reason: final.reason });
    run.log.emit("done", { state: final.state, reason: final.reason, trace: run.trace.snapshot() });
    if (this.active === run) this.active = null;
  }
}
/** Minimal process surface, so tests can drive shutdown without signalling the test runner. */
export interface ShutdownProcess {
  on(signal: "SIGINT" | "SIGTERM", handler: () => void): unknown;
  exit(code: number): void;
}
/** On SIGINT or SIGTERM: refuse new work, abort the active investigation, then exit 0 (requirement 12.5). */
export function installShutdownHandlers(
  manager: InvestigationManager,
  proc: ShutdownProcess = process as unknown as ShutdownProcess,
  onShutdown?: () => Promise<void> | void,
): () => Promise<void> {
  let shutting: Promise<void> | null = null;
  const run = (): Promise<void> => {
    shutting ??= (async () => {
      try {
        await manager.shutdown();
        await onShutdown?.();
      } finally {
        proc.exit(0);
      }
    })();
    return shutting;
  };
  proc.on("SIGINT", () => void run());
  proc.on("SIGTERM", () => void run());
  return run;
}
