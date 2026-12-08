// SSE hook. Every event passes through the store's id check, so an event whose id differs from `currentId` is discarded.
import { useEffect } from "react";
import { applyEvent, getState, isEventName, EVENT_NAMES_LIST } from "./store";

/** Parses and applies one raw SSE message. Returns whether it was accepted. */
export function acceptMessage(name: string, dataText: string): boolean {
  if (!isEventName(name)) return false;
  let data: unknown;
  try {
    data = JSON.parse(dataText);
  } catch {
    return false;
  }
  return applyEvent(name, data);
}

/** Opens the event stream for `id`; closes it when the id is no longer current or the run is done. */
export function useInvestigationEvents(id: string | null): void {
  useEffect(() => {
    if (!id) return;
    const source = new EventSource(`/api/investigations/${encodeURIComponent(id)}/events`);
    const handlers = EVENT_NAMES_LIST.map((name) => {
      const h = (e: MessageEvent<string>): void => {
        if (getState().currentId !== id) {
          source.close();
          return;
        }
        acceptMessage(name, e.data);
        if (name === "done") source.close();
      };
      source.addEventListener(name, h as EventListener);
      return [name, h] as const;
    });
    return () => {
      for (const [name, h] of handlers) source.removeEventListener(name, h as EventListener);
      source.close();
    };
  }, [id]);
}
