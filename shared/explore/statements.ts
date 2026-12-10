// Fixed-statement catalogue (V2-D§13, V2-R2.15). New statements FS-10…FS-30 are defined here, once.
// Existing statements stay where they are (V2-D§13): FS-01…FS-03 and FS-04 in shared/semantics.ts, FS-05 and FS-06 in
// shared/explore.ts. They are referenced below by import, never copied. Fixed wording is never model-authored.
import { RELATIONSHIP_MEANING } from "../explore.js";
import { SEMANTICS_NOTES, SHORTAGE_NOTE } from "../semantics.js";

/** FS-10 … FS-30. Values with {placeholders} are templates, filled only at their call sites with fillStatement(). */
export const EXPLORE_NOTES = {
  temporalDeclarationAbsence:
    "A declaration absent from the later stored version is not declared in that version. The data does not say why, and this absence does not show that production stopped or moved.",
  concentrationCounts:
    "Counts describe declarations in current label versions, not production, capacity or inventory.",
  concentrationNotScore:
    "Declared-site concentration is not a risk score and does not show dependency or independence of supply.",
  datedEventRecord:
    "This is a dated event record. It does not state a cause.",
  noStoredPath:
    "Absence of a stored path is not evidence of absence.",
  otherOperation:
    "Declared operation: {operation}. This is not a manufacture declaration.",
  groupNotStored:
    "This group summarises stored relationships. It is not a stored entity.",
  partialGraph:
    "Partial graph: {nodes} nodes have {relationships} relationships not loaded. Not a complete network.",
  noSharedSite:
    "No shared declared manufacturing establishment found in the packaged store.",
  temporalCoverage:
    "The packaged store holds {n} stored version(s) of this document. DailyMed may hold more; intermediate versions are not compared.",
  temporalSingleVersion:
    "Only one version is stored, so no comparison is possible.",
  asofRule:
    "As-of rule: the highest version published on or before 2024-09-25, within the North Cove scan scope only.",
  briefUnknowns:
    "This data does not establish production, capacity, inventory, ownership, independent supply or clinical substitutability.",
  registrantNotInDecrs:
    "Not in current DECRS (2026-12-04): no current registration record is stored for this establishment.",
  registrantUnresolved:
    "Registration unresolved in the packaged graph.",
  registrationBasis:
    "Registration basis: DECRS 2026-12-04, current only.",
  pathExcludedTypes:
    "Paths never traverse CONTAINS, HAS_PACKAGE or FOR_PACKAGE relationships.",
  declarationNotProduction:
    "A declaration is not proof of active production.",
  labelerNotStored:
    "Labeler not stored for this label version.",
  searchMoreResults:
    "More results available — refine your query.",
  previewUnavailable:
    "Preview unavailable.",
} as const;
export type ExploreNoteKey = keyof typeof EXPLORE_NOTES;

/** The complete catalogue: 27 statements, by V2-D§13 ID, with the constant each one is defined by. */
export const FIXED_STATEMENTS = {
  "FS-01": { constant: "SEMANTICS_NOTES.registration", text: SEMANTICS_NOTES.registration },
  "FS-02": { constant: "SEMANTICS_NOTES.differentRegistrant", text: SEMANTICS_NOTES.differentRegistrant },
  "FS-03": { constant: "SEMANTICS_NOTES.alternativeSite", text: SEMANTICS_NOTES.alternativeSite },
  "FS-04": { constant: "SHORTAGE_NOTE", text: SHORTAGE_NOTE },
  "FS-05": { constant: "RELATIONSHIP_MEANING.REGISTERED_BY", text: RELATIONSHIP_MEANING.REGISTERED_BY },
  "FS-06": { constant: "RELATIONSHIP_MEANING.AT", text: RELATIONSHIP_MEANING.AT },
  "FS-10": { constant: "EXPLORE_NOTES.temporalDeclarationAbsence", text: EXPLORE_NOTES.temporalDeclarationAbsence },
  "FS-11": { constant: "EXPLORE_NOTES.concentrationCounts", text: EXPLORE_NOTES.concentrationCounts },
  "FS-12": { constant: "EXPLORE_NOTES.concentrationNotScore", text: EXPLORE_NOTES.concentrationNotScore },
  "FS-13": { constant: "EXPLORE_NOTES.datedEventRecord", text: EXPLORE_NOTES.datedEventRecord },
  "FS-14": { constant: "EXPLORE_NOTES.noStoredPath", text: EXPLORE_NOTES.noStoredPath },
  "FS-15": { constant: "EXPLORE_NOTES.otherOperation", text: EXPLORE_NOTES.otherOperation },
  "FS-16": { constant: "EXPLORE_NOTES.groupNotStored", text: EXPLORE_NOTES.groupNotStored },
  "FS-17": { constant: "EXPLORE_NOTES.partialGraph", text: EXPLORE_NOTES.partialGraph },
  "FS-18": { constant: "EXPLORE_NOTES.noSharedSite", text: EXPLORE_NOTES.noSharedSite },
  "FS-19": { constant: "EXPLORE_NOTES.temporalCoverage", text: EXPLORE_NOTES.temporalCoverage },
  "FS-20": { constant: "EXPLORE_NOTES.temporalSingleVersion", text: EXPLORE_NOTES.temporalSingleVersion },
  "FS-21": { constant: "EXPLORE_NOTES.asofRule", text: EXPLORE_NOTES.asofRule },
  "FS-22": { constant: "EXPLORE_NOTES.briefUnknowns", text: EXPLORE_NOTES.briefUnknowns },
  "FS-23": { constant: "EXPLORE_NOTES.registrantNotInDecrs", text: EXPLORE_NOTES.registrantNotInDecrs },
  "FS-24": { constant: "EXPLORE_NOTES.registrantUnresolved", text: EXPLORE_NOTES.registrantUnresolved },
  "FS-25": { constant: "EXPLORE_NOTES.registrationBasis", text: EXPLORE_NOTES.registrationBasis },
  "FS-26": { constant: "EXPLORE_NOTES.pathExcludedTypes", text: EXPLORE_NOTES.pathExcludedTypes },
  "FS-27": { constant: "EXPLORE_NOTES.declarationNotProduction", text: EXPLORE_NOTES.declarationNotProduction },
  "FS-28": { constant: "EXPLORE_NOTES.labelerNotStored", text: EXPLORE_NOTES.labelerNotStored },
  "FS-29": { constant: "EXPLORE_NOTES.searchMoreResults", text: EXPLORE_NOTES.searchMoreResults },
  "FS-30": { constant: "EXPLORE_NOTES.previewUnavailable", text: EXPLORE_NOTES.previewUnavailable },
} as const satisfies Record<string, { constant: string; text: string }>;
export type FixedStatementId = keyof typeof FIXED_STATEMENTS;
export const FIXED_STATEMENT_IDS = Object.keys(FIXED_STATEMENTS) as FixedStatementId[];

