// Environment parsing (requirement 13.1). Only five variables are read; anything else in the environment is ignored.
import { z } from "zod";
import { BUDGETS } from "./budgets.js";
export const ENV_VARS = ["OPENAI_API_KEY", "FAULTLINE_PORT", "FAULTLINE_HOST", "FAULTLINE_STORE", "FAULTLINE_MAX_USD_PER_INVESTIGATION"] as const;
export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_PORT = 5174;
export interface Config {
  /** Held in process memory only. Null when unset or blank: AI mode is "not-configured". */
  apiKey: string | null;
  host: string;
  port: number;
  /** Null means the packaged store (data/faultline.rl). */
  storePath: string | null;
  maxUsdPerInvestigation: number;
}
const blank = (v: string | undefined): string | undefined => (v === undefined || v.trim() === "" ? undefined : v.trim());
const Schema = z.object({
  port: z.coerce.number().int().min(1).max(65535),
  host: z.string().min(1),
  maxUsd: z.coerce.number().positive().max(100),
});
export class EnvError extends Error {
  readonly code = "INVALID_ENV";
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}
/** Parses the five allowed variables. Error messages name the variable, never its value. */
export function parseEnv(env: Record<string, string | undefined> = process.env): Config {
  const parsed = Schema.safeParse({
    port: blank(env["FAULTLINE_PORT"]) ?? DEFAULT_PORT,
    host: blank(env["FAULTLINE_HOST"]) ?? DEFAULT_HOST,
    maxUsd: blank(env["FAULTLINE_MAX_USD_PER_INVESTIGATION"]) ?? BUDGETS.defaultCeilingUsd,
  });
  if (!parsed.success) {
    const names: Record<string, string> = { port: "FAULTLINE_PORT", host: "FAULTLINE_HOST", maxUsd: "FAULTLINE_MAX_USD_PER_INVESTIGATION" };
    const bad = [...new Set(parsed.error.issues.map((i) => names[String(i.path[0])] ?? "environment"))];
    throw new EnvError(`invalid value for ${bad.join(", ")}`);
  }
  return {
    apiKey: blank(env["OPENAI_API_KEY"]) ?? null,
    host: parsed.data.host,
    port: parsed.data.port,
    storePath: blank(env["FAULTLINE_STORE"]) ?? null,
    maxUsdPerInvestigation: parsed.data.maxUsd,
  };
}
/** USD to integer nano-USD, the ledger's unit. */
export const usdToNano = (usd: number): number => Math.round(usd * 1e9);
