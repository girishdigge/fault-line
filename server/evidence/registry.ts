// Per-investigation registry (requirements 5.1, 10.1). Every tool result is stored by call index (0-based, in
// execution order) and row index, with the exact text sent to the model. Relate node and relationship values
// found in rows go into an element store keyed by elementId; nothing else may become a graph element.
import { MAX_REGISTRY_ROWS, type GraphToolName, type ToolFailure, type ToolResult, type ToolRow } from "../../shared/tools.js";
import type { GraphNodeValue, GraphRelationshipValue } from "../relate/values.js";

export type GraphElement = GraphNodeValue | GraphRelationshipValue;

export interface ElementLocation {
  call: number;
  row: number;
  field: string;
}

export interface RegistryCall {
  index: number;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  rows: ToolRow[];
  totalRows: number;
  rowsCapped: boolean;
  /** Exact text sent to the model for this call. */
  modelText: string;
  error: ToolFailure["error"] | null;
}

export type CellResult = { ok: true; value: unknown } | { ok: false; reason: string };

function isElement(v: unknown): v is GraphElement {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (o["kind"] === "node" || o["kind"] === "relationship") && typeof o["elementId"] === "string";
}

export class Registry {
  readonly calls: RegistryCall[] = [];
  private readonly elementMap = new Map<string, { element: GraphElement; at: ElementLocation }>();

  /** Stores a tool result and returns its call index. Failures are kept (with no rows) so the trace is complete. */
  add(result: ToolResult, modelText: string, argsIfFailed: Record<string, unknown> = {}): number {
    const index = this.calls.length;
    if (result.ok) {
      this.calls.push({
        index, tool: result.tool, args: result.args, ok: true, rows: result.rows, totalRows: result.totalRows,
        rowsCapped: result.rowsCapped, modelText, error: null,
      });
      result.rows.forEach((row, r) => {
        for (const [field, value] of Object.entries(row)) this.collect(value, { call: index, row: r, field });
      });
    } else {
      this.calls.push({
        index, tool: result.tool, args: argsIfFailed, ok: false, rows: [], totalRows: 0, rowsCapped: false, modelText,
        error: result.error,
      });
    }
    return index;
  }

  /**
   * Records a deterministic server-side query that is not a model tool (e.g. the evidence-path query of graph.ts).
   * Its text is never sent to the model, so `modelText` is empty.
   */
  addDeterministic(tool: string, args: Record<string, unknown>, rows: ToolRow[]): number {
    const index = this.calls.length;
    const kept = rows.slice(0, MAX_REGISTRY_ROWS);
    this.calls.push({ index, tool, args, ok: true, rows: kept, totalRows: rows.length, rowsCapped: rows.length > kept.length, modelText: "", error: null });
    kept.forEach((row, r) => {
      for (const [field, value] of Object.entries(row)) this.collect(value, { call: index, row: r, field });
    });
    return index;
  }
  private collect(value: unknown, at: ElementLocation): void {
    if (Array.isArray(value)) {
      for (const v of value) this.collect(v, at);
    } else if (isElement(value)) {
      if (!this.elementMap.has(value.elementId)) this.elementMap.set(value.elementId, { element: value, at });
    }
  }

  getCall(call: number): RegistryCall | undefined {
    return Number.isInteger(call) ? this.calls[call] : undefined;
  }

  getRow(call: number, row: number): ToolRow | undefined {
    return Number.isInteger(row) && row >= 0 ? this.getCall(call)?.rows[row] : undefined;
  }

  /** Successful calls of one tool, in order. */
  callsOf(tool: GraphToolName): RegistryCall[] {
    return this.calls.filter((c) => c.ok && c.tool === tool);
  }

  /**
   * Addresses one cell: call / row / field, plus `element` when the field holds an array.
   * An array field needs an in-range element index; any other field needs `element === null`.
   */
  resolveCell(call: number, row: number, field: string, element: number | null): CellResult {
    const r = this.getRow(call, row);
    if (!r) return { ok: false, reason: `no row ${row} in call ${call}` };
    if (!Object.hasOwn(r, field)) return { ok: false, reason: `no field ${field} in call ${call} row ${row}` };
    const value = r[field];
    if (Array.isArray(value)) {
      if (element === null || !Number.isInteger(element) || element < 0 || element >= value.length) {
        return { ok: false, reason: `field ${field} is an array; element ${String(element)} is not an index into it` };
      }
      return { ok: true, value: value[element] };
    }
    if (element !== null) return { ok: false, reason: `field ${field} is not an array; element must be null` };
    return { ok: true, value };
  }

  /** Relate nodes and relationships returned by tools, by elementId. */
  getElement(elementId: string): GraphElement | undefined {
    return this.elementMap.get(elementId)?.element;
  }

  elementLocation(elementId: string): ElementLocation | undefined {
    return this.elementMap.get(elementId)?.at;
  }

  get elements(): GraphElement[] {
    return [...this.elementMap.values()].map((e) => e.element);
  }
}
