// Selection focus and stable element objects (DS-D§7). Pure: no React, so tests can import it.
// A selection changes only the className of the focused elements; CSS (design/graph.css) dims the rest. Element objects are cached
// per id, so React Flow and the memoised node components skip every element whose inputs did not change.
import type { ExploreEdge } from "../../../../shared/explore.js";
export interface Focus {
  /** The node whose neighbourhood stays lit: the selected node, else the hovered one. Null when only a relationship is selected. */
  active: string | null;
  /** Nodes kept at full opacity besides `active`: its neighbours and the two ends of the selected relationship. */
  hood: ReadonlySet<string>;
  /** Relationships kept at full opacity: those touching `active`, and the selected relationship. */
  lit: ReadonlySet<string>;
}
/** Null when nothing is selected or hovered, so nothing is dimmed. */
export function focusOf(edges: readonly ExploreEdge[], s: { selectedNode: string | null; selectedEdge: string | null; hovered: string | null }): Focus | null {
  const active = s.selectedNode ?? s.hovered;
  if (!active && !s.selectedEdge) return null;
  const hood = new Set<string>(), lit = new Set<string>();
  for (const e of edges) {
    if (e.key === s.selectedEdge || (active !== null && (e.source === active || e.target === active))) { hood.add(e.source); hood.add(e.target); lit.add(e.key); }
  }
  if (active) hood.delete(active);
  return { active, hood, lit };
}
/** CSS hooks of DS-D§7: `sel` for the active node, `hood` for the rest of its neighbourhood. Undefined (no class) otherwise. */
export const nodeClass = (key: string, f: Focus | null): string | undefined => (!f ? undefined : key === f.active ? "sel" : f.hood.has(key) ? "hood" : undefined);
/** A drawn group stays lit while its parent does. */
export const groupClass = (parent: string, f: Focus | null): string | undefined => (f && (parent === f.active || f.hood.has(parent)) ? "hood" : undefined);
export const edgeClass = (key: string, f: Focus | null): string | undefined => (f?.lit.has(key) ? "lit" : undefined);
/**
 * Per-id object cache. `get` returns the object built for `id` in the previous pass while every dependency is identical (Object.is);
 * otherwise it builds a new one. `sweep` ends a pass and forgets ids that were not requested, so removed elements are not retained.
 */
export class ElementCache<T> {
  private prev = new Map<string, { deps: readonly unknown[]; value: T }>();
  private next = new Map<string, { deps: readonly unknown[]; value: T }>();
  get(id: string, deps: readonly unknown[], build: () => T): T {
    const p = this.next.get(id) ?? this.prev.get(id);
    const hit = p !== undefined && p.deps.length === deps.length && p.deps.every((d, i) => Object.is(d, deps[i]));
    const entry = hit ? p : { deps, value: build() };
    this.next.set(id, entry);
    return entry.value;
  }
  sweep(): void { this.prev = this.next; this.next = new Map(); }
}
/** `prev` when it holds the same elements in the same order, so an unchanged list keeps its identity. */
export function sameList<T>(prev: readonly T[] | null, next: readonly T[]): readonly T[] {
  return prev !== null && prev.length === next.length && prev.every((x, i) => x === next[i]) ? prev : next;
}
