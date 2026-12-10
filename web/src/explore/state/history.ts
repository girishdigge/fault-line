// Undo/redo over immutable snapshots (NX-D§6.1). Snapshots share unchanged records because actions copy on write.
export const HISTORY_LIMIT = 50;
export interface Entry<T> { label: string; model: T }
export interface History<T> { past: readonly Entry<T>[]; present: Entry<T>; future: readonly Entry<T>[] }
export const createHistory = <T>(model: T, label = "Start"): History<T> => ({ past: [], present: { label, model }, future: [] });
/** Records a new present. Pushing the reference-equal model (a refused or no-op action) changes nothing. Clears the redo stack. */
export function push<T>(h: History<T>, label: string, model: T): History<T> {
  if (h.present.model === model) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: { label, model }, future: [] };
}
export function undo<T>(h: History<T>): History<T> {
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future].slice(0, HISTORY_LIMIT) };
}
export function redo<T>(h: History<T>): History<T> {
  const next = h.future[0];
  if (!next) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: h.future.slice(1) };
}
export const canUndo = <T>(h: History<T>): boolean => h.past.length > 0;
export const canRedo = <T>(h: History<T>): boolean => h.future.length > 0;
