// Bounded Luna loop (design §6, §8; requirements 4.1-4.12). One model, no fallback, no SDK retries.
// Counters (ADR-015 §3.4): dispatch attempts <= 8 (absolute), tool executions <= 6, argument repairs <= 2, submits <= 1.
import type OpenAI from "openai";
import { FindingV2 } from "../../shared/finding-v2.js";
import { MODEL_TOOL_NAMES, type ToolFailure, type ToolResult } from "../../shared/tools.js";
import { BUDGETS } from "../config/budgets.js";
import { Registry } from "../evidence/registry.js";
import { runTemplate } from "../relate/store.js";
import { modelTextFor, runTool, type QueryExecutor } from "../tools/run.js";
import { buildRequestBody, dispatch, requestOptions, type InputItem } from "./client.js";
import { inputBound, loadPrices, resolveCeilingNano, type Prices } from "./cost.js";
import { classifyError, type ClassifiedError, type ProviderErrorState } from "./errors.js";
import { CostLedger, type LedgerState, type LedgerSummary } from "./ledger.js";
import { SYSTEM_PROMPT, TOOL_DEFS, type FunctionToolDef } from "./tool-defs.js";

export type LoopState =
  | "COMPLETED"
  | "NARRATIVE_INCOMPLETE"
  | "NARRATIVE_INVALID"
  | "BUDGET_EXHAUSTED"
  | "TIMED_OUT"
  | "COST_CEILING"
  | "COST_OVERRUN"
  | "CANCELLED"
  | "NO_KEY"
  | ProviderErrorState;

export interface Counters {
  /** Every outbound dispatch, including the manual retry and every repair dispatch. */
  attempts: number;
  /** Manual 5xx retries (0 or 1). Each also consumed an attempt. */
  retries: number;
  tools: number;
  repairs: number;
  submits: number;
}

export interface RequestRecord {
  attempt: number;
  /** Model value returned by the API (requirement 4.5). */
  model: string | null;
  ms: number;
  outcome: "OK" | "ERROR";
  errorKind: string | null;
  responseStatus: string | null;
  ledgerState: LedgerState;
  costNano: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  forcedSubmit: boolean;
}

export interface LoopResult {
  state: LoopState;
  reason: string | null;
  detail: string | null;
  finding: FindingV2 | null;
  registry: Registry;
  counters: Counters;
  requests: RequestRecord[];
  ledger: LedgerSummary;
  error: ClassifiedError | null;
  elapsedMs: number;
}

export interface LoopDeps {
  /** Null when no key is configured: the loop makes zero requests and returns NO_KEY. */
  client: OpenAI | null;
  prices?: Prices;
  ceilingNano?: number;
  /** Graph query executor; defaults to the open Relate store. */
  exec?: QueryExecutor;
  now?: () => number;
  requestTimeoutMs?: number;
  deadlineMs?: number;
  instructions?: string;
  tools?: readonly FunctionToolDef[];
  signal?: AbortSignal;
  registry?: Registry;
  /** Called after each tool result is added to the registry, so panels can stream as rows arrive. */
  onToolResult?: (callIndex: number, registry: Registry) => void;
}

type Json = Record<string, unknown>;
const isRecord = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const isModelTool = (name: string): boolean => (MODEL_TOOL_NAMES as readonly string[]).includes(name);

