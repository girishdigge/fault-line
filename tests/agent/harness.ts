// Offline harness for the Luna loop tests: a scripted `fetch` injected into the real OpenAI SDK client.
// No key, no network. Every dispatch the SDK or the loop makes is counted here.
import type OpenAI from "openai";
import type { Row } from "../../server/relate/store.js";
import { createLunaClient } from "../../server/agent/client.js";

export const TEST_KEY = "sk-test-DO-NOT-LEAK-0123456789";

export type Step =
  | { kind: "json"; status: number; body: unknown; advanceMs?: number }
  | { kind: "network" }
  | { kind: "hang" };

export interface Scripted {
  client: OpenAI;
  /** Number of fetch dispatches. */
  readonly count: number;
  /** Parsed JSON request bodies, one per dispatch. */
  readonly bodies: Record<string, unknown>[];
  /** Raw JSON request bodies. */
  readonly rawBodies: string[];
  readonly headers: Headers[];
  /** Number of scripted steps not consumed. */
  readonly remaining: number;
}

export function scripted(steps: Step[], onAdvance?: (ms: number) => void): Scripted {
  const bodies: Record<string, unknown>[] = [];
  const rawBodies: string[] = [];
  const headers: Headers[] = [];
  let used = 0;
  const fetchImpl: typeof fetch = async (_url, init) => {
    const raw = typeof init?.body === "string" ? init.body : "";
    rawBodies.push(raw);
    bodies.push(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
    headers.push(new Headers(init?.headers));
    const step = steps[used++];
    if (!step) throw new TypeError("script exhausted: unexpected dispatch");
    if (step.kind === "network") throw new TypeError("fetch failed");
    if (step.kind === "hang") {
      return new Promise<Response>((_res, rej) => {
        const signal = init?.signal;
        const abort = () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }));
        if (signal?.aborted) abort();
        else signal?.addEventListener("abort", abort, { once: true });
      });
    }
    if (step.advanceMs) onAdvance?.(step.advanceMs);
    return new Response(JSON.stringify(step.body), { status: step.status, headers: { "content-type": "application/json" } });
  };
  const client = createLunaClient({ apiKey: TEST_KEY, fetch: fetchImpl });
  return {
    client,
    get count() {
      return bodies.length;
    },
    bodies,
    rawBodies,
    headers,
    get remaining() {
      return steps.length - used;
    },
  };
}

export const USAGE = (inTok = 2000, outTok = 50): Record<string, unknown> => ({
  input_tokens: inTok,
  output_tokens: outTok,
  input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0, cache_write_tokens_details: { ttl_30m_tokens: 0, ttl_12h_tokens: 0 } },
});

export interface Item {
  type: string;
  [k: string]: unknown;
}

let seq = 0;
export function fnCall(name: string, args: unknown, over: Record<string, unknown> = {}): Item {
  const text = typeof args === "string" ? args : JSON.stringify(args);
  seq++;
  return { type: "function_call", id: `fc_${seq}`, call_id: `call_${seq}`, name, arguments: text, status: "completed", ...over };
}

export function response(output: Item[], over: Record<string, unknown> = {}): Record<string, unknown> {
  seq++;
  return { id: `resp_${seq}`, object: "response", model: "gpt-6-luna", status: "completed", output, usage: USAGE(), ...over };
}

export const ok = (body: unknown, advanceMs?: number): Step => ({ kind: "json", status: 200, body, ...(advanceMs ? { advanceMs } : {}) });
export const httpError = (status: number, code: string | null = null, message = "boom"): Step => ({
  kind: "json",
  status,
  body: { error: { message, type: code ?? "server_error", code, param: null } },
});

export const RESOLVE_ARGS = { event_id: "E-HELENE-2024", duns: null, fei: null, address_contains: null };
export const DISCOVER_ARGS = { duns: "059140764", snapshot: "current" };

export const resolveStep = (): Step => ok(response([fnCall("resolve_establishment", RESOLVE_ARGS)]));
export const discoverStep = (): Step => ok(response([fnCall("discover_site_dependencies", DISCOVER_ARGS)]));
export const badArgsStep = (): Step => ok(response([fnCall("discover_site_dependencies", { duns: "x", snapshot: "now" })]));

const unknown = { status: "UNKNOWN" as const, evidence_needed: "operational data is not in the declared network" };
export function validFinding(): Record<string, unknown> {
  const ans = { status: "UNKNOWN", reason: "not established by declared data" };
  return {
    headline: "Declared network only",
    summary: "The declared data shows the label links. It does not show availability.",
    answer_scope: "DECLARED_NETWORK",
    answerability: { declared_network: { status: "ANSWERABLE", reason: "declared rows" }, operational_availability: ans, operational_substitution: ans },
    claims: [],
    highlights: [],
    fact_refs: [],
    limitations: { ownership: unknown, capacity: unknown, inventory: unknown, upstream_supply: unknown, lead_time: unknown, clinical_alternative: unknown },
    caveats: [],
  };
}
export const submitStep = (finding: unknown = validFinding()): Step => ok(response([fnCall("submit_finding", finding)]));

/** A Relate executor stand-in that returns one row per call and counts its calls. */
export function stubExec(): { exec: (id: string, params: unknown, signal: AbortSignal) => Promise<Row[]>; readonly calls: number } {
  let n = 0;
  return {
    exec: async () => {
      n++;
      return [{ n }] as unknown as Row[];
    },
    get calls() {
      return n;
    },
  };
}
