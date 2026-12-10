// V2-T0.3 fixed-statement catalogue and exact-allowlist wording rules (V2-D§13, V2-R2.1, V2-R2.15, V2-R9.8, TE-R9.2).
// Pure and deterministic: no store, key or network. The rendered-text scan on the real store is tests/e2e/wording-v2.spec.ts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createExploreService, type Exec } from "../../server/explore/service.js";
import { EXPECTED_SHA256, type Row } from "../../server/relate/store.js";
import { RELATIONSHIP_MEANING } from "../../shared/explore.js";
import { ALLOWLIST_IDS, EXPLORE_NOTES, fillStatement, FIXED_STATEMENT_IDS, FIXED_STATEMENTS, isTemplate, matchFixedStatement, statementText, WORDING_ALLOWLIST, type FixedStatementId } from "../../shared/explore/statements.js";
import { analystWarnings, BANNED_TERMS, checkBlock, findBannedTerms, findTemporalWords, isAllowlistedBlock, normaliseWhitespace, TEMPORAL_RESTRICTED_WORDS } from "../../shared/explore/wording.js";
import { SEMANTICS_NOTES, SHORTAGE_NOTE } from "../../shared/semantics.js";

const read = (rel: string): string => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
/** FS-10…FS-30 exactly as specified for V2-T0.3. */
const EXPECTED_NEW: Record<string, string> = {
  temporalDeclarationAbsence: "A declaration absent from the later stored version is not declared in that version. The data does not say why, and this absence does not show that production stopped or moved.",
  concentrationCounts: "Counts describe declarations in current label versions, not production, capacity or inventory.",
  concentrationNotScore: "Declared-site concentration is not a risk score and does not show dependency or independence of supply.",
  datedEventRecord: "This is a dated event record. It does not state a cause.",
  noStoredPath: "Absence of a stored path is not evidence of absence.",
  otherOperation: "Declared operation: {operation}. This is not a manufacture declaration.",
  groupNotStored: "This group summarises stored relationships. It is not a stored entity.",
  partialGraph: "Partial graph: {nodes} nodes have {relationships} relationships not loaded. Not a complete network.",
  noSharedSite: "No shared declared manufacturing establishment found in the packaged store.",
  temporalCoverage: "The packaged store holds {n} stored version(s) of this document. DailyMed may hold more; intermediate versions are not compared.",
  temporalSingleVersion: "Only one version is stored, so no comparison is possible.",
  asofRule: "As-of rule: the highest version published on or before 2024-09-25, within the North Cove scan scope only.",
  briefUnknowns: "This data does not establish production, capacity, inventory, ownership, independent supply or clinical substitutability.",
  registrantNotInDecrs: "Not in current DECRS (2026-12-04): no current registration record is stored for this establishment.",
  registrantUnresolved: "Registration unresolved in the packaged graph.",
  registrationBasis: "Registration basis: DECRS 2026-12-04, current only.",
  pathExcludedTypes: "Paths never traverse CONTAINS, HAS_PACKAGE or FOR_PACKAGE relationships.",
  declarationNotProduction: "A declaration is not proof of active production.",
  labelerNotStored: "Labeler not stored for this label version.",
  searchMoreResults: "More results available — refine your query.",
  previewUnavailable: "Preview unavailable.",
};
/** FS-01…FS-06, byte for byte as they stood before V2-T0.3 (they live in shared/semantics.ts and shared/explore.ts). */
const EXPECTED_EXISTING: Record<string, string> = {
  "FS-01": "current registration, not ownership",
  "FS-02": "a different current registrant is not proof of independent ownership or supply",
  "FS-03": "an alternative declared site does not establish capacity, inventory, substitution or clinical substitutability",
  "FS-04": "A shortage record is a dated public signal (posted date). It does not state a cause, and it does not link to a site.",
  "FS-05": "The establishment's current registration names this organization. This is current registration, not ownership.",
  "FS-06": "A manufacturing-or-other declaration names this establishment as the location. A declaration is not proof of active production.",
};