/**
 * The exact-string allowlist (V2-D§13, V2-R2.1): the values of these eight constants and nothing else.
 * Built from the constants themselves, so an edit to one of them changes the allowlist. Its size is asserted to be 8.
 */
export const ALLOWLIST_IDS = ["FS-01", "FS-02", "FS-03", "FS-05", "FS-10", "FS-11", "FS-12", "FS-22"] as const satisfies readonly FixedStatementId[];
export const WORDING_ALLOWLIST: readonly string[] = Object.freeze([
  SEMANTICS_NOTES.registration,
  SEMANTICS_NOTES.differentRegistrant,
  SEMANTICS_NOTES.alternativeSite,
  RELATIONSHIP_MEANING.REGISTERED_BY,
  EXPLORE_NOTES.temporalDeclarationAbsence,
  EXPLORE_NOTES.concentrationCounts,
  EXPLORE_NOTES.concentrationNotScore,
  EXPLORE_NOTES.briefUnknowns,
]);

const PLACEHOLDER = /\{(\w+)\}/g;
export const isTemplate = (id: FixedStatementId): boolean => /\{\w+\}/.test(FIXED_STATEMENTS[id].text);
export const placeholdersOf = (id: FixedStatementId): string[] => [...FIXED_STATEMENTS[id].text.matchAll(PLACEHOLDER)].map((m) => m[1] as string);

/** Fills a template's placeholders. Every placeholder needs a value, and no other value is accepted. */
export function fillStatement(template: string, values: Readonly<Record<string, string | number>>): string {
  const names = new Set([...template.matchAll(PLACEHOLDER)].map((m) => m[1] as string));
  for (const k of Object.keys(values)) if (!names.has(k)) throw new Error(`fillStatement: unknown placeholder {${k}}`);
  return template.replace(PLACEHOLDER, (_m, name: string) => {
    if (!Object.hasOwn(values, name)) throw new Error(`fillStatement: missing value for {${name}}`);
    return String(values[name]);
  });
}
/** Text of a statement, with template values filled in. A template without values, or values for a plain statement, throw. */
export function statementText(id: FixedStatementId, values?: Readonly<Record<string, string | number>>): string {
  return fillStatement(FIXED_STATEMENTS[id].text, values ?? {});
}
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TEMPLATE_MATCHERS = FIXED_STATEMENT_IDS.filter(isTemplate).map((id) => ({
  id,
  names: placeholdersOf(id),
  re: new RegExp(`^${escapeRe(FIXED_STATEMENTS[id].text).replace(/\\\{(\w+)\\\}/g, "([^{}]+?)")}$`),
}));
/**
 * Identifies a fixed statement from its exact rendered text (for server-returned caveat strings).
 * Exact equality for plain statements; an anchored, whole-string match for templates. Returns null for any other text.
 */
export function matchFixedStatement(text: string): { id: FixedStatementId; values?: Record<string, string> } | null {
  for (const id of FIXED_STATEMENT_IDS) if (!isTemplate(id) && FIXED_STATEMENTS[id].text === text) return { id };
  for (const m of TEMPLATE_MATCHERS) {
    const hit = m.re.exec(text);
    if (hit) return { id: m.id, values: Object.fromEntries(m.names.map((n, i) => [n, hit[i + 1] as string])) };
  }
  return null;
}
