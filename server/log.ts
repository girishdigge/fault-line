// Structured JSON-line logger (requirement 14.3) that never writes the API key (requirement 13.2).
import { redactSecrets } from "./agent/errors.js";
export type LogFields = Record<string, unknown>;
export interface Logger {
  log(level: "info" | "warn" | "error", event: string, fields?: LogFields): void;
}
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
        line = JSON.stringify({ ts: now().toISOString(), level, event, ...fields }, (_k, v: unknown) => (typeof v === "bigint" ? v.toString() : v));
      } catch {
        line = JSON.stringify({ ts: now().toISOString(), level, event, note: "unserializable fields" });
      }
      write(redact(line));
    },
  };
}
