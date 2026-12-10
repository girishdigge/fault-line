// NX-T1 (g): per-channel abort and stale-response dropping; channels are independent (F-15).
import { describe, expect, it } from "vitest";
import { Channel, createChannels } from "../../web/src/explore/data/client.js";
import { canonicalParams, exploreKey } from "../../web/src/explore/data/queries.js";
/** A request that settles only when told to, and rejects with AbortError when its signal aborts. */
function controlled<T>(signal: AbortSignal) {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; signal.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))); });
  return { promise, resolve };
}
describe("Channel", () => {
  it("a new request aborts the previous one on the same channel", async () => {
    const ch = new Channel();
    let first!: AbortSignal;
    const a = ch.run((s) => { first = s; return controlled<string>(s).promise; });
    const b = ch.run(async () => "second");
    expect(first.aborted).toBe(true);
    expect(await a).toEqual({ ok: false, reason: "stale" });
    expect(await b).toEqual({ ok: true, value: "second" });
  });
  it("drops a stale response even when the request ignores its signal", async () => {
    const ch = new Channel();
    let release!: (v: string) => void;
    const slow = ch.run(() => new Promise<string>((r) => { release = r; }));
    const fast = ch.run(async () => "fresh");
    release("old");
    expect(await slow).toEqual({ ok: false, reason: "stale" });
    expect(await fast).toEqual({ ok: true, value: "fresh" });
  });
  it("real errors of the current request propagate; errors of a superseded request are dropped", async () => {
    const ch = new Channel();
    await expect(ch.run(async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    let fail!: (e: Error) => void;
    const old = ch.run(() => new Promise<string>((_, rej) => { fail = rej; }));
    const cur = ch.run(async () => "ok");
    fail(new Error("late"));
    expect(await old).toEqual({ ok: false, reason: "stale" });
    expect((await cur).ok).toBe(true);
  });
  it("cancel aborts the in-flight request and invalidates its response", async () => {
    const ch = new Channel();
    const r = controlled<string>(new AbortController().signal);
    let sig!: AbortSignal;
    const p = ch.run((s) => { sig = s; return r.promise; });
    expect(ch.busy).toBe(true);
    ch.cancel();
    expect(sig.aborted).toBe(true);
    r.resolve("x");
    expect(await p).toEqual({ ok: false, reason: "stale" });
    expect(ch.busy).toBe(false);
  });
});
describe("channels never cancel each other (F-15)", () => {
  it("a request on every other channel survives a new request on one channel", async () => {
    const ch = createChannels();
    const signals = new Map<string, AbortSignal>();
    const pending = (["graph", "path", "inspector", "aggregates"] as const).map((name) => {
      let release!: () => void;
      const p = ch[name].run((s) => { signals.set(name, s); return new Promise<string>((r) => { release = () => r(name); }); });
      return { name, p, release: () => release() };
    });
    await ch.search.run(async () => "a");
    await ch.search.run(async () => "b");
    for (const { name } of pending) expect(signals.get(name)?.aborted).toBe(false);
    pending.forEach((x) => x.release());
    for (const { name, p } of pending) expect(await p).toEqual({ ok: true, value: name });
  });
  it("inspector and graph requests overlap and both deliver", async () => {
    const ch = createChannels();
    const g = ch.graph.run(async () => { await Promise.resolve(); return "graph"; });
    const i = ch.inspector.run(async () => "inspector");
    expect(await g).toEqual({ ok: true, value: "graph" });
    expect(await i).toEqual({ ok: true, value: "inspector" });
  });
});
describe("query keys", () => {
  it("are canonical and include the store hash", () => {
    expect(canonicalParams({ b: 2, a: ["y", "x"], c: undefined })).toEqual([["a", "x,y"], ["b", "2"]]);
    expect(exploreKey("group", { b: 1, a: 2 }, "abc")).toEqual(exploreKey("group", { a: 2, b: 1 }, "abc"));
    expect(exploreKey("group", { a: 1 }, "abc")).not.toEqual(exploreKey("group", { a: 1 }, "def"));
  });
});
