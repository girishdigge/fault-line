// Typed identifier extraction, field maps, grouping words and integer extraction for the FindingV2 validator
// (design §7, V2-V5). Re-implemented from the Rev 3.1 audit ea-1.1 (not imported). Pure functions, no registry access.
export type IdType = "SETID" | "PACKAGE_NDC" | "PRODUCT_NDC" | "FEI" | "DUNS";
export interface TypedId {
  type: IdType;
  /** Set ids are lower-cased; every other type is the matched text. */
  value: string;
}

const PATTERNS: Record<IdType, RegExp> = {
  SETID: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
  PACKAGE_NDC: /\b\d{4,5}-\d{3,4}-\d{1,2}\b/g,
  PRODUCT_NDC: /\b\d{4,5}-\d{3,4}\b/g,
  FEI: /\b\d{10}\b/g,
  DUNS: /\b\d{9}\b/g,
};
/** Longest and most specific first, so one span is never counted twice (a package NDC is not also its product prefix). */
const ORDER: readonly IdType[] = ["SETID", "PACKAGE_NDC", "PRODUCT_NDC", "FEI", "DUNS"];

/** Result rows fields that can carry an identifier of each type. A match in any other field never supports an identifier. */
export const ID_FIELDS: Record<Exclude<IdType, "PACKAGE_NDC">, readonly string[]> = {
  DUNS: ["duns", "current_registrant_duns", "labeler_duns", "site_current_registrant_duns", "current_labeler_duns"],
  FEI: ["fei"],
  PRODUCT_NDC: ["product_ndc", "members", "sample_product_ndcs"],
  SETID: ["setid"],
};
/** Query-argument names and the identifier type each carries (tool input schemas, server/tools/schemas.ts). */
export const ARG_TYPE: Readonly<Record<string, IdType>> = {
  duns: "DUNS",
  site_duns: "DUNS",
  labeler_duns: "DUNS",
  fei: "FEI",
  product_ndc: "PRODUCT_NDC",
};

/** Typed identifiers in free text, in order of type then position. */
export function extractIdentifiers(text: string): TypedId[] {
  let t = text;
  const out: TypedId[] = [];
  for (const type of ORDER) {
    t = t.replace(PATTERNS[type], (m) => {
      out.push({ type, value: type === "SETID" ? m.toLowerCase() : m });
      return " ".repeat(m.length);
    });
  }
  return out;
}

/** The text with every typed identifier blanked out (used before reading integers). */
export function blankIdentifiers(text: string): string {
  let t = text;
  for (const type of ORDER) t = t.replace(PATTERNS[type], (m) => " ".repeat(m.length));
  return t;
}

export function idKey(id: TypedId): string {
  return `${id.type} ${id.value}`;
}

// ---- grouping words (V4) ----
export type Grouping = "NO_OTHER" | "OTHER" | "MIXED" | "AMBIGUOUS";
export type ExclusionStateName = "NO_OTHER_DECLARED_SITE" | "OTHER_DECLARED_SITE" | "MIXED_ACROSS_VERSIONS";
/** MIXED counts with the products that retain another site (the 57), never with "no other". */
export const GROUP_STATES: Record<Exclude<Grouping, "AMBIGUOUS">, readonly string[]> = {
  NO_OTHER: ["NO_OTHER_DECLARED_SITE"],
  OTHER: ["OTHER_DECLARED_SITE", "MIXED_ACROSS_VERSIONS"],
  MIXED: ["MIXED_ACROSS_VERSIONS"],
};
const G_NO = /\b(no other|without (an )?other|do(es)? not retain|not retain|no alternative|no second|only (declared )?(manufacturing )?site)\b/i;
const G_MIX = /\bmixed\b/i;
const G_OTHER =
  /\b(retains?|has|have|with) (an )?other (declared )?(manufacturing )?(site|establishment)\b|\b(an )?other declared (manufacturing )?(site|establishment)\b|\balternative (declared )?site\b|\bretains? another\b/i;

/** The grouping a text states about its products: null (none), one grouping, or AMBIGUOUS (more than one). */
export function groupingOf(text: string): Grouping | null {
  const no = G_NO.test(text);
  const mix = G_MIX.test(text);
  const other = G_OTHER.test(text.replace(new RegExp(G_NO.source, "gi"), " "));
  const n = [no, mix, other].filter(Boolean).length;
  if (n === 0) return null;
  if (mix && other && !no) return "MIXED";
  if (n > 1) return "AMBIGUOUS";
  return no ? "NO_OTHER" : mix ? "MIXED" : "OTHER";
}

// ---- integers (V5) ----
const DATE = /\b\d{4}-\d{2}-\d{2}\b/g;
const INTEGER = /(?<![\w.@-])(?:\d{1,3}(?:,\d{3})+(?![\w]|,\d)|\d+)(?![\w@]|\.\d)/g;

/** Integers written in text, identifiers and ISO dates excluded; "12,000" reads as 12000. */
export function extractIntegers(text: string): number[] {
  const t = blankIdentifiers(text).replace(DATE, (m) => " ".repeat(m.length));
  return [...t.matchAll(INTEGER)].map((m) => Number(m[0].replaceAll(",", "")));
}
