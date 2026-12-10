// NX-T3 allocateFirstRing (NX-D§6.3): pure, deterministic, slot-bounded.
import { describe, expect, it } from "vitest";
import { allocateFirstRing, signatureKey, type GroupSignature, type SummaryBucket } from "../../shared/explore/neighbourhood.js";

const mk = (signature: GroupSignature, count: number): SummaryBucket => { const sigKey = signatureKey(signature); return { signature, sigKey, title: sigKey, count }; };
const at = (op: "manufacture" | "pack" | "label" | "analysis" | "api manufacture", lab: string | null, count: number) => mk({ type: "AT", direction: "in", neighbour: "Declaration", facet: { kind: "operation+labeler", operation: op, labeler: lab } }, count);
const reg = mk({ type: "REGISTERED_BY", direction: "out", neighbour: "Organization", facet: null }, 1);
const event = mk({ type: "AFFECTED", direction: "in", neighbour: "Event", facet: null }, 1);

describe("allocateFirstRing", () => {
  it("North Cove shape: registrant and event inline, 5-declaration Fenwal bucket inline, the rest as groups", () => {
    const r = allocateFirstRing([at("pack", "n35", 163), at("manufacture", "n35", 165), at("manufacture", "n47", 5), at("label", "n35", 163), at("analysis", "n35", 191), at("api manufacture", "n35", 26), at("pack", "n35", 1000), event, reg]);
    expect(r.inline.map((b) => b.sigKey)).toEqual([reg.sigKey, event.sigKey, at("manufacture", "n47", 5).sigKey]);
    expect(r.groups).toHaveLength(6);
    expect(r.deferred).toHaveLength(0);
    expect(r.slotsUsed).toBe(7 + 6);
  });
  it("orders manufacture before api manufacture before other operations, then by larger count, then by key", () => {
    const r = allocateFirstRing([at("label", "n1", 50), at("api manufacture", "n1", 40), at("manufacture", "n1", 30), at("manufacture", "n2", 60), at("pack", "n1", 50)]);
    expect(r.groups.map((b) => b.sigKey)).toEqual([at("manufacture", "n2", 1).sigKey, at("manufacture", "n1", 1).sigKey, at("api manufacture", "n1", 1).sigKey, at("label", "n1", 1).sigKey, at("pack", "n1", 1).sigKey]);
  });
  it("synthetic 30 buckets of 100 relationships: 24 groups, 6 deferred", () => {
    const buckets = Array.from({ length: 30 }, (_, i) => at("manufacture", `n${i + 1}`, 100));
    const r = allocateFirstRing(buckets);
    expect(r.groups).toHaveLength(24);
    expect(r.deferred).toHaveLength(6);
    expect(r.inline).toHaveLength(0);
    expect(r.slotsUsed).toBe(24);
  });
  it("an 8-relationship bucket is inline only if it fits; otherwise it becomes a group while a slot remains", () => {
    const small = Array.from({ length: 4 }, (_, i) => at("manufacture", `n${i + 1}`, 8)); // 3 inline = 24 slots? 3 x 8 = 24
    const r = allocateFirstRing(small);
    expect(r.inline).toHaveLength(3);
    expect(r.groups).toHaveLength(0);
    expect(r.deferred).toHaveLength(1);
    const r2 = allocateFirstRing([at("manufacture", "n1", 8), at("manufacture", "n2", 8)], 10);
    expect(r2.inline).toHaveLength(1);
    expect(r2.groups).toHaveLength(1);
    expect(r2.slotsUsed).toBe(9);
  });
  it("is independent of input order and never exceeds the slots", () => {
    const base = Array.from({ length: 40 }, (_, i) => at(i % 3 === 0 ? "manufacture" : "pack", `n${i}`, (i * 7) % 11 + 1));
    const a = allocateFirstRing(base), b = allocateFirstRing([...base].reverse());
    expect(b).toEqual(a);
    expect(a.slotsUsed).toBeLessThanOrEqual(24);
    expect(a.inline.length + a.groups.length + a.deferred.length).toBe(40);
  });
});
