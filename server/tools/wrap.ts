// Model-text wrapper (requirements 3.4): {call, rows} capped at 3,000 characters and 7,000 bytes,
// shortened with `truncated` and `total_rows`.
import { MAX_MODEL_TEXT_BYTES, MAX_MODEL_TEXT_CHARS, type ToolRow } from "../../shared/tools.js";

export interface WrapCall {
  tool: string;
  arguments: Record<string, unknown>;
}

const fits = (text: string): boolean => text.length <= MAX_MODEL_TEXT_CHARS && Buffer.byteLength(text, "utf8") <= MAX_MODEL_TEXT_BYTES;

export function wrapToolResult(call: WrapCall, rows: readonly ToolRow[], totalRows: number = rows.length, note?: string): string {
  const withNote = (o: Record<string, unknown>): Record<string, unknown> => (note !== undefined && rows.length === 0 ? { ...o, note } : o);
  const full = JSON.stringify(withNote({ call, rows }));
  if (totalRows === rows.length && fits(full)) return full;

  const build = (k: number): string => JSON.stringify({ call, truncated: true, total_rows: totalRows, rows: rows.slice(0, k) });
  // Longest prefix that fits; text length is monotonic in k.
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(build(mid))) lo = mid;
    else hi = mid - 1;
  }
  return build(lo);
}
