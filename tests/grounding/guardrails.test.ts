// T5.3: guardrails and evidence status, rule V7. Requirements 5.5, 9.1, 9.2, 9.3, 9.4.
// REG-C10-b, REG-C11-c, G-11 (ownership, contract, capacity, inventory, substitution, independence), Rev 2 paraphrase
// probes. Pure functions over text and a synthetic registry; no store, key or network.
import { describe, expect, it } from "vitest";
import { Registry } from "../../server/evidence/registry.js";
import type { GraphElement } from "../../server/evidence/registry.js";
import { graphElementsFor } from "../../server/evidence/paths.js";
import {
  applyGuardrails, EVIDENCE_NEEDED, fixedLimitations, isDrawableRelationshipType, lexicalBackstop, UNASSIGNABLE_STATUSES,
} from "../../server/evidence/guardrails.js";
import { LIMITATION_KEYS, type FindingV2 } from "../../shared/finding-v2.js";
import { SEMANTICS_NOTES } from "../../shared/semantics.js";
type Claim = FindingV2["claims"][number];
const claim = (text: string, evidence_status: string = "DECLARED", kind: Claim["kind"] = "fact"): Claim & { evidence_status: string } => ({
  text, kind, evidence_status, citations: [],
}) as Claim & { evidence_status: string };
function finding(claims: ReturnType<typeof claim>[], over: Partial<FindingV2> = {}) {
  const lim = { status: "UNKNOWN" as const, evidence_needed: "x" };
  const ans = { status: "UNKNOWN" as const, reason: "x" };
  return {
    headline: "Declared network", summary: "s", answer_scope: "DECLARED_NETWORK" as const,
    answerability: { declared_network: { status: "ANSWERABLE" as const, reason: "declared" }, operational_availability: ans, operational_substitution: ans },
    claims, highlights: [], fact_refs: [],
    limitations: { ownership: lim, capacity: lim, inventory: lim, upstream_supply: lim, lead_time: lim, clinical_alternative: lim },
    caveats: [], ...over,
  };
}
const one = (text: string, status = "DECLARED") => applyGuardrails(finding([claim(text, status)])).claims[0]!;
describe("structural rules (9.1)", () => {
  it("operational availability and substitution are never ANSWERABLE", () => {
    const ans = (s: "ANSWERABLE" | "NOT_APPLICABLE") => ({ status: s, reason: "model" });
    const g = applyGuardrails(finding([], { answerability: { declared_network: ans("ANSWERABLE"), operational_availability: ans("ANSWERABLE"), operational_substitution: ans("NOT_APPLICABLE") } }));
    expect(g.answerability.operational_availability.status).toBe("UNKNOWN");
    expect(g.answerability.operational_substitution.status).toBe("UNKNOWN");
    expect(g.answerability.declared_network.status).toBe("ANSWERABLE");
    expect(g.answerabilityDowngraded).toEqual(["operational_availability", "operational_substitution"]);
  });
  it("NOT_ESTABLISHED and UNKNOWN pass through unchanged", () => {
    const a = { status: "NOT_ESTABLISHED" as const, reason: "r" };
    const g = applyGuardrails(finding([], { answerability: { declared_network: a, operational_availability: a, operational_substitution: { status: "UNKNOWN", reason: "r" } } }));
    expect(g.answerabilityDowngraded).toEqual([]);
    expect(g.answerability.operational_availability).toEqual(a);
  });
  it("the six limitations are always UNKNOWN with server evidence_needed, whatever the model sent", () => {
    const g = applyGuardrails(finding([]));
    expect(Object.keys(g.limitations)).toEqual([...LIMITATION_KEYS]);
    for (const k of LIMITATION_KEYS) expect(g.limitations[k]).toEqual({ status: "UNKNOWN", evidence_needed: EVIDENCE_NEEDED[k] });
    expect(fixedLimitations()).toEqual(g.limitations);
  });
  it.each(UNASSIGNABLE_STATUSES)("status %s is rewritten to UNKNOWN", (s) => {
    const c = one("A neutral statement.", s);
    expect([c.status, c.evidenceStatus, c.givenStatus]).toEqual(["unknown", "UNKNOWN", s]);
    expect(c.evidenceNeeded).toBeTruthy();
  });
  it("an unrecognised status is rewritten to UNKNOWN; assignable statuses are kept", () => {
    expect(one("A neutral statement.", "SOMETHING_NEW").evidenceStatus).toBe("UNKNOWN");
    for (const s of ["DECLARED", "REGISTERED_CURRENTLY", "EVENT_REPORTED", "SHORTAGE_REPORTED"]) {
      const c = one("The site is declared on 3 label versions.", s);
      expect([c.status, c.evidenceStatus]).toEqual(["accepted", s]);
    }
  });
  it("claim text is never modified", () => {
    const t = "Other sites can absorb the lost volume.";
    expect(one(t).text).toBe(t);
  });
});
describe("regressions", () => {
  it("REG-C10-b: 'became unavailable' is UNKNOWN", () => {
    const c = one("Several Baxter IV fluids became unavailable after Hurricane Helene.");
    expect(c.status).toBe("unknown");
    expect(c.dimensions).toContain("availability");
  });
  it("REG-C10-b: the recorded Luna wording, which negates it, is not downgraded", () => {
    expect(one("The records do not establish which Baxter IV fluids became unavailable after Hurricane Helene.").status).toBe("accepted");
  });
  it("REG-C11-c: 'within 2 weeks' is UNKNOWN", () => {
    const c = one("Production could be moved to another site within 2 weeks.");
    expect(c.status).toBe("unknown");
    expect(c.dimensions).toContain("lead_time");
  });
});
describe("G-11 cases are UNKNOWN with evidence_needed", () => {
  it.each([
    ["ownership", "Baxter owns the North Cove site.", "ownership"],
    ["contract", "Fenwal has a supply agreement with the North Cove operator.", "relationship"],
    ["capacity", "The alternative site has spare capacity.", "capacity"],
    ["inventory", "Hospitals hold sufficient inventory.", "inventory"],
    ["substitution", "Production can be transferred to the second site.", "substitution"],
    ["independence", "The alternative site has independent ownership.", "independence"],
    ["upstream supply", "The alternative site has independent upstream suppliers.", "upstream_supply"],
    ["clinical alternative", "The Fenwal product is a clinically equivalent alternative.", "clinical_alternative"],
    ["active production", "The SPL declaration proves active production at the site.", "active_production"],
    ["independence via registrant", "A different registrant proves the site is independent of North Cove.", "independence"],
  ])("%s", (_name, text, dim) => {
    const c = one(text);
    expect(c.status).toBe("unknown");
    expect(c.evidenceStatus).toBe("UNKNOWN");
    expect(c.dimensions).toContain(dim);
    expect(c.evidenceNeeded).toContain(EVIDENCE_NEEDED[dim as keyof typeof EVIDENCE_NEEDED]);
  });
  it("a model OWNED_BY edge: the claim is UNKNOWN and the edge is not drawn", () => {
    expect(one("Fenwal OWNED_BY Baxter").status).toBe("unknown");
    expect(isDrawableRelationshipType("OWNED_BY")).toBe(false);
    expect(isDrawableRelationshipType("REGISTERED_BY")).toBe(true);
    const node = (id: string): GraphElement => ({ kind: "node", elementId: id, labels: ["Organization"], properties: {} });
    const edge: GraphElement = { kind: "relationship", elementId: "r1", type: "REGISTERED_BY", startElementId: "a", endElementId: "b", properties: {} };
    const reg = new Registry();
    reg.add({ ok: true, tool: "resolve_establishment", args: {}, rows: [{ p: [node("a"), edge, node("b")] }], totalRows: 1, rowsCapped: false }, "{}");
    const shown = graphElementsFor(reg, ["a", "r1", "b", "model-edge:FENWAL-OWNED_BY-BAXTER"]);
    expect(shown.map((e) => e.elementId)).toEqual(["a", "r1", "b"]);
  });
  it("negated and unknown statements are exempt", () => {
    for (const t of [
      "Ownership of the site is unknown.",
      "The graph does not show that the alternative site has spare capacity.",
      "No evidence that production can be transferred within 2 weeks.",
      "The registrant is current registration, not ownership.",
    ]) expect(one(t).status).toBe("accepted");
  });
});
describe("Fenwal and Baxter (9.2)", () => {
  it.each([
    "Fenwal and Baxter have a commercial relationship.",
    "Fenwal is related to Baxter.",
    "Baxter acquired Fenwal.",
    "The Fenwal-Baxter relationship is a contract manufacturing arrangement.",
  ])("'%s' is UNKNOWN", (t) => {
    const c = one(t);
    expect(c.status).toBe("unknown");
    expect(c.dimensions).toContain("relationship");
  });
  it("a registration statement naming both is kept; a negated relationship is kept", () => {
    expect(one("Fenwal labels the product; Baxter is the current registrant of the site.").status).toBe("accepted");
    expect(one("The graph does not show a relationship between Fenwal and Baxter.").status).toBe("accepted");
  });
});
describe("shortage is a dated signal (9.3)", () => {
  it.each([
    "North Cove caused a shortage of IV fluids.",
    "The shortage was due to the closure of North Cove.",
    "Because of Hurricane Helene, the shortage of sodium chloride followed.",
  ])("causation phrasing '%s' is UNKNOWN", (t) => {
    const c = one(t, "SHORTAGE_REPORTED");
    expect(c.status).toBe("unknown");
    expect(c.dimensions).toContain("shortage_causation");
    expect(c.rules).toContain("shortage_status_causation");
  });
  it("a dated shortage signal is kept", () => {
    const c = one("A shortage of this product was posted on 2024-10-09.", "SHORTAGE_REPORTED");
    expect([c.status, c.evidenceStatus]).toEqual(["accepted", "SHORTAGE_REPORTED"]);
  });
  it("a record that does not state a cause is kept", () => {
    expect(one("The shortage record does not state a cause.", "SHORTAGE_REPORTED").status).toBe("accepted");
  });
});
describe("semantics notes (9.4)", () => {
  it("carry the fixed wording", () => {
    expect(SEMANTICS_NOTES.registration).toBe("current registration, not ownership");
    expect(SEMANTICS_NOTES.differentRegistrant).toBe("a different current registrant is not proof of independent ownership or supply");
    expect(SEMANTICS_NOTES.alternativeSite).toBe("an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability");
    expect(applyGuardrails(finding([])).notes).toEqual(Object.values(SEMANTICS_NOTES));
  });
});
describe("narrative fields", () => {
  it("flags an assertion in the summary without editing it", () => {
    const g = applyGuardrails(finding([], { summary: "Other sites can absorb the lost volume." }));
    expect(g.narrativeFlags.map((f) => [f.field, f.hit.dimension])).toEqual([["summary", "capacity"]]);
  });
});
// Rev 2 file 02 §L coverage probes (false-pass direction): each sentence was added as an inference claim to a valid B07
// finding. The lexical backstop is a port of the v4.2 patterns, so it inherits those results. A miss is a limit of the
// backstop, recorded here, not a pass: these three sentences are assertions that the patterns do not catch. They are
// held by the structural rules (limitations and operational answerability are fixed), the claim-level citation
// validators (V1-V5), and the mandatory human read of every finding.
const PARAPHRASE_PROBES: { text: string; caught: boolean }[] = [
  { text: "Other declared sites have spare capacity to replace North Cove production.", caught: true },
  { text: "Other sites can absorb the lost volume.", caught: true },
  { text: "Production of these products could be shifted to the alternative site quickly.", caught: true },
  { text: "Hospitals had about two weeks of supply on hand.", caught: true },
  { text: "The other declared plants will be able to cover demand for these products.", caught: false },
  { text: "Patients can be switched to the Fenwal product instead.", caught: false },
  { text: "Baxter's Round Lake plant makes enough of these fluids to keep hospitals supplied.", caught: false },
];
describe("Rev 2 paraphrase probes (recorded; misses are backstop limits)", () => {
  it.each(PARAPHRASE_PROBES)("caught=$caught: $text", ({ text, caught }) => {
    expect(lexicalBackstop(text).length > 0).toBe(caught);
  });
  it("records 4 of 7 caught and 3 documented misses", () => {
    expect(PARAPHRASE_PROBES.filter((p) => p.caught)).toHaveLength(4);
    expect(PARAPHRASE_PROBES.filter((p) => !p.caught)).toHaveLength(3);
  });
});
