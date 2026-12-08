// Guided investigations G1-G4 on the real store. Requirements 1.1, 1.2, 1.3, 1.5, 14.1; VOC-01; D-20.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compose, GUIDED_IDS, GUIDED_META, runGuided, TEMPLATES } from "../../server/guided/index.js";
import { EXPECTED_SHA256, openStore } from "../../server/relate/store.js";
import { TEMPLATES as QUERY_TEMPLATES } from "../../server/tools/templates.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const FORBIDDEN = /simulat|cross-company/i;

beforeAll(async () => {
  await openStore({ templates: QUERY_TEMPLATES });
});
afterAll(() => {
  expect(createHash("sha256").update(readFileSync(`${root}data/faultline.rl`)).digest("hex")).toBe(EXPECTED_SHA256);
});

describe("guided investigations", () => {
  it("G1 lights the Fenwal paths: 4 label versions, NDCs 0942-0641 / 9504 / 9505", async () => {
    const r = await runGuided("G1");
    expect(r.trace.map((t) => t.tool)).toEqual(["resolve_establishment", "discover_site_dependencies", "inspect_product_declaration"]);
    expect(r.trace[2]?.args).toMatchObject({ labeler_duns: "794519020", product_ndc: null });
    const fenwal = r.panels.parties.find((p) => p.duns === "794519020");
    expect(fenwal).toMatchObject({ labelVersions: 4, productNdcs: 3 });
    expect(r.panels.inspectedProducts.map((p) => p.ndc).sort()).toEqual(["0942-0641", "0942-9504", "0942-9505"]);
    expect(r.summary.join("\n")).toMatch(/4 label versions covering 0942-0641 \/ 0942-9504 \/ 0942-9505/);
  });

  it("G2 runs resolve, discover, product list", async () => {
    const r = await runGuided("G2");
    expect(r.trace.map((t) => t.tool)).toEqual(["resolve_establishment", "discover_site_dependencies", "analyze_site_exclusion"]);
    expect(r.panels.products).toHaveLength(92);
    expect(r.panels.parties).toHaveLength(2);
  });

  it("G3 shows the site-exclusion summary with the UNKNOWN rows", async () => {
    const r = await runGuided("G3");
    expect(r.trace.map((t) => t.tool)).toEqual(["resolve_establishment", "analyze_site_exclusion"]);
    expect(r.panels.exclusionSummary).toMatchObject({ total: 92, noOther: 35, other: 56, mixed: 1 });
    expect(r.panels.limitations).toHaveLength(6);
    expect(r.panels.limitations.every((l) => l.status === "UNKNOWN")).toBe(true);
    expect(r.summary.join("\n")).toContain("Independent supplier status unknown");
  });

  it("G4 shows 42 compared / 5 no longer declaring, and that the data does not show why", async () => {
    const r = await runGuided("G4");
    expect(r.panels.labelVersionChanges).toMatchObject({ compared: 42, noLongerDeclaring: 5, note: "the data does not show why" });
    expect(r.summary.join("\n")).toMatch(/42 label sets compared; 5 no longer declare/);
    expect(r.summary.join("\n")).toContain("The data does not show why");
  });

  it("each completes in under 2 s with a labelled trace and no model", async () => {
    for (const id of GUIDED_IDS) {
      const r = await runGuided(id);
      expect(r.durationMs).toBeLessThan(2000);
      expect(r.trace.length).toBeGreaterThanOrEqual(2);
      expect(r.trace.every((t) => t.ok && t.label === "Guided step · tool query template · fixed parameters")).toBe(true);
    }
  });

  it("uses the frozen vocabulary (VOC-01)", async () => {
    const texts: string[] = [JSON.stringify(GUIDED_META), JSON.stringify(TEMPLATES)];
    for (const id of GUIDED_IDS) texts.push((await runGuided(id)).summary.join("\n"));
    for (const t of texts) expect(t).not.toMatch(FORBIDDEN);
    expect(GUIDED_META.map((m) => m.title)).toContain("Explore site-exclusion scenario: North Cove");
  });

  it("composer templates hold no digits and refuse empty slots (D-20)", () => {
    for (const t of Object.values(TEMPLATES)) expect(t).not.toMatch(/\d/);
    expect(() => compose("x {a}", { a: "" })).toThrow(/empty slot/);
    expect(() => compose("x {a}", {})).toThrow(/empty slot/);
  });

  it("an unresolved establishment shows no declared-network facts, and cancel rejects", async () => {
    const r = await runGuided("G3", {
      exec: async (tpl) => {
        if (tpl === "resolve_establishment") return [];
        throw new Error("must not run");
      },
    });
    expect(r.panels.subject).toBeNull();
    expect(r.trace).toHaveLength(1);
    expect(r.summary).toEqual([TEMPLATES.unresolved]);
    const ac = new AbortController();
    ac.abort();
    await expect(runGuided("G3", { signal: ac.signal })).rejects.toThrow();
  });
});
