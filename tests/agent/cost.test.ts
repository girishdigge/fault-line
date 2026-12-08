// T4.1: cost bound and reservation guard. Requirements 4.6, 4.10-4.12. Offline; no API calls.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  ConfigError,
  CostGuard,
  inputBound,
  loadPrices,
  nanoToUsd,
  parsePrices,
  reservationNano,
  resolveCeilingNano,
  s2Schedule,
  scheduleCost,
  usdToNano,
} from "../../server/agent/cost.js";

const prices = loadPrices();
const rawPrices = JSON.parse(readFileSync(new URL("../../server/config/prices.json", import.meta.url), "utf8")) as Record<string, unknown>;

describe("prices", () => {
  it("converts to integer nano-USD per token", () => {
    expect(prices).toMatchObject({ ordinary: 100, cacheRead: 10, write30m: 125, write12h: 250, output: 500, longThreshold: 272000 });
  });
  it("carries source URLs and the 2026-12-07 date", () => {
    expect(rawPrices["retrieved"]).toBe("2026-12-07");
    expect((rawPrices["sources"] as { url: string }[]).every((s) => s.url.startsWith("https://"))).toBe(true);
  });
  it.each(["ordinary_input", "cache_read", "cache_write_30m", "cache_write_12h", "output", "long_context"])("missing %s is a start-up error", (key) => {
    const copy = { ...rawPrices };
    delete copy[key];
    expect(() => parsePrices(copy)).toThrow(ConfigError);
  });
  it("missing long-context field is a start-up error", () => {
    expect(() => parsePrices({ ...rawPrices, long_context: { threshold_input_tokens: 272000 } })).toThrow(ConfigError);
  });
});

describe("bound", () => {
  it("is bytes + 1,024 + 32/item + 32/tool", () => {
    expect(inputBound({ bytes: 1000, items: 2, tools: 3 })).toBe(1000 + 1024 + 64 + 96);
  });
});

describe("COST-01/02 schedule figures", () => {
  const bounds = s2Schedule();
  const c = scheduleCost(bounds, prices);
  it("derives the Rev 2.2.3 per-attempt bounds", () => {
    expect(bounds).toEqual([14468, 37964, 61460, 84956, 108452, 131948, 155444, 178940]);
  });
  it("COST-01 upper bound is $0.104704", () => {
    expect(c.upperBoundNano).toBe(104_704_000);
    expect(nanoToUsd(c.upperBoundNano)).toBeCloseTo(0.104704, 9);
  });
  it("COST-02 ordinary is $0.085363 and best case $0.036314, reported not used as bound", () => {
    expect(Math.round(c.ordinaryNano / 1000)).toBe(85_363);
    expect(Math.round(c.bestCaseNano / 1000)).toBe(36_314);
    expect(new CostGuard(usdToNano(0.1), prices).reserve(bounds[0] as number).ok).toBe(true);
    expect(c.upperBoundNano).toBeGreaterThan(c.ordinaryNano);
  });
});

describe("COST-03/04 reservation guard", () => {
  const bounds = s2Schedule();
  it("default ceiling 0.12 admits all 8 attempts", () => {
    const g = new CostGuard(resolveCeilingNano({}), prices);
    for (const b of bounds) expect(g.reserve(b).ok).toBe(true);
    expect(g.committedNano).toBe(104_704_000);
  });
  it("ceiling 0.10 refuses the 8th attempt and commits nothing for it", () => {
    const g = new CostGuard(usdToNano(0.1), prices);
    for (const b of bounds.slice(0, 7)) expect(g.reserve(b).ok).toBe(true);
    const before = g.committedNano;
    const r = g.reserve(bounds[7] as number);
    expect(r).toMatchObject({ ok: false, reason: "COST_CEILING" });
    expect(g.committedNano).toBe(before);
  });
  it("a retry (same body) passes the check again and keeps both reservations", () => {
    const g = new CostGuard(usdToNano(0.12), prices);
    const b = bounds[0] as number;
    expect(g.reserve(b).ok).toBe(true);
    expect(g.reserve(b).ok).toBe(true);
    expect(g.committedNano).toBe(2 * reservationNano(b, prices));
  });
  it("a retry is refused when its reservation would exceed the ceiling", () => {
    const b = bounds[0] as number;
    const g = new CostGuard(reservationNano(b, prices) * 2 - 1, prices);
    expect(g.reserve(b).ok).toBe(true);
    expect(g.reserve(b).ok).toBe(false);
  });
});

describe("long context", () => {
  it("prices a bound above 272,000 at 2x input and 1.5x output", () => {
    expect(reservationNano(272_000, prices)).toBe(272_000 * 125 + 2000 * 500);
    expect(reservationNano(272_001, prices)).toBe(272_001 * 250 + 2000 * 750);
  });
});

describe("ceiling from environment", () => {
  it("defaults to 0.12", () => expect(resolveCeilingNano({})).toBe(120_000_000));
  it("honours FAULTLINE_MAX_USD_PER_INVESTIGATION", () => expect(resolveCeilingNano({ FAULTLINE_MAX_USD_PER_INVESTIGATION: "0.5" })).toBe(500_000_000));
  it.each(["abc", "0", "-1"])("rejects %s", (v) => expect(() => resolveCeilingNano({ FAULTLINE_MAX_USD_PER_INVESTIGATION: v })).toThrow(ConfigError));
});
