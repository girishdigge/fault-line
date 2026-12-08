// Client store with the stale-result guard (requirement 12.3; design §8).
// `currentId` is the only investigation whose events and query results may render.
// Cancel and new-start both bump it BEFORE any request is sent; events for any other id are discarded.
import { useSyncExternalStore } from "react";
import type { DeterministicPanels } from "../../../shared/panels";
import { readTrace, type TraceView } from "../trace/trace-view";
import type { GraphEdge, GraphNode } from "../graph/graph-view";

export interface StepView {
  call: number;
  tool: string;
  ok: boolean;
  rows: number;
  ms: number;
  error: string | null;
}

/**
 * What the user has selected for inspection. The inspector (web/src/inspector) reads this.
 */
export type Selection =
  | { kind: "product"; ndc: string }
  | { kind: "declaration"; id: string }
  | { kind: "labelVersion"; setid: string; version: number | null }
  | { kind: "organisation"; duns: string }
  | GraphSelection;
/** A node or relationship clicked in the evidence graph. Carries the registry element as returned by the graph route. */
export interface GraphSelection {
  kind: "graphElement";
  elementId: string;
  /** Role title (nodes) or relationship type (edges). */
  title: string;
  element: GraphNode | GraphEdge;
  /** Display labels of the stored start and end nodes; null for nodes. */
  direction: { start: string; end: string } | null;
}
export type RunStatus = "idle" | "starting" | "running" | "done" | "cancelled";

export interface WorkbenchState {
  /** null while idle, or between a bump and the server's reply. */
  currentId: string | null;
  /** Incremented by every bump; lets a late start reply recognise that it is out of date. */
  generation: number;
  status: RunStatus;
  /** Server investigation state (RUNNING, COMPLETED, CANCELLED, ERROR_*, NARRATIVE_*). */
  runState: string | null;
  reason: string | null;
  steps: StepView[];
  panels: DeterministicPanels | null;
  panelsIncomplete: boolean;
  /** Raw `finding` event payload (rendered by the finding panel in task 7.2). */
  finding: Record<string, unknown> | null;
  /** Current inspection target. Cleared by every start and cancel, so it never outlives its investigation. */
  selection: Selection | null;
  /** Requests and ledger figures from the `done` event (design §6.1); null until the run ends. */
  trace: TraceView | null;
  /** Product names loaded on demand from inspect_product_declaration rows, keyed by NDC. Absent means "name not loaded". */
  productNames: Record<string, string>;
}

const initial: WorkbenchState = {
  currentId: null,
  generation: 0,
  status: "idle",
  runState: null,
  reason: null,
  steps: [],
  panels: null,
  panelsIncomplete: false,
  finding: null,
  selection: null,
  trace: null,
  productNames: {},
};

let state: WorkbenchState = initial;
const listeners = new Set<() => void>();

function set(patch: Partial<WorkbenchState>): void {
  state = { ...state, ...patch };
  for (const l of [...listeners]) l();
}

export const getState = (): WorkbenchState => state;
export const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useWorkbench = (): WorkbenchState => useSyncExternalStore(subscribe, getState, getState);

/** Test-only reset. */
export function resetStore(): void {
  state = { ...initial, generation: state.generation + 1 };
  for (const l of [...listeners]) l();
}

/** New start: bumps currentId (to null) and clears everything from the previous run. Returns the generation to pass to `attachId`. */
export function beginStart(): number {
  const generation = state.generation + 1;
  set({ ...initial, generation, status: "starting" });
  return generation;
}

/** Binds the server-issued id, but only when no later bump happened. Returns false when the reply is stale. */
export function attachId(generation: number, id: string): boolean {
  if (state.generation !== generation) return false;
  set({ currentId: id, status: "running", runState: "RUNNING" });
  return true;
}

/** Start failed (409, 400, network): back to idle unless something newer happened. */
export function abortStart(generation: number): void {
  if (state.generation === generation) set({ ...initial, generation });
}

/** Cancel: bumps currentId first and returns the id to cancel on the server. Partial panels stay, marked incomplete. */
export function beginCancel(): string | null {
  const previous = state.currentId;
  set({ currentId: null, generation: state.generation + 1, status: "cancelled", runState: "CANCELLED", panelsIncomplete: true, selection: null });
  return previous;
}

export function select(selection: Selection | null): void {
  set({ selection });
}
/** Stores a loaded name only while `id` is still the current investigation. Returns false when the result is stale. */
export function setProductName(id: string, ndc: string, name: string): boolean {
  if (state.currentId !== id) return false;
  set({ productNames: { ...state.productNames, [ndc]: name } });
  return true;
}
export type EventName = "panel" | "step" | "finding" | "state" | "done";
const EVENT_NAMES: readonly EventName[] = ["panel", "step", "finding", "state", "done"];
export const EVENT_NAMES_LIST = EVENT_NAMES;
export const isEventName = (v: string): v is EventName => (EVENT_NAMES as readonly string[]).includes(v);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Applies one SSE event. Returns false (and changes nothing) when its id is not `currentId`. */
export function applyEvent(name: EventName, data: unknown): boolean {
  if (!isRecord(data) || typeof data["id"] !== "string" || data["id"] !== state.currentId) return false;
  switch (name) {
    case "step": {
      const s = data["step"];
      if (!isRecord(s)) return true;
      const step: StepView = {
        call: Number(s["call"] ?? state.steps.length),
        tool: String(s["tool"] ?? "unknown"),
        ok: s["ok"] === true,
        rows: Number(s["rows"] ?? 0),
        ms: Number(s["ms"] ?? 0),
        error: typeof s["error"] === "string" ? s["error"] : null,
      };
      set({ steps: [...state.steps, step] });
      return true;
    }
    case "panel": {
      const p = data["panels"];
      if (isRecord(p)) set({ panels: p as unknown as DeterministicPanels, panelsIncomplete: data["incomplete"] === true });
      return true;
    }
    case "finding":
      set({ finding: data });
      return true;
    case "state":
    case "done": {
      const runState = typeof data["state"] === "string" ? data["state"] : state.runState;
      const reason = typeof data["reason"] === "string" ? data["reason"] : null;
      set({ runState, reason, ...(name === "done" ? { status: "done" as const, trace: readTrace(data["trace"]) } : {}) });
      return true;
    }
  }
}
