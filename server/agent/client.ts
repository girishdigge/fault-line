// OpenAI Responses client and request body (requirements 4.1, 4.4, 4.7, 4.8; design §6).
// API-key authentication only. SDK retries are disabled on the client AND on every request, so every dispatch is ours.
import OpenAI from "openai";
import type { ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { BUDGETS } from "../config/budgets.js";
import { MODEL, REASONING_EFFORT } from "../config/models.js";
import type { FunctionToolDef } from "./tool-defs.js";

export type FetchLike = typeof globalThis.fetch;

export interface ClientOptions {
  apiKey: string;
  /** Injected for tests. Defaults to the platform fetch. */
  fetch?: FetchLike;
  baseURL?: string;
}

export function createLunaClient(opts: ClientOptions): OpenAI {
  return new OpenAI({
    apiKey: opts.apiKey,
    maxRetries: 0,
    timeout: BUDGETS.requestTimeoutMs,
    ...(opts.fetch ? { fetch: opts.fetch } : {}),
    ...(opts.baseURL ? { baseURL: opts.baseURL } : {}),
  });
}

export type InputItem = Record<string, unknown>;

export interface RequestBody {
  model: typeof MODEL;
  instructions: string;
  input: InputItem[];
  tools: readonly FunctionToolDef[];
  tool_choice: "auto" | { type: "function"; name: "submit_finding" };
  store: false;
  parallel_tool_calls: false;
  include: ["reasoning.encrypted_content"];
  reasoning: { effort: typeof REASONING_EFFORT };
  max_output_tokens: number;
}

/** Fields that must never appear in a request (requirement 4.8). */
export const FORBIDDEN_BODY_KEYS = ["prompt_cache_options", "prompt_cache_retention", "service_tier", "background"] as const;

export function buildRequestBody(args: { instructions: string; input: InputItem[]; tools: readonly FunctionToolDef[]; forceSubmit: boolean }): RequestBody {
  return {
    model: MODEL,
    instructions: args.instructions,
    input: args.input,
    tools: args.tools,
    tool_choice: args.forceSubmit ? { type: "function", name: "submit_finding" } : "auto",
    store: false,
    parallel_tool_calls: false,
    include: ["reasoning.encrypted_content"],
    reasoning: { effort: REASONING_EFFORT },
    max_output_tokens: BUDGETS.maxOutputTokens,
  };
}

export interface RequestOptions {
  maxRetries: 0;
  timeout: number;
  signal: AbortSignal;
}

export function requestOptions(signal: AbortSignal, timeout: number): RequestOptions {
  return { maxRetries: 0, timeout, signal };
}

/** One Responses API dispatch. The caller classifies thrown errors. */
export async function dispatch(client: OpenAI, body: RequestBody, options: RequestOptions): Promise<unknown> {
  return client.responses.create(body as unknown as ResponseCreateParamsNonStreaming, options);
}

/** Builds the client from the environment, or returns null when no key is configured (AI mode "not configured"). */
export function createClientFromEnv(env: Record<string, string | undefined> = process.env, fetch?: FetchLike): OpenAI | null {
  const apiKey = env["OPENAI_API_KEY"];
  if (apiKey === undefined || apiKey.trim() === "") return null;
  return createLunaClient({ apiKey, ...(fetch ? { fetch } : {}) });
}
