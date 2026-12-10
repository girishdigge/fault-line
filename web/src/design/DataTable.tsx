import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Checkbox } from "./Checkbox";
export type SortDir = "ascending" | "descending";
export interface SortState { key: string; dir: SortDir }
export interface Column<T> {
  key: string;
  header: string;
  /** Cell content; defaults to the row value at `key`. */
  render?: (row: T) => ReactNode;
  /** Sort value; defaults to the row value at `key`. */
  sortValue?: (row: T) => string | number | null;
  sortable?: boolean;
  /** Right-aligned, tabular numerals. */
  numeric?: boolean;
}
export interface DataTableProps<T> {
  /** Required: the table's accessible name and visible caption. */
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Controlled sort; omit for internal state. */
  sort?: SortState | null;
  onSortChange?: (next: SortState | null) => void;
  /** Row selection with a checkbox column. Omit `selectedKeys` to disable. */
  selectedKeys?: ReadonlySet<string>;
  onSelectionChange?: (next: Set<string>) => void;
  /** CSS max-height of the scroll area, so the header can stick. */
  maxHeight?: string;
  className?: string;
}
const NEXT: Record<string, SortDir | null> = { none: "ascending", ascending: "descending", descending: null };
function valueOf<T>(c: Column<T>, row: T): string | number | null {
  if (c.sortValue) return c.sortValue(row);
  const v = (row as Record<string, unknown>)[c.key];
  return typeof v === "number" || typeof v === "string" ? v : v == null ? null : String(v);
}
function compare(a: string | number | null, b: string | number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "en", { numeric: true });
}
export function DataTable<T>({ caption, columns, rows, rowKey, sort, onSortChange, selectedKeys, onSelectionChange, maxHeight, className }: DataTableProps<T>) {
  const [inner, setInner] = useState<SortState | null>(null);
  const active = sort !== undefined ? sort : inner;
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === active?.key);
    if (!col || !active) return rows;
    const sign = active.dir === "ascending" ? 1 : -1;
    return [...rows].sort((x, y) => sign * compare(valueOf(col, x), valueOf(col, y)));
  }, [rows, columns, active]);
  const toggle = (key: string) => {
    const state = active?.key === key ? active.dir : "none";
    const dir = NEXT[state] ?? null;
    const next = dir ? { key, dir } : null;
    if (sort === undefined) setInner(next);
    onSortChange?.(next);
  };
  const selectable = selectedKeys !== undefined;
  const allKeys = sorted.map(rowKey);
  const allSelected = selectable && allKeys.length > 0 && allKeys.every((k) => selectedKeys.has(k));
  const someSelected = selectable && allKeys.some((k) => selectedKeys.has(k));
  const setSel = (keys: string[], on: boolean) => {
    const next = new Set(selectedKeys);
    for (const k of keys) { if (on) next.add(k); else next.delete(k); }
    onSelectionChange?.(next);
  };
  return (
    <div className={cn("ds-table-wrap", className)} {...(maxHeight ? { style: { maxHeight } } : {})}>
      <table className="ds-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {selectable ? (
              <th scope="col" className="w-8">
                <Checkbox aria-label="Select all rows" checked={allSelected ? true : someSelected ? "indeterminate" : false} onCheckedChange={(v) => setSel(allKeys, v === true)} />
              </th>
            ) : null}
            {columns.map((c) => {
              const state = active?.key === c.key ? active.dir : "none";
              const Icon = state === "ascending" ? ArrowUp : state === "descending" ? ArrowDown : ArrowUpDown;
              return (
                <th key={c.key} scope="col" data-numeric={c.numeric ? "true" : undefined} className={c.numeric ? "ds-th-numeric" : undefined} {...(c.sortable ? { "aria-sort": state } : {})}>
                  {c.sortable ? (
                    <button type="button" className="ds-sort" onClick={() => toggle(c.key)}>
                      {c.header}
                      <Icon aria-hidden="true" size={12} />
                    </button>
                  ) : c.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const k = rowKey(row);
            const on = selectable && selectedKeys.has(k);
            return (
              <tr key={k} data-selected={on ? "true" : undefined} {...(selectable ? { "aria-selected": on } : {})}>
                {selectable ? <td><Checkbox aria-label={`Select row ${k}`} checked={on} onCheckedChange={(v) => setSel([k], v === true)} /></td> : null}
                {columns.map((c) => (
                  <td key={c.key} data-numeric={c.numeric ? "true" : undefined}>{c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? "")}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
