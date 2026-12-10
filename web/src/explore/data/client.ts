// Typed explorer fetchers with one request channel per concern (NX-D§7, F-15).
// Each channel owns one AbortController and a sequence number: a new request aborts that channel's previous one,
// and a response whose sequence is no longer current is dropped. Channels never touch each other.
import * as api from "../api.js";
export const CHANNEL_NAMES = ["search", "graph", "path", "inspector", "aggregates"] as const;
export type ChannelName = (typeof CHANNEL_NAMES)[number];
export type Outcome<T> = { ok: true; value: T } | { ok: false; reason: "stale" };
export class Channel {
  private ctl: AbortController | null = null;
  private seq = 0;
  /** Runs `fn` as the channel's current request. Resolves `{ ok: false }` when superseded, never throws for aborts. */
  async run<T>(fn: (signal: AbortSignal) => Promise<T>): Promise<Outcome<T>> {
    this.ctl?.abort();
    const ctl = new AbortController();
    this.ctl = ctl;
    const mine = ++this.seq;
    try {
      const value = await fn(ctl.signal);
      return mine === this.seq && !ctl.signal.aborted ? { ok: true, value } : { ok: false, reason: "stale" };
    } catch (e) {
      if (mine !== this.seq || ctl.signal.aborted) return { ok: false, reason: "stale" };
      throw e;
    } finally {
      if (this.ctl === ctl && mine === this.seq) this.ctl = null;
    }
  }
  /** Aborts the in-flight request, if any, and invalidates its response. */
  cancel(): void { this.ctl?.abort(); this.ctl = null; this.seq++; }
  get busy(): boolean { return this.ctl !== null; }
}
export type Channels = Record<ChannelName, Channel>;
export const createChannels = (): Channels => ({ search: new Channel(), graph: new Channel(), path: new Channel(), inspector: new Channel(), aggregates: new Channel() });
/** Fetchers bound to a channel set. Each takes the route's own arguments; the channel supplies the signal. */
export function createClient(channels: Channels = createChannels()) {
  return {
    channels,
    search: (q: string) => channels.search.run((s) => api.search(q, s)),
    open: (id: string) => channels.graph.run((s) => api.getNode(id, s)),
    expand: (id: string, o: Parameters<typeof api.expand>[1]) => channels.graph.run((s) => api.expand(id, o, s)),
    findPath: (from: string, to: string) => channels.path.run((s) => api.findPath(from, to, s)),
    node: (id: string) => channels.inspector.run((s) => api.getNode(id, s)),
    site: (id: string) => channels.inspector.run((s) => api.site(id, s)),
    concentration: (offset: number, limit: number) => channels.aggregates.run((s) => api.concentration(offset, limit, s)),
    temporalDocuments: (offset: number, limit: number) => channels.aggregates.run((s) => api.temporalDocuments(offset, limit, s)),
    temporal: (setid: string) => channels.aggregates.run((s) => api.temporal(setid, s)),
  };
}
export type ExploreClient = ReturnType<typeof createClient>;
