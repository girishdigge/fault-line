// NX-T3 group-signature grammar (NX-D§3): strict parse, canonical round trip.
import { describe, expect, it } from "vitest";
import { OPERATIONS, parseSignature, signatureKey, type GroupSignature } from "../../shared/explore/neighbourhood.js";

describe("signature grammar", () => {
  it("parses each facet form", () => {
    expect(parseSignature("t=AT;d=in;l=Declaration;op=api-manufacture;lab=n35")).toEqual({ ok: true, signature: { type: "AT", direction: "in", neighbour: "Declaration", facet: { kind: "operation+labeler", operation: "api manufacture", labeler: "n35" } } });
    expect(parseSignature("t=AT;d=in;l=Declaration;op=pack;lab=none")).toMatchObject({ ok: true, signature: { facet: { kind: "operation+labeler", labeler: null } } });
    expect(parseSignature("t=DECLARES;d=out;l=Declaration;op=manufacture")).toMatchObject({ ok: true, signature: { facet: { kind: "operation", value: "manufacture" } } });
    expect(parseSignature("t=LABELED_BY;d=in;l=LabelVersion;cur=0")).toMatchObject({ ok: true, signature: { facet: { kind: "current", value: false } } });
    expect(parseSignature("t=AFFECTED;d=in;l=Event")).toMatchObject({ ok: true, signature: { facet: null } });
  });
  it("rejects unknown tokens, out-of-enum values, repeats, wrong order and facets that do not fit the triple", () => {
    const bad = [
      "", "t=AT", "t=AT;d=in", "T=AT;d=in;l=Declaration", "t=AT;d=in;l=Declaration;x=1", "t=AT;t=AT;d=in;l=Declaration", "d=in;t=AT;l=Declaration",
      "t=BOGUS;d=in;l=Declaration", "t=AT;d=up;l=Declaration", "t=AT;d=in;l=Bogus", "t=AT;d=in;l=Declaration;op=bogus;lab=none", "t=AT;d=in;l=Declaration;op=pack",
      "t=AT;d=in;l=Declaration;op=pack;lab=x5", "t=AT;d=in;l=Declaration;lab=none", "t=DECLARES;d=out;l=Declaration;op=pack;lab=none", "t=LABELED_BY;d=in;l=LabelVersion;cur=2",
      "t=LABELED_BY;d=in;l=LabelVersion;op=pack", "t=CONTAINS;d=in;l=Product;cur=1", "t=AT;d=out;l=Declaration;op=pack;lab=none", "t=AT;d=in;l=Declaration;op=pack;lab=n1;cur=1", "t=AT;d=in;l=Declaration;" + "x".repeat(200),
    ];
    for (const s of bad) expect(parseSignature(s).ok, s).toBe(false);
  });
  it("round-trips every valid signature to its canonical key (exhaustive over operations and labelers)", () => {
    const sigs: GroupSignature[] = [];
    for (const op of OPERATIONS) {
      for (const labeler of [null, "n0", "n35", "n999999999"]) sigs.push({ type: "AT", direction: "in", neighbour: "Declaration", facet: { kind: "operation+labeler", operation: op, labeler } });
      sigs.push({ type: "DECLARES", direction: "out", neighbour: "Declaration", facet: { kind: "operation", value: op } });
      sigs.push({ type: "FOR", direction: "in", neighbour: "Declaration", facet: { kind: "operation", value: op } });
    }
    for (const value of [true, false]) sigs.push({ type: "LABELED_BY", direction: "in", neighbour: "LabelVersion", facet: { kind: "current", value } });
    for (const s of sigs) {
      const key = signatureKey(s);
      const p = parseSignature(key);
      expect(p.ok && signatureKey(p.signature) === key && JSON.stringify(p.signature) === JSON.stringify(s), key).toBe(true);
    }
  });
});
