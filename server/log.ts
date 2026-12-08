// Structured JSON-line logger (requirement 14.3) that never writes the API key (requirement 13.2).
import { redactSecrets } from "./agent/errors.js";
import type { EventLog } from "./investigations/sse.js";
export type LogFields = Record<string, unknown>;
export interface Logger {
  log(level: "info" | "warn" | "error", event: string, fields?: LogFields): void;
}
/** Field names that may carry request bodies, model text or credentials; they are dropped, never logged. */
const FORBIDDEN_FIELDS = new Set([
  "body", "request", "request_body", "requestbody", "input", "instructions", "prompt", "messages", "output", "response", "response_body",
  "arguments", "headers", "authorization", "apikey", "api_key", "key", "token", "secret", "text", "content",
]);
export function stripForbidden(fields: LogFields): LogFields {
  const out: LogFields = {};
  for (const [k, v] of Object.entries(fields)) if (!FORBIDDEN_FIELDS.has(k.toLowerCase())) out[k] = v;
  return out;
}
const NANO_PER_USD = 1_000_000_000;
/** Nano-USD to USD, rounded to 9 decimals; null stays null. */
export const nanoToUsd = (nano: number | null | undefined): number | null => (typeof nano === "number" ? Math.round(nano) / NANO_PER_USD : null);
/** Redacts the configured key (exact match) and any key-shaped string. */
export function makeRedactor(secrets: readonly (string | null | undefined)[]): (text: string) => string {
  const exact = secrets.filter((s): s is string => typeof s === "string" && s.length >= 4);
  return (text) => {
    let out = text;
    for (const s of exact) out = out.split(s).join("[redacted]");
    return redactSecrets(out);
  };
}
export function createLogger(opts: { secrets?: readonly (string | null | undefined)[]; write?: (line: string) => void; now?: () => Date } = {}): Logger {
  const redact = makeRedactor(opts.secrets ?? []);
  const write = opts.write ?? ((line: string) => void process.stdout.write(`${line}\n`));
  const now = opts.now ?? (() => new Date());
  return {
    log(level, event, fields = {}) {
      let line: string;
      try {
        line = JSON.stringify({ ts: now().toISOString(), level, event, ...stripForbidden(fields) }, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v));
      } catch {
        line = JSON.stringify({ ts: now().toISOString(), level, event, note: "unserializable fields" });
      }
      write(redact(line));
    },
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
/**
 * Logs an investigation's events as JSON lines (design §12): one `tool` line per step (a Relate error is a warn line),
 * one `model` line per request in the final trace, a `cost` line, and a final `state` line.
 * Only counts, durations, ids and states are written: never request bodies, model text or a key.
 */
export function attachInvestigationLogging(logger: Logger, investigationId: string, events: Pick<EventLog, "subscribe">): () => void {
  return events.subscribe((e) => {
    let p: unknown;
    try {
      p = JSON.parse(e.data);
    } catch {
      return;
    }
    if (!isRecord(p)) return;
    if (e.event === "step" && isRecord(p["step"])) {
      const s = p["step"];
      const ok = s["ok"] === true;
      logger.log(ok ? "info" : "warn", "step", {
        investigation_id: investigationId, kind: "tool", tool: str(s["tool"]), ms: num(s["ms"]), rows: num(s["rows"]), state: ok ? "OK" : "ERROR",
        ...(ok ? {} : { error: str(s["error"]) }),
      });
    }
    if (e.event === "done") {
      const trace = isRecord(p["trace"]) ? p["trace"] : {};
      const reqs = Array.isArray(trace["requests"]) ? trace["requests"] : [];
      for (const r of reqs) {
        if (!isRecord(r)) continue;
        logger.log(r["outcome"] === "ERROR" ? "warn" : "info", "model_request", {
          investigation_id: investigationId, kind: "model", tool: null, ms: num(r["ms"]), rows: null,
          tokens_in: num(r["inputTokens"]), tokens_out: num(r["outputTokens"]), usd: nanoToUsd(num(r["costNano"])), state: str(r["ledgerState"]),
          attempt: num(r["attempt"]), model: str(r["model"]), error_kind: str(r["errorKind"]),
        });
      }
      const c = trace["cost"];
      if (isRecord(c)) {
        logger.log("info", "cost", {
          investigation_id: investigationId, kind: "cost", usd: nanoToUsd(num(c["reconciledActualNano"])),
          reserved_usd: nanoToUsd(num(c["reservedLiabilityNano"])), unclassified_usd: nanoToUsd(num(c["unclassifiedNano"])), remaining_usd: nanoToUsd(num(c["remainingNano"])),
        });
      }
      logger.log("info", "investigation_done", { investigation_id: investigationId, kind: "state", state: str(p["state"]), reason: str(p["reason"]) });
    }
  });
}