function parseJson(text: unknown): { ok: true; value: unknown } | { ok: false } {
  if (typeof text !== "string") return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

interface ResponseView {
  model: string | null;
  status: string | null;
  output: Json[];
  usage: unknown;
}

function viewOf(raw: unknown): ResponseView {
  const r = isRecord(raw) ? raw : {};
  const output = Array.isArray(r["output"]) ? (r["output"] as unknown[]).filter(isRecord) : [];
  return {
    model: typeof r["model"] === "string" ? r["model"] : null,
    status: typeof r["status"] === "string" ? r["status"] : null,
    output,
    usage: r["usage"],
  };
}

export async function runLoop(question: string, deps: LoopDeps): Promise<LoopResult> {
  const now = deps.now ?? Date.now;
  const start = now();
  const prices = deps.prices ?? loadPrices();
  const ledger = new CostLedger(deps.ceilingNano ?? resolveCeilingNano(), prices);
  const registry = deps.registry ?? new Registry();
  const exec = deps.exec ?? runTemplate;
  const requestTimeoutMs = deps.requestTimeoutMs ?? BUDGETS.requestTimeoutMs;
  const deadlineMs = deps.deadlineMs ?? BUDGETS.investigationDeadlineMs;
  const instructions = deps.instructions ?? SYSTEM_PROMPT;
  const tools = deps.tools ?? TOOL_DEFS;
  const signal = deps.signal ?? new AbortController().signal;
  const counters: Counters = { attempts: 0, retries: 0, tools: 0, repairs: 0, submits: 0 };
  const requests: RequestRecord[] = [];

  const finish = (
    state: LoopState,
    reason: string | null = null,
    extra: { detail?: string; finding?: FindingV2; error?: ClassifiedError } = {},
  ): LoopResult => ({
    state,
    reason,
    detail: extra.detail ?? null,
    finding: extra.finding ?? null,
    registry,
    counters: { ...counters },
    requests,
    ledger: ledger.summary(),
    error: extra.error ?? null,
    elapsedMs: now() - start,
  });

  const client = deps.client;
  if (client === null) return finish("NO_KEY", "OPENAI_API_KEY not configured");
  const input: InputItem[] = [{ role: "user", content: question }];

  for (;;) {
    if (signal.aborted) return finish("CANCELLED");
    const elapsed = now() - start;
    if (elapsed >= deadlineMs) return finish("TIMED_OUT");
    if (counters.attempts >= BUDGETS.maxDispatchAttempts) return finish("BUDGET_EXHAUSTED", "ATTEMPTS_EXHAUSTED");

    // The last slot is forced to submit_finding. A manual retry that lands on it is forced too.
    const forced = counters.attempts === BUDGETS.maxDispatchAttempts - 1;
    const body = buildRequestBody({ instructions, input, tools, forceSubmit: forced });
    const bound = inputBound({ bytes: Buffer.byteLength(JSON.stringify(body), "utf8"), items: input.length, tools: tools.length });
    const attempt = counters.attempts + 1;
    const opened = ledger.open(attempt, bound);
    if (!opened.ok) {
      return opened.reason === "STOPPED" ? finish("COST_OVERRUN", opened.stoppedBy) : finish("COST_CEILING", "RESERVATION_EXCEEDS_CEILING");
    }
    counters.attempts++;

    const timeout = Math.max(1, Math.min(requestTimeoutMs, deadlineMs - elapsed));
    const t0 = now();
    const record: RequestRecord = {
      attempt, model: null, ms: 0, outcome: "OK", errorKind: null, responseStatus: null, ledgerState: "OPEN",
      costNano: null, inputTokens: null, outputTokens: null, forcedSubmit: forced,
    };
    requests.push(record);

    let raw: unknown;
    try {
      raw = await dispatch(client, body, requestOptions(signal, timeout));
    } catch (e) {
      const c = classifyError(e);
      ledger.fail(attempt, c.ambiguous || c.kind === "ABORTED");
      record.ms = now() - t0;
      record.outcome = "ERROR";
      record.errorKind = c.kind;
      record.ledgerState = ledger.entry(attempt)?.state ?? "FAILED";
      if (c.state === "CANCELLED" || signal.aborted) return finish("CANCELLED", c.kind, { error: c });
      if (c.kind === "TIMEOUT" && now() - start >= deadlineMs) return finish("TIMED_OUT", c.kind, { error: c });
      if (c.retryable && counters.retries === 0 && counters.attempts < BUDGETS.maxDispatchAttempts) {
        counters.retries++;
        continue;
      }
      return finish(c.state as ProviderErrorState, c.kind, { error: c, detail: c.message });
    }

    const view = viewOf(raw);
    record.ms = now() - t0;
    record.model = view.model;
    record.responseStatus = view.status;
    const ledgerState = ledger.complete(attempt, view.usage);
    const entry = ledger.entry(attempt);
    record.ledgerState = ledgerState;
    record.costNano = entry?.actualNano ?? null;
    record.inputTokens = entry?.usage?.inputTokens ?? null;
    record.outputTokens = entry?.usage?.output ?? null;
    if (ledger.stopped !== null) return finish("COST_OVERRUN", ledger.stopped);

    // Completeness gate (ADR-015 §3.3 step 1): terminal; nothing is sent back; no repair.
    const calls = view.output.filter((i) => i["type"] === "function_call");
    if (view.status !== "completed") return finish("NARRATIVE_INCOMPLETE", "OUTER_STATUS_NOT_COMPLETED", { detail: String(view.status) });
    const badItem = calls.find((c) => c["status"] !== "completed");
    if (badItem) return finish("NARRATIVE_INCOMPLETE", "ITEM_STATUS_NOT_COMPLETED", { detail: String(badItem["status"]) });
    if (calls.some((c) => !parseJson(c["arguments"]).ok)) return finish("NARRATIVE_INCOMPLETE", "ARGUMENTS_UNPARSEABLE");
    if (calls.length === 0) return finish("NARRATIVE_INVALID", "NO_FINDING");

    input.push(...view.output);
    for (const call of calls) {
      const name = typeof call["name"] === "string" ? call["name"] : "";
      // Requirement 12.2: cancellation is checked between tool calls, before the next tool starts.
      if (signal.aborted) return finish("CANCELLED", "ABORTED_BETWEEN_TOOLS");
      const callId = typeof call["call_id"] === "string" ? call["call_id"] : "";
      const parsed = parseJson(call["arguments"]);
      const args: unknown = parsed.ok ? parsed.value : null;

      if (name === "submit_finding") {
        counters.submits++;
        const f = FindingV2.safeParse(args);
        if (!f.success) return finish("NARRATIVE_INVALID", "FINDING_SCHEMA_INVALID", { detail: f.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
        return finish("COMPLETED", null, { finding: f.data });
      }

      let result: ToolResult;
      let argsRecord: Json = isRecord(args) ? args : {};
      if (isModelTool(name) && counters.tools >= BUDGETS.maxToolExecutions) {
        const failure: ToolFailure = {
          ok: false,
          tool: name,
          error: { code: "TOOL_BUDGET_EXHAUSTED", message: `tool execution budget of ${BUDGETS.maxToolExecutions} is used; call submit_finding now`, issues: [] },
        };
        result = failure;
      } else {
        try {
          result = await runTool(name, args, signal, exec);
        } catch {
          return finish("CANCELLED", "ABORTED_DURING_TOOL");
        }
        if (result.ok) argsRecord = result.args;
        if (!result.ok && result.error.code === "INVALID_ARGUMENTS") {
          if (counters.repairs >= BUDGETS.maxArgumentRepairs) {
            registry.add(result, modelTextFor(result), argsRecord);
            return finish("NARRATIVE_INVALID", "ARGUMENT_REPAIRS_EXHAUSTED");
          }
          counters.repairs++;
        } else if (isModelTool(name)) {
          counters.tools++;
        }
      }
      const text = modelTextFor(result);
      const index = registry.add(result, text, argsRecord);
      input.push({ type: "function_call_output", call_id: callId, output: text });
      deps.onToolResult?.(index, registry);
    }
  }
}
