// Selection and hover live outside the graph model (NX-D§6.1): changing them never creates a model, never runs layout.
// Consumers subscribe with useSyncExternalStore(store.subscribe, store.getSnapshot).
export type Selection = { kind: "node" | "edge" | "group"; key: string } | null;
export interface SelectionState { selected: Selection; hovered: string | null }
export interface SelectionStore {
  getSnapshot(): SelectionState;
  subscribe(listener: () => void): () => void;
  select(sel: Selection): void;
  hover(key: string | null): void;
}
const same = (a: Selection, b: Selection): boolean => a === b || (a !== null && b !== null && a.kind === b.kind && a.key === b.key);
export function createSelectionStore(): SelectionStore {
  let state: SelectionState = { selected: null, hovered: null };
  const listeners = new Set<() => void>();
  const set = (next: SelectionState) => { state = next; for (const l of [...listeners]) l(); };
  return {
    getSnapshot: () => state,
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
    select(sel) { if (!same(state.selected, sel)) set({ ...state, selected: sel }); },
    hover(key) { if (state.hovered !== key) set({ ...state, hovered: key }); },
  };
}
