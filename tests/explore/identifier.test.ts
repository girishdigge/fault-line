// NX-R1.2 identifier detection (pure).
import { describe, expect, it } from "vitest";
import { detectIdentifier, planSearch } from "../../server/explore/search.js";

describe("detectIdentifier (NX-R1.2)", () => {
  const table: [string, string, Record<string, string>][] = [
    ["059140764", "DUNS", { duns: "059140764", fei: "0059140764" }],
    ["1025114", "FEI", { fei: "0001025114" }],
    ["0001025114", "FEI", { fei: "0001025114" }],
    ["7", "FEI", { fei: "0000000007" }],
    ["0338-0049", "NDC", { ndc: "0338-0049" }],
    ["00338-0049", "NDC", { ndc: "00338-0049" }],
    ["0006-4175-88", "PACKAGE_NDC", { packageNdc: "0006-4175-88" }],
    ["000886FF-2ED7-4DBB-AF17-78BF96D10C1F", "SET_ID", { setId: "000886ff-2ed7-4dbb-af17-78bf96d10c1f" }],
    ["000886ff-2ed7-4dbb-af17-78bf96d10c1f@2", "LVID", { lvid: "000886ff-2ed7-4dbb-af17-78bf96d10c1f@2" }],
    ["north cove", "TEXT", { text: "north cove" }],
    ["  Fenwal ", "TEXT", { text: "fenwal" }],
    ["12345678901", "TEXT", { text: "12345678901" }],
  ];
  for (const [input, kind, fields] of table) {
    it(`${JSON.stringify(input)} -> ${kind}`, () => {
      const d = detectIdentifier(input);
      expect(d.detected).toBe(kind);
      expect(d).toMatchObject(fields);
    });
  }
  it("treats a set-ID prefix of at least 8 characters as text with a prefix match, and shorter ones as plain text", () => {
    expect(detectIdentifier("000886ff-2e").setIdPrefix).toBe("000886ff-2e");
    expect(detectIdentifier("000886f").setIdPrefix).toBe("");
  });
  it("only the labels an identifier can match are searched", () => {
    const labels = (q: string) => planSearch(detectIdentifier(q)).map((s) => s.label);
    expect(labels("059140764")).toEqual(["Establishment", "Organization"]);
    expect(labels("1025114")).toEqual(["Establishment"]);
    expect(labels("0338-0049")).toEqual(["Product"]);
    expect(labels("0006-4175-88")).toEqual(["Package"]);
    expect(labels("north cove")).toEqual(["Establishment", "Organization", "Product", "Event"]);
    expect(planSearch(detectIdentifier("1025114"), ["Event"])).toEqual([]);
  });
  // Property over a deterministic sweep (no property-testing dependency is installed).
  // **Validates: Requirements NX-R1.2**
  it("property: 1-10 digit inputs always give a 10-digit FEI that keeps the digits", () => {
    let x = 12345;
    for (let i = 0; i < 300; i++) {
      x = (x * 1103515245 + 12345) % 2147483648;
      const len = 1 + (i % 10);
      const s = String(x).repeat(2).slice(0, len).padEnd(len, "7");
      const d = detectIdentifier(s);
      expect(d.fei).toHaveLength(10);
      expect(d.fei.endsWith(s)).toBe(true);
      expect(d.detected).toBe(s.length === 9 ? "DUNS" : "FEI");
    }
  });
});
