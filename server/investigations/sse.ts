// Id-tagged SSE events (requirement 12.3; design §8, §10). Every payload carries the investigation id.
// The SSE `id:` line is `<investigationId>:<seq>` so a client can resume with Last-Event-ID.
import { redactSecrets } from "../agent/errors.js";
export const SSE_EVENT_NAMES = ["panel", "step", "finding", "state", "done"] as const;
export type SseEventName = (typeof SSE_EVENT_NAMES)[number];
export interface SseEvent {
  /** 1-based sequence within the investigation. */
  seq: number;
  event: SseEventName;
  /** JSON text of the payload; it always contains `"id"`. Key-shaped strings are redacted. */
  data: string;
}
export type SseListener = (e: SseEvent) => void;
/** Append-only event log with replay, so a late subscriber still sees the whole investigation. */
export class EventLog {
  private readonly events: SseEvent[] = [];
  private readonly listeners = new Set<SseListener>();
  constructor(readonly investigationId: string) {}
  get all(): readonly SseEvent[] {
    return this.events;
  }
  emit(event: SseEventName, payload: Record<string, unknown>): SseEvent {
    const e: SseEvent = {
      seq: this.events.length + 1,
      event,
      data: redactSecrets(JSON.stringify({ ...payload, id: this.investigationId })),
    };
    this.events.push(e);
    for (const l of [...this.listeners]) l(e);
    return e;
  }
  /** Replays events with seq > afterSeq, then delivers live ones. Returns an unsubscribe function. */
  subscribe(listener: SseListener, afterSeq = 0): () => void {
    for (const e of this.events) if (e.seq > afterSeq) listener(e);
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
export function formatSse(investigationId: string, e: SseEvent): string {
  return `id: ${investigationId}:${e.seq}\nevent: ${e.event}\ndata: ${e.data}\n\n`;
}
/** Parses a Last-Event-ID header for this investigation; anything else (including another id) is 0. */
export function resumeSeq(investigationId: string, lastEventId: string | null | undefined): number {
  if (!lastEventId) return 0;
  const i = lastEventId.lastIndexOf(":");
  if (i < 0 || lastEventId.slice(0, i) !== investigationId) return 0;
  const n = Number(lastEventId.slice(i + 1));
  return Number.isInteger(n) && n > 0 ? n : 0;
}
/** A byte stream for an HTTP response. It closes after the `done` event, or when the consumer cancels. */
export function sseStream(log: EventLog, afterSeq = 0): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      // Resuming after `done` has nothing left to deliver: close instead of waiting forever.
      if (log.all.some((e) => e.event === "done" && e.seq <= afterSeq)) {
        closed = true;
        controller.close();
        return;
      }
      unsubscribe = log.subscribe((e) => {
        if (closed) return;
        controller.enqueue(enc.encode(formatSse(log.investigationId, e)));
        if (e.event === "done") {
          closed = true;
          controller.close();
        }
      }, afterSeq);
    },
    cancel() {
      unsubscribe?.();
    },
  });
}