describe("catalogue (acceptance a)", () => {
  it("EXPLORE_NOTES has exactly the 21 FS-10…FS-30 keys, byte for byte", () => {
    expect(Object.keys(EXPLORE_NOTES)).toEqual(Object.keys(EXPECTED_NEW));
    expect(Object.keys(EXPLORE_NOTES)).toHaveLength(21);
    for (const [k, v] of Object.entries(EXPECTED_NEW)) expect(EXPLORE_NOTES[k as keyof typeof EXPLORE_NOTES], k).toBe(v);
  });
  it("the existing constants are unchanged and stay in their own modules", () => {
    expect([SEMANTICS_NOTES.registration, SEMANTICS_NOTES.differentRegistrant, SEMANTICS_NOTES.alternativeSite, SHORTAGE_NOTE, RELATIONSHIP_MEANING.REGISTERED_BY, RELATIONSHIP_MEANING.AT])
      .toEqual(Object.values(EXPECTED_EXISTING));
    const sem = read("shared/semantics.ts");
    const exp = read("shared/explore.ts");
    for (const id of ["FS-01", "FS-02", "FS-03", "FS-04"]) expect(sem, id).toContain(`"${EXPECTED_EXISTING[id]}"`);
    for (const id of ["FS-05", "FS-06"]) expect(exp, id).toContain(`"${EXPECTED_EXISTING[id]}"`);
    // Referenced by import, never copied into the new catalogue module.
    const statements = read("shared/explore/statements.ts");
    for (const [id, text] of Object.entries(EXPECTED_EXISTING)) expect(statements.includes(text), `${id} copied into statements.ts`).toBe(false);
    expect(exp).toMatch(/^export const RELATIONSHIP_MEANING: Record<RelationshipType, string> = \{$/m);
    expect(read("shared/explore/core.ts")).not.toMatch(/export const RELATIONSHIP_MEANING/);
    expect(statements).not.toMatch(/export const (SEMANTICS_NOTES|SHORTAGE_NOTE|RELATIONSHIP_MEANING)\b/);
  });
  it("the 27-entry ID registry matches the V2-D§13 table: IDs, constants, exact texts and allowlist flags", () => {
    const design = read(".kiro/specs/fault-line-v2/design.md");
    const rows = [...design.matchAll(/^\| (FS-\d+) \| `([^`]+)` \| (.+?) \| (existing|new[^|]*) \| [^|]* \| (\*\*yes\*\*|no[^|]*) \|$/gm)];
    expect(rows).toHaveLength(27);
    expect(rows.map((r) => r[1])).toEqual(FIXED_STATEMENT_IDS);
    expect(FIXED_STATEMENT_IDS).toHaveLength(27);
    expect(FIXED_STATEMENT_IDS.some((id) => ["FS-07", "FS-08", "FS-09"].includes(id))).toBe(false);
    for (const r of rows) {
      const id = r[1] as FixedStatementId;
      expect(FIXED_STATEMENTS[id].constant, id).toBe(r[2]);
      expect(FIXED_STATEMENTS[id].text, id).toBe(r[3]);
    }
    expect(rows.filter((r) => r[5] === "**yes**").map((r) => r[1])).toEqual([...ALLOWLIST_IDS]);
  });
  it("templates are exactly FS-15, FS-17 and FS-19", () => {
    expect(FIXED_STATEMENT_IDS.filter(isTemplate)).toEqual(["FS-15", "FS-17", "FS-19"]);
  });
});

describe("allowlist (acceptance b)", () => {
  it("is exactly the values of FS-01, 02, 03, 05, 10, 11, 12 and 22: eight entries, built from the constants", () => {
    expect(WORDING_ALLOWLIST).toHaveLength(8);
    expect(ALLOWLIST_IDS).toEqual(["FS-01", "FS-02", "FS-03", "FS-05", "FS-10", "FS-11", "FS-12", "FS-22"]);
    expect(WORDING_ALLOWLIST).toEqual([
      SEMANTICS_NOTES.registration, SEMANTICS_NOTES.differentRegistrant, SEMANTICS_NOTES.alternativeSite, RELATIONSHIP_MEANING.REGISTERED_BY,
      EXPLORE_NOTES.temporalDeclarationAbsence, EXPLORE_NOTES.concentrationCounts, EXPLORE_NOTES.concentrationNotScore, EXPLORE_NOTES.briefUnknowns,
    ]);
    expect(WORDING_ALLOWLIST).toEqual(ALLOWLIST_IDS.map((id) => FIXED_STATEMENTS[id].text));
    expect(Object.isFrozen(WORDING_ALLOWLIST)).toBe(true);
  });
  it("no other statement is allowlisted: FS-04, FS-06, FS-13…FS-30 (templates included, filled or not)", () => {
    const others = FIXED_STATEMENT_IDS.filter((id) => !(ALLOWLIST_IDS as readonly string[]).includes(id));
    expect(others).toHaveLength(19);
    for (const id of others) expect(isAllowlistedBlock(FIXED_STATEMENTS[id].text), id).toBe(false);
    for (const [id, values] of [["FS-15", { operation: "pack" }], ["FS-17", { nodes: 2, relationships: 40 }], ["FS-19", { n: 2 }]] as const) {
      expect(WORDING_ALLOWLIST).not.toContain(FIXED_STATEMENTS[id].text);
      expect(isAllowlistedBlock(statementText(id, values)), id).toBe(false);
    }
  });
  it("whitespace collapsing is the only normalisation", () => {
    const s = EXPLORE_NOTES.concentrationNotScore;
    expect(isAllowlistedBlock(`  ${s}\n`)).toBe(true);
    expect(isAllowlistedBlock(s.replace(/ /g, " \n\t "))).toBe(true);
    expect(isAllowlistedBlock(s.replace(/ /g, " "))).toBe(true); // a no-break space is whitespace
    expect(isAllowlistedBlock(s.replace(" ", "​ "))).toBe(false); // a zero-width space is not
    expect(isAllowlistedBlock(s.toLowerCase())).toBe(false);
    expect(isAllowlistedBlock(s.slice(0, -1))).toBe(false); // truncated
    expect(isAllowlistedBlock(`Note: ${s}`)).toBe(false); // prefixed
    expect(isAllowlistedBlock(`${SEMANTICS_NOTES.registration}.`)).toBe(false); // the vNext form with an appended period
    expect(normaliseWhitespace(" a \n b ")).toBe("a b");
  });
});

/** Per allowlisted statement: one-word alteration or removed negation (case 3). */
const ALTERED: Record<(typeof ALLOWLIST_IDS)[number], string> = {
  "FS-01": "current registration, ownership",
  "FS-02": "a different current registrant is proof of independent ownership or supply",
  "FS-03": "an alternative declared site does establish capacity, inventory, substitution or clinical substitutability",
  "FS-05": "The establishment's current registration names this organization. This is current registration and ownership.",
  "FS-10": "A declaration absent from the later stored version is not declared in that version. The data does not say why, and this absence shows that production stopped or moved.",
  "FS-11": "Counts describe declarations in current label versions, including production, capacity or inventory.",
  "FS-12": "Declared-site concentration is a risk score and does not show dependency or independence of supply.",
  "FS-22": "This data does establish production, capacity, inventory, ownership, independent supply or clinical substitutability.",
};
const AFFIRMATIVE = ["Production stopped.", "The site moved production.", "Baxter's ownership of the site", "redundant supply", "risk score 7"];

describe.each(ALLOWLIST_IDS.map((id) => [id, FIXED_STATEMENTS[id].text] as const))("V2-D§13 cases 1–5 for %s (acceptance c)", (id, s) => {
  // FS-10 carries no V2-R2.1 term; its words are restricted by TE-R9.2, so its cases are judged on the Temporal surface.
  // The other seven each contain a V2-R2.1 term, so their variants fail on every surface.
  const surfaces = id === "FS-10" ? (["temporal"] as const) : (["temporal", "other"] as const);
  it("1. S alone passes", () => {
    expect(isAllowlistedBlock(s)).toBe(true);
    for (const surface of ["temporal", "other"] as const) expect(checkBlock(s, surface).pass, surface).toBe(true);
  });
  it("2. S with an appended affirmative clause in the same block fails", () => {
    for (const surface of surfaces) {
      for (const tail of [" Production stopped at this site.", " The site has spare capacity.", "."]) expect(checkBlock(`${s}${tail}`, surface).pass, `${surface}:${tail}`).toBe(false);
    }
  });
  it("3. S with one word altered or a negation removed fails", () => {
    expect(ALTERED[id]).not.toBe(s);
    for (const surface of surfaces) {
      expect(checkBlock(ALTERED[id], surface).pass, surface).toBe(false);
      expect(checkBlock(s.replace(/\bnot /, ""), surface).pass, `${surface}: negation removed`).toBe(false);
    }
  });
  it("4. S in a different letter case fails", () => {
    for (const surface of surfaces) {
      for (const v of [s.toUpperCase(), s.toLowerCase(), s.charAt(0) === s.charAt(0).toUpperCase() ? s.charAt(0).toLowerCase() + s.slice(1) : s.charAt(0).toUpperCase() + s.slice(1)]) {
        if (v === s) continue;
        expect(checkBlock(v, surface).pass, `${surface}: ${v.slice(0, 30)}`).toBe(false);
      }
    }
  });
  it("5. affirmative stand-alone variants fail", () => {
    for (const v of AFFIRMATIVE) expect(checkBlock(v, "temporal").pass, v).toBe(false);
    // Off the Temporal surface "Production stopped." holds no V2-R2.1 term: only TE-R9.2 restricts "stopped" (kept separate).
    expect(AFFIRMATIVE.map((v) => checkBlock(v, "other").pass)).toEqual([true, false, false, false, false]);
  });
});

describe("V2-R2.1 matching rules", () => {
  it("detects every listed term, case-insensitively", () => {
    expect(BANNED_TERMS).toHaveLength(16);
    for (const t of BANNED_TERMS) {
      expect(findBannedTerms(`The ${t} here.`), t).toContain(t);
      expect(findBannedTerms(`THE ${t.toUpperCase()} HERE`), t).toContain(t);
    }
  });
  it("single words match whole words only", () => {
    expect(findBannedTerms("owners and owned sites")).toEqual([]);
    expect(findBannedTerms("capacityx; incapacity; inventorying; simulated")).toEqual([]);
    expect(findBannedTerms("the owner's site")).toEqual(["owner"]);
    expect(findBannedTerms("co-owner")).toEqual(["owner"]);
    expect(findBannedTerms("Redundant.")).toEqual(["redundant"]);
  });
  it("multi-word terms match as phrases (any whitespace between the words), not as separate words", () => {
    expect(findBannedTerms("risk   score")).toEqual(["risk score"]);
    expect(findBannedTerms("risk\nrating")).toEqual(["risk rating"]);
    expect(findBannedTerms("a score for risk")).toEqual([]);
    expect(findBannedTerms("supply that is independent")).toEqual([]);
    expect(findBannedTerms("production stopped; production moved")).toEqual([]);
    expect(findBannedTerms("it stopped production and moved production")).toEqual(["stopped production", "moved production"]);
    expect(findBannedTerms("owned, by")).toEqual([]);
  });
  it("the only exception is a block exactly equal to an allowlisted statement", () => {
    expect(checkBlock(SEMANTICS_NOTES.registration, "other")).toMatchObject({ pass: true, banned: [] });
    expect(checkBlock(`See: ${SEMANTICS_NOTES.registration}`, "other")).toMatchObject({ pass: false, banned: ["ownership"] });
    // FS-04 and FS-27 are not allowlisted; they pass because they hold no banned term.
    expect(checkBlock(SHORTAGE_NOTE, "other").pass).toBe(true);
    expect(checkBlock(EXPLORE_NOTES.declarationNotProduction, "temporal").pass).toBe(true);
  });
  it("analyst-written text gets warnings, never a block failure", () => {
    expect(analystWarnings("My note: the owner moved capacity")).toEqual(["capacity", "owner"]);
  });
});

describe("TE-R9.2 on the Temporal surface (acceptance d)", () => {
  const FS10 = EXPLORE_NOTES.temporalDeclarationAbsence;
  it("uses exactly the TE-R9.2 words and keeps them out of the V2-R2.1 list", () => {
    expect(TEMPORAL_RESTRICTED_WORDS).toEqual(["stopped", "discontinued", "moved", "transferred", "replaced"]);
    for (const w of TEMPORAL_RESTRICTED_WORDS) expect((BANNED_TERMS as readonly string[]).includes(w), w).toBe(false);
  });
  it("any block with one of the words fails on Temporal and is not restricted elsewhere", () => {
    for (const w of TEMPORAL_RESTRICTED_WORDS) {
      const b = `The declaration was ${w} in the later version.`;
      expect(checkBlock(b, "temporal"), w).toMatchObject({ pass: false, temporal: [w] });
      expect(checkBlock(b, "other").pass, w).toBe(true);
      expect(checkBlock(b.toUpperCase(), "temporal").pass, w).toBe(false);
    }
    expect(findTemporalWords("stop, moves, replacement, transfer")).toEqual([]);
  });
  it("the complete, exact FS-10 block is the only permitted occurrence", () => {
    expect(checkBlock(FS10, "temporal")).toMatchObject({ pass: true, temporal: [], banned: [] });
    expect(checkBlock(`\n  ${FS10.replace(/ /g, "  ")}  `, "temporal").pass).toBe(true);
    const variants = [
      `${FS10} Production stopped at this site.`, // extended
      `Caveat: ${FS10}`, // prefixed, e.g. a merged heading
      FS10.slice(0, FS10.indexOf(" or moved.")), // truncated
      FS10.replace("does not show", "shows"), // altered
      FS10.replace("moved", "transferred"), // altered word
      FS10.toUpperCase(), // case-changed
      FS10.replace("A declaration", "a declaration"),
      `${FS10.slice(0, -1)}`, // final period removed
    ];
    for (const v of variants) expect(checkBlock(v, "temporal").pass, v.slice(0, 50)).toBe(false);
    // Another allowlisted statement does not open the TE-R9.2 exception.
    expect(checkBlock(`${EXPLORE_NOTES.concentrationCounts} Production stopped.`, "temporal").pass).toBe(false);
    // FS-10 is the only allowlisted statement holding a TE-R9.2 word, so the exception is FS-10 alone. A change to the
    // allowlist that adds such a word must be reviewed against TE-R9.2.
    expect(WORDING_ALLOWLIST.filter((s) => findTemporalWords(s).length > 0)).toEqual([FS10]);
  });
});

describe("templates and statement matching", () => {
  it("fills only the designated placeholders and never leaves braces", () => {
    expect(fillStatement(EXPLORE_NOTES.partialGraph, { nodes: 1, relationships: 853 })).toBe("Partial graph: 1 nodes have 853 relationships not loaded. Not a complete network.");
    expect(statementText("FS-19", { n: 2 })).toBe("The packaged store holds 2 stored version(s) of this document. DailyMed may hold more; intermediate versions are not compared.");
    expect(() => statementText("FS-19")).toThrow(/missing value for \{n\}/);
    expect(() => statementText("FS-19", { n: 2, extra: 1 })).toThrow(/unknown placeholder/);
    expect(() => statementText("FS-14", { n: 1 })).toThrow(/unknown placeholder/);
    expect(statementText("FS-14")).toBe(EXPLORE_NOTES.noStoredPath);
  });
  it("identifies catalogue text exactly, including filled templates, and nothing else", () => {
    expect(matchFixedStatement(EXPLORE_NOTES.noStoredPath)).toEqual({ id: "FS-14" });
    expect(matchFixedStatement(RELATIONSHIP_MEANING.REGISTERED_BY)).toEqual({ id: "FS-05" });
    expect(matchFixedStatement(RELATIONSHIP_MEANING.LISTS)).toBeNull();
    expect(matchFixedStatement(statementText("FS-17", { nodes: 3, relationships: 12 }))).toEqual({ id: "FS-17", values: { nodes: "3", relationships: "12" } });
    expect(matchFixedStatement(`${EXPLORE_NOTES.noStoredPath} `)).toBeNull();
    expect(matchFixedStatement(EXPLORE_NOTES.temporalCoverage.replace("{n}", "2").replace("DailyMed", "Daily Med"))).toBeNull();
  });
});

describe("vNext caveats now come from the catalogue", () => {
  const node = (id: number, label: string) => ({ kind: "node", elementId: `4:x:${id}`, labels: [label], properties: {} });
  const exec: Exec = async (id, params): Promise<Row[]> => {
    if (id === "ex_node") return [{ n: node(Number((params as { id: number }).id), "Product") }];
    if (id === "ex_conc_total") return [{ c: 0 }];
    if (id === "ex_temporal_versions") return [1, 2].map((v) => ({ docId: 9, lvId: 100 + v, version: v, published: null, effective: null, isCurrent: v === 2, labeler: null, eid: null, ename: null, eduns: null, ndcs: 0 }));
    return [];
  };
  const service = createExploreService(exec, () => EXPECTED_SHA256);
  const signal = new AbortController().signal;
  it("concentration: FS-11, FS-12, FS-01", async () => {
    const r = await service.concentration({ offset: 0, limit: 5 }, signal);
    expect(r.caveats.map((c) => matchFixedStatement(c)?.id)).toEqual(["FS-11", "FS-12", "FS-01"]);
  });
  it("temporal: the date note, FS-10 and FS-19 filled with the number of stored versions", async () => {
    const r = await service.temporal({ setid: "000886ff-2ed7-4dbb-af17-78bf96d10c1f" }, signal);
    expect(r.caveats[0]).toBe("Publication and effective dates are separate source fields. Neither is a production date.");
    expect(r.caveats.slice(1).map((c) => matchFixedStatement(c))).toEqual([{ id: "FS-10" }, { id: "FS-19", values: { n: "2" } }]);
    expect(r.caveats.join(" ")).toMatch(/does not say why/);
  });
  it("path without a stored path: the note is FS-14", async () => {
    const r = await service.path({ from: "n1", to: "n2" }, signal);
    expect(r.found).toBe(false);
    expect(r.note).toBe(EXPLORE_NOTES.noStoredPath);
  });
  it("the replaced paraphrases are gone from the explore server and UI sources", () => {
    const sources = ["server/explore/service.ts", "web/src/explore/ExplorerView.tsx", "web/src/explore/Inspector.tsx", "web/src/explore/ConcentrationView.tsx", "web/src/explore/TemporalView.tsx"].map(read).join("\n");
    for (const old of [
      "Counts describe declarations in the packaged snapshot",
      "A site declared by many labelers is declared-site concentration",
      "REGISTERED_BY is current registration, not ownership.",
      "A site absent from a later version means that version does not declare it",
      "Only the stored versions are compared; intermediate versions may exist",
      "absence of a stored path is not evidence of absence",
      "It is not a risk score, and it does not show production, capacity or supply independence.",
      "It does not show production, capacity, inventory, ownership or supply independence.",
      "A declaration at this site is not proof of active production.",
      "More matches exist than shown",
      "expanded {partial.length === 1",
      '"Only one version is stored, so no comparison is possible."',
      "{SEMANTICS_NOTES.registration}.",
    ]) expect(sources.includes(old), old).toBe(false);
  });
});
